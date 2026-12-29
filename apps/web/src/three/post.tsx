// The camera's film: ambient occlusion, light in the air, bloom on lamps, a film curve and grade, and smooth edges.
// Built from three.js's own passes plus a few small shaders here, so it follows the installed three.js exactly.
// It draws only when the scene draws (the canvas renders on demand), and not at all on the light quality setting.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Box } from "./frame.js";

/** Layer for name plates: drawn last, after the film effects, so they stay sharp. */
export const OVERLAY = 1;

/**
 * Screen-space ambient occlusion from the depth buffer alone: view positions are rebuilt from depth, normals from
 * their derivatives, and 12 samples per pixel on a rotated disc look for nearby surfaces that block the sky.
 * The result goes to a half-size buffer, is blurred with a depth-aware filter, and darkens the colour.
 */
class OcclusionPass extends Pass {
  private readonly ao: THREE.WebGLRenderTarget;
  private readonly aoQuad: FullScreenQuad;
  private readonly mixQuad: FullScreenQuad;
  private readonly aoMat: THREE.ShaderMaterial;
  private readonly mixMat: THREE.ShaderMaterial;
  /** The depth of this frame's scene. The composer's second buffer has a depth texture of its own that nothing draws into. */
  depth: THREE.Texture | null = null;

  constructor(private readonly camera: THREE.PerspectiveCamera, radius: number, strength: number) {
    super();
    this.ao = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const common = {
      tDepth: { value: null as THREE.Texture | null },
      uProjInv: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Matrix4() },
      uSize: { value: new THREE.Vector2(1, 1) },
    };
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: { ...common, uRadius: { value: radius } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform highp sampler2D tDepth;
        uniform mat4 uProjInv;
        uniform mat4 uProj;
        uniform vec2 uSize;
        uniform float uRadius;
        varying vec2 vUv;
        vec3 viewPos(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
          return p.xyz / p.w;
        }
        void main() {
          float d0 = texture2D(tDepth, vUv).x;
          if (d0 >= 1.0) { gl_FragColor = vec4(1.0); return; }
          vec3 p = viewPos(vUv);
          vec3 n = normalize(cross(dFdx(p), dFdy(p)));
          // Interleaved gradient noise turns the sample disc per pixel; the blur removes the pattern.
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float ang = ign * 6.2831853;
          float occ = 0.0;
          const int N = 12;
          for (int i = 0; i < N; i++) {
            float t = (float(i) + 0.5) / float(N);
            float a = ang + float(i) * 2.39996323;
            float r = uRadius * mix(0.12, 1.0, t * t);
            // A point on a disc around p, in the plane facing the camera, pushed out along the normal.
            vec3 s = p + vec3(cos(a), sin(a), 0.0) * r + n * r * 0.35;
            vec4 c = uProj * vec4(s, 1.0);
            vec2 suv = c.xy / c.w * 0.5 + 0.5;
            if (suv.x < 0.0 || suv.y < 0.0 || suv.x > 1.0 || suv.y > 1.0) continue;
            vec3 q = viewPos(suv);
            vec3 v = q - p;
            float dist = length(v);
            float facing = max(dot(n, v / max(dist, 1e-4)) - 0.08, 0.0);
            float near = 1.0 - smoothstep(uRadius * 0.6, uRadius * 1.6, dist);
            occ += facing * near;
          }
          gl_FragColor = vec4(vec3(1.0 - occ / float(N)), 1.0);
        }`,
    });
    this.mixMat = new THREE.ShaderMaterial({
      uniforms: { ...common, tDiffuse: { value: null }, tAO: { value: null }, uStrength: { value: strength } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tAO;
        uniform highp sampler2D tDepth;
        uniform mat4 uProjInv;
        uniform vec2 uSize;
        uniform float uStrength;
        varying vec2 vUv;
        float viewZ(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
          return p.z / p.w;
        }
        void main() {
          vec4 col = texture2D(tDiffuse, vUv);
          float z0 = viewZ(vUv);
          float sum = 0.0, wsum = 0.0;
          for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
            vec2 o = vec2(float(x), float(y)) * 2.0 / uSize;
            float w = exp(-abs(viewZ(vUv + o) - z0) * 6.0 / max(abs(z0), 1.0) * 10.0);
            sum += texture2D(tAO, vUv + o).r * w;
            wsum += w;
          }
          float ao = sum / max(wsum, 1e-4);
          col.rgb *= mix(1.0, ao, uStrength);
          gl_FragColor = col;
        }`,
    });
    this.aoQuad = new FullScreenQuad(this.aoMat);
    this.mixQuad = new FullScreenQuad(this.mixMat);
  }

  override setSize(width: number, height: number): void {
    this.ao.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    this.aoMat.uniforms.uSize!.value.set(width, height);
    this.mixMat.uniforms.uSize!.value.set(width, height);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const depth = readBuffer.depthTexture;
    this.depth = depth;
    for (const m of [this.aoMat, this.mixMat]) {
      m.uniforms.tDepth!.value = depth;
      m.uniforms.uProjInv!.value.copy(this.camera.projectionMatrixInverse);
    }
    this.aoMat.uniforms.uProj!.value.copy(this.camera.projectionMatrix);
    renderer.setRenderTarget(this.ao);
    this.aoQuad.render(renderer);
    this.mixMat.uniforms.tDiffuse!.value = readBuffer.texture;
    this.mixMat.uniforms.tAO!.value = this.ao.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mixQuad.render(renderer);
  }

  override dispose(): void {
    this.ao.dispose();
    this.aoMat.dispose();
    this.mixMat.dispose();
    this.aoQuad.dispose();
    this.mixQuad.dispose();
  }
}

