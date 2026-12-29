// The camera's film: ambient occlusion, bloom on lamps, a little tilt-shift, grading, tone mapping and smooth edges.
// Built from three.js's own passes plus two small shaders here, so it follows the installed three.js exactly.
// It draws only when the scene draws (the canvas renders on demand), and not at all on the light quality setting.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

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

/** Tilt-shift (the top and bottom of the picture a little soft, as in a photo of a model), vignette and a gentle grade. */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSize: { value: new THREE.Vector2(1, 1) },
    uBlur: { value: 1 },
    uFocus: { value: 0.55 },
    uVignette: { value: 0.32 },
    uWarm: { value: 0.03 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSize;
    uniform float uBlur;
    uniform float uFocus;
    uniform float uVignette;
    uniform float uWarm;
    varying vec2 vUv;
    void main() {
      // Distance from the band in focus, a little below the middle where the subject usually sits.
      float off = abs(vUv.y - uFocus) * 2.0;
      float r = smoothstep(0.35, 1.0, off) * uBlur * 3.0;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (r > 0.05) {
        vec3 acc = c;
        float n = 1.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785398;
          vec2 o = vec2(cos(a), sin(a)) * r / uSize;
          acc += texture2D(tDiffuse, vUv + o).rgb + texture2D(tDiffuse, vUv + o * 2.0).rgb;
          n += 2.0;
        }
        c = acc / n;
      }
      // Warm the light, cool the shade: split toning by brightness.
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(vec3(1.0 - uWarm, 1.0, 1.0 + uWarm * 1.2), vec3(1.0 + uWarm, 1.0, 1.0 - uWarm), smoothstep(0.02, 0.5, l));
      vec2 q = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(q, q) * 2.2);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Takes over drawing the canvas: the scene goes through the passes above, then to the screen. `night`: lamps glow. */
export function Post({ night }: { night: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  // Tilt-shift only on a picture large enough for it to read as a lens, not as blur.
  const lens = size.width >= 720;
  const parts = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
    target.depthTexture = new THREE.DepthTexture(1, 1);
    target.depthTexture.type = THREE.UnsignedIntType;
    const composer = new EffectComposer(gl, target);
    composer.addPass(new RenderPass(scene, camera));
    const ao = new OcclusionPass(camera, 1.5, 1);
    composer.addPass(ao);
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), night ? 0.42 : 0.12, 0.5, night ? 0.9 : 1.6);
    composer.addPass(bloom);
    const finish = new ShaderPass(FinishShader);
    composer.addPass(finish);
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass());
    return { composer, finish, bloom };
  }, [gl, scene, camera, night]);
  useEffect(() => {
    parts.composer.setPixelRatio(dpr);
    parts.composer.setSize(size.width, size.height);
    parts.finish.uniforms.uSize!.value.set(size.width * dpr, size.height * dpr);
    parts.finish.uniforms.uBlur!.value = lens ? 0.45 : 0;
    parts.finish.uniforms.uVignette!.value = night ? 0.22 : 0.1;
  }, [parts, size.width, size.height, dpr, lens, night]);
  useEffect(() => () => parts.composer.dispose(), [parts]);
  useFrame(() => {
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