const FULL_QUAD = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** How the air looks: thin haze everywhere, and a low mist `height` deep over the ground, uneven and thickest at `ground`. */
interface Air {
  haze: number;
  mist: number;
  height: number;
  /** Sky light the air scatters, the same from every side. */
  sky: THREE.Color;
}
const AIR: Record<"day" | "night", Air> = {
  day: { haze: 0.0005, mist: 0.022, height: 2.6, sky: new THREE.Color(0.12, 0.14, 0.22) },
  night: { haze: 0.0008, mist: 0.02, height: 2.2, sky: new THREE.Color(0.012, 0.016, 0.03) },
};

/**
 * Light in the air. For each pixel a ray runs from the camera to the surface in 30 steps (each pixel starts at a
 * slightly different place, so no bands show) through the haze and the mist. Each step adds sunlight where the
 * sun's shadow map says the sun reaches, so trees throw shafts, plus sky light, then dims what is behind it: far
 * things take the colour of the sky, warmer towards the sun. Half size, then blended into the picture in place
 * (picture x what gets through + light) with a small depth-aware blur, so it does not bleed over near edges.
 * It reads the depth `depth` gives and never draws into a buffer that holds it, which WebGL would refuse.
 */
class AirPass extends Pass {
  private readonly air: THREE.WebGLRenderTarget;
  private readonly marchMat: THREE.ShaderMaterial;
  private readonly mixMat: THREE.ShaderMaterial;
  private readonly marchQuad: FullScreenQuad;
  private readonly mixQuad: FullScreenQuad;
  sun: THREE.DirectionalLight | null = null;

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly depth: () => THREE.Texture | null, look: Air, ground: number, far: number) {
    super();
    this.needsSwap = false;
    this.air = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.marchMat = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null },
        uShadow: { value: null },
        uShadowOn: { value: 0 },
        uShadowMatrix: { value: new THREE.Matrix4() },
        uProjInv: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color() },
        uSky: { value: look.sky },
        uGround: { value: ground },
        uMist: { value: look.mist },
        uMistHeight: { value: look.height },
        uHaze: { value: look.haze },
        uFar: { value: far },
      },
      vertexShader: FULL_QUAD,
      fragmentShader: /* glsl */ `
        uniform highp sampler2D tDepth;
        uniform sampler2DShadow uShadow;
        uniform float uShadowOn;
        uniform mat4 uShadowMatrix, uProjInv, uCamWorld;
        uniform vec3 uCamPos, uSunDir, uSunColor, uSky;
        uniform float uGround, uMist, uMistHeight, uHaze, uFar;
        varying vec2 vUv;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        void main() {
          float d = texture2D(tDepth, vUv).x;
          vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
          vec3 ray = (uCamWorld * vec4(v.xyz / v.w, 1.0)).xyz - uCamPos;
          float len = length(ray);
          vec3 dir = ray / len;
          len = d >= 1.0 ? uFar : min(len, uFar);
          // Henyey-Greenstein phase, g = 0.6: the air shines most when you look towards the sun.
          float mu = dot(dir, uSunDir);
          float phase = 0.64 / (12.566 * pow(1.36 - 1.2 * mu, 1.5));
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          const int N = 30;
          float dt = len / float(N);
          vec3 light = vec3(0.0);
          float through = 1.0;
          for (int i = 0; i < N; i++) {
            vec3 x = uCamPos + dir * ((float(i) + jitter) * dt);
            float mist = uMist * exp(-max(x.y - uGround, 0.0) / uMistHeight) * (0.3 + 1.4 * noise(x * vec3(0.06, 0.16, 0.06)));
            float sun = 1.0;
            if (uShadowOn > 0.5) {
              vec3 sc = (uShadowMatrix * vec4(x, 1.0)).xyz;
              if (all(greaterThan(sc, vec3(0.0))) && all(lessThan(sc, vec3(1.0)))) sun = texture(uShadow, vec3(sc.xy, sc.z - 0.001));
            }
            float a = 1.0 - exp(-(uHaze + mist) * dt);
            light += through * a * (uSunColor * sun * phase + uSky);
            through *= 1.0 - a;
          }
          gl_FragColor = vec4(light, through);
        }`,
    });
    this.mixMat = new THREE.ShaderMaterial({
      uniforms: { tAir: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uHalf: { value: new THREE.Vector2(1, 1) } },
      // colour = light + picture x what gets through; the picture's alpha is kept
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      vertexShader: FULL_QUAD,
      fragmentShader: /* glsl */ `
        uniform sampler2D tAir;
        uniform highp sampler2D tDepth;
        uniform mat4 uProjInv;
        uniform vec2 uHalf;
        varying vec2 vUv;
        float viewZ(vec2 uv) {
          vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0);
          return p.z / p.w;
        }
        void main() {
          float z0 = viewZ(vUv);
          vec2 h = vUv * uHalf;
          vec2 c0 = floor(h) + 0.5;
          vec4 sum = vec4(0.0);
          float wsum = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 t = c0 + vec2(float(i), float(j));
            vec2 uv = t / uHalf;
            float w = max(0.0, 1.6 - length(t - h)) * exp(-abs(viewZ(uv) - z0) / max(abs(z0), 1.0) * 40.0);
            sum += texture2D(tAir, uv) * w;
            wsum += w;
          }
          gl_FragColor = wsum > 1e-4 ? sum / wsum : texture2D(tAir, vUv);
        }`,
    });
    this.marchQuad = new FullScreenQuad(this.marchMat);
    this.mixQuad = new FullScreenQuad(this.mixMat);
  }

  override setSize(width: number, height: number): void {
    const w = Math.max(1, width >> 1);
    const h = Math.max(1, height >> 1);
    this.air.setSize(w, h);
    this.mixMat.uniforms.uHalf!.value.set(w, h);
  }

  override render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const m = this.marchMat.uniforms;
    const cam = this.camera;
    const depth = this.depth();
    m.tDepth!.value = depth;
    m.uProjInv!.value.copy(cam.projectionMatrixInverse);
    m.uCamWorld!.value.copy(cam.matrixWorld);
    m.uCamPos!.value.setFromMatrixPosition(cam.matrixWorld);
    const sun = this.sun;
    const map = sun?.shadow.map?.depthTexture ?? null;
    m.uShadow!.value = map;
    m.uShadowOn!.value = map ? 1 : 0;
    if (sun) {
      m.uShadowMatrix!.value.copy(sun.shadow.matrix);
      m.uSunDir!.value.subVectors(sun.position, sun.target.position).normalize();
      m.uSunColor!.value.copy(sun.color).multiplyScalar(sun.intensity);
    }
    renderer.setRenderTarget(this.air);
    this.marchQuad.render(renderer);
    const x = this.mixMat.uniforms;
    x.tAir!.value = this.air.texture;
    x.tDepth!.value = depth;
    x.uProjInv!.value.copy(cam.projectionMatrixInverse);
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    this.mixQuad.render(renderer);
    renderer.autoClear = clears;
  }

  override dispose(): void {
    this.air.dispose();
    this.marchMat.dispose();
    this.mixMat.dispose();
    this.marchQuad.dispose();
    this.mixQuad.dispose();
  }
}

/**
 * The grade, last and in linear light, then sRGB once: a film curve (the ACES fit three.js uses) that rolls the
 * brightest light off instead of cutting it, cool shade and slightly warm light, darker corners, a faint colour
 * shift towards the edges of the lens, and fine grain that changes with every picture. Each is meant to go unseen
 * on its own. Bloom comes before it, on the linear picture, so only light far brighter than white glows.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1 },
    uVignette: { value: 0.12 },
    uTone: { value: 1 },
    uShift: { value: 0.0035 },
    uGrain: { value: 0.045 },
    uSeed: { value: 0 },
  },
  vertexShader: FULL_QUAD,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure, uVignette, uTone, uShift, uGrain, uSeed;
    varying vec2 vUv;
    vec3 aces(vec3 c) {
      const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      c = IN * (c * uExposure / 0.6);
      c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
      return clamp(OUT * c, 0.0, 1.0);
    }
    void main() {
      vec2 q = vUv - 0.5;
      vec2 shift = q * dot(q, q) * uShift;
      vec3 c = vec3(texture2D(tDiffuse, vUv - shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + shift).b);
      c = aces(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(mix(vec3(1.0), vec3(0.94, 0.985, 1.07), uTone), mix(vec3(1.0), vec3(1.04, 1.0, 0.95), uTone), smoothstep(0.04, 0.5, l));
      c *= 1.0 - uVignette * smoothstep(0.15, 0.9, dot(q, q) * 2.0);
      uvec2 g = uvec2(gl_FragCoord.xy) * uvec2(1597334673u, 3812015801u) + uint(uSeed) * 2654435761u;
      float n = float((g.x ^ g.y) * 1597334673u) / 4294967295.0;
      c = clamp(c * (1.0 + (n - 0.5) * uGrain), 0.0, 1.0);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Takes over drawing the canvas: the scene goes through the passes above, then to the screen. `night`: lamps glow. */
export function Post({ night, box }: { night: boolean; box: Box }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const [ground, far] = [box.min[1], Math.hypot(box.max[0] - box.min[0], box.max[2] - box.min[2]) * 3];
  const parts = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
    target.depthTexture = new THREE.DepthTexture(1, 1);
    target.depthTexture.type = THREE.UnsignedIntType;
    const composer = new EffectComposer(gl, target);
    composer.addPass(new RenderPass(scene, camera));
    const ao = new OcclusionPass(camera, 1.5, 1);
    composer.addPass(ao);
    const air = new AirPass(camera, () => ao.depth, night ? AIR.night : AIR.day, ground, far);
    composer.addPass(air);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), night ? 0.42 : 0.12, 0.5, night ? 0.9 : 1.6));
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    composer.addPass(new SMAAPass());
    return { composer, grade, air };
  }, [gl, scene, camera, night, ground, far]);
  useEffect(() => {
    parts.composer.setPixelRatio(dpr);
    parts.composer.setSize(size.width, size.height);
    parts.grade.uniforms.uVignette!.value = night ? 0.2 : 0.12;
  }, [parts, size.width, size.height, dpr, night]);
  useEffect(
    () => () => {
      for (const p of parts.composer.passes) p.dispose(); // the composer frees only its own two targets
      parts.composer.dispose();
    },
    [parts],
  );
  useFrame(() => {
    // The light that casts shadows lights the air too; found once, again if the scene replaces it.
    if (!parts.air.sun?.parent) parts.air.sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight && o.castShadow) ?? null;
    parts.grade.uniforms.uExposure!.value = gl.toneMappingExposure;
    parts.grade.uniforms.uSeed!.value = (parts.grade.uniforms.uSeed!.value + 1) % 4096;
    const all = camera.layers.mask;
    camera.layers.disable(OVERLAY);
    parts.composer.render();
    // Name plates on top, untouched by blur, bloom and grading.
    // A colour background clears the screen on every render, so it is set aside for this one.
    const bg = scene.background;
    scene.background = null;
    camera.layers.set(OVERLAY);
    gl.autoClear = false;
    gl.render(scene, camera);
    gl.autoClear = true;
    camera.layers.mask = all;
    scene.background = bg;
  }, 1);
  return null;
}
