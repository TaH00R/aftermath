// Photographic surfaces for the procedural scenes, with no UV work in the builders.
//
// Every structure is built from vertex-coloured parts (geo.ts), and the colours already say what a part is: concrete,
// soil, timber, rust, leaf. The shaders here pick a texture layer from that colour (the nearest named tone in
// palette.ts), project the layer from three sides (triplanar mapping, so any shape at any scale is covered without
// UVs), and use it as detail on top of the vertex colour. The colour keeps carrying the state (dry or watered soil,
// a dormant district dimmed), and the texture adds grain, bumps and roughness.
//
// Textures: tools/assets/fetch_textures.py packs 13 CC0 layers from ambientCG into three strips in public/assets.
// Until they load, every layer is a flat neutral tile, so the scenes look as they did before and nothing waits.
import * as THREE from "three";
import { TONE } from "./palette.js";

/** Layer order of the texture strips. Keep in step with LAYERS in tools/assets/fetch_textures.py. */
export const LAYER = { concrete: 0, rock: 1, soil: 2, grass: 3, dirt: 4, gravel: 5, wood: 6, metal: 7, foliage: 8, bark: 9, asphalt: 10, roof: 11, plaster: 12 } as const;
export type Layer = keyof typeof LAYER;
const LAYERS = Object.keys(LAYER).length;

/** Which texture each named tone wears. A colour that is a mix wears the layer of the tone it is closest to. */
const WEARS: [THREE.Color, Layer][] = [
  [TONE.concrete, "concrete"], [TONE.concreteLight, "concrete"], [TONE.concreteDark, "concrete"], [TONE.pit, "concrete"],
  [TONE.stone, "plaster"], [TONE.rock, "rock"], [TONE.ground, "dirt"], [TONE.groundDry, "dirt"], [TONE.mossy, "grass"],
  [TONE.earthDark, "soil"], [TONE.gravel, "gravel"], [TONE.soil, "soil"], [TONE.soilPale, "soil"], [TONE.soilDamp, "soil"],
  [TONE.compost, "soil"], [TONE.crack, "soil"], [TONE.rust, "metal"], [TONE.timber, "wood"], [TONE.bark, "bark"], [TONE.tile, "roof"], [TONE.straw, "wood"],
  [TONE.moss, "foliage"], [TONE.leaf, "foliage"], [TONE.leafLight, "foliage"], [TONE.sprout, "foliage"], [TONE.panel, "metal"],
  [TONE.mark, "plaster"], [TONE.water, "concrete"], [TONE.waterDeep, "concrete"],
];

/** Tiles per world unit, per layer: ground textures cover about three units, planks and roofs less than one. */
const SCALE: Record<Layer, number> = {
  concrete: 0.55, rock: 0.4, soil: 0.45, grass: 0.32, dirt: 0.3, gravel: 0.6, wood: 1.1, metal: 0.9, foliage: 1.4, bark: 1.6, asphalt: 0.35, roof: 1.2, plaster: 0.7,
};

function blankArray(depth: number, rgba: [number, number, number, number]): THREE.DataArrayTexture {
  const data = new Uint8Array(4 * depth);
  for (let i = 0; i < depth; i++) data.set(rgba, i * 4);
  const t = new THREE.DataArrayTexture(data, 1, 1, depth);
  t.needsUpdate = true;
  return t;
}

const uniforms = {
  uAlbedo: { value: blankArray(LAYERS, [128, 128, 128, 255]) as THREE.DataArrayTexture },
  uNormal: { value: blankArray(LAYERS, [128, 128, 255, 255]) as THREE.DataArrayTexture },
  uRough: { value: blankArray(LAYERS, [200, 200, 200, 255]) as THREE.DataArrayTexture },
  /** Mean colour of each layer in linear light, so a texture can be used as detail around 1.0. */
  uMean: { value: Array.from({ length: LAYERS }, () => new THREE.Vector3(0.216, 0.216, 0.216)) },
  uScale: { value: Object.values(SCALE) },
  uAnchor: { value: WEARS.map(([c]) => new THREE.Vector3(c.r, c.g, c.b)) },
  uAnchorLayer: { value: WEARS.map(([, l]) => LAYER[l]) },
  /** 0: no texture at all, 1: full detail. Raised when the textures arrive. */
  uDetail: { value: 0 },
};

const listeners = new Set<() => void>();
/** Called once when the textures have arrived, so a scene that draws on demand can draw again. */
export function onSurfaces(cb: () => void): () => void {
  if (uniforms.uDetail.value > 0) cb();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Every material made here, so the light setting can compile them without the photographic detail. */
const made: THREE.Material[] = [];
let detail = true;
/** On the light setting the shaders are built without any texture work, which slow devices cannot afford. */
export function setDetail(on: boolean): void {
  if (on === detail) return;
  detail = on;
  for (const m of made) mark(m);
}
// The standard material has defines of its own (STANDARD), so this one is added and removed beside them.
const mark = (m: THREE.Material): void => {
  const { SURFACE_DETAIL: _, ...rest } = m.defines ?? {};
  m.defines = detail ? { ...rest, SURFACE_DETAIL: "" } : rest;
  m.needsUpdate = true;
};
const track = <M extends THREE.Material>(m: M): M => {
  mark(m);
  made.push(m);
  return m;
};
/** Frees the shared textures and textured materials, so no old renderer stays alive through its listeners on them. They are uploaded again when next drawn. */
export function releaseSurfaces(): void {
  for (const m of made) m.dispose();
  for (const u of [uniforms.uAlbedo, uniforms.uNormal, uniforms.uRough]) u.value.dispose();
}

let started = false;
/** Fetch the texture strips once. Safe to call from every scene; failures leave the flat tiles in place. */
export function loadSurfaces(base = import.meta.env.BASE_URL): void {
  if (started || typeof document === "undefined") return;
  started = true;
  const url = (f: string): string => `${base}assets/${f}`;
  const img = (f: string): Promise<HTMLImageElement> =>
    new Promise((ok, fail) => {
      const i = new Image();
      i.decoding = "async";
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error(`texture ${f} did not load`));
      i.src = url(f);
    });
  const toArray = (i: HTMLImageElement, srgb: boolean): { tex: THREE.DataArrayTexture; means: THREE.Vector3[] } => {
    const size = i.width;
    const depth = Math.round(i.height / size);
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size * depth;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    cx.drawImage(i, 0, 0);
    const data = new Uint8Array(cx.getImageData(0, 0, size, size * depth).data.buffer);
    const tex = new THREE.DataArrayTexture(data, size, size, depth);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 16; // sharp ground at a glancing view; three.js caps it at what the GPU allows
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const means: THREE.Vector3[] = [];
    const lin = (c: number): number => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    if (srgb) {
      const per = size * size * 4;
      const step = 4 * 61; // a sparse sample is enough for a mean
      for (let l = 0; l < depth; l++) {
        let r = 0, g = 0, b = 0, n = 0;
        for (let p = l * per; p < (l + 1) * per; p += step) {
          r += lin(data[p]! / 255);
          g += lin(data[p + 1]! / 255);
          b += lin(data[p + 2]! / 255);
          n++;
        }
        means.push(new THREE.Vector3(r / n, g / n, b / n));
      }
    }
    return { tex, means };
  };
  Promise.all([img("surfaces-color.jpg"), img("surfaces-normal.jpg"), img("surfaces-rough.jpg")])
    .then(([c, n, r]) => {
      const color = toArray(c, true);
      uniforms.uAlbedo.value = color.tex;
      uniforms.uMean.value = color.means;
      uniforms.uNormal.value = toArray(n, false).tex;
      uniforms.uRough.value = toArray(r, false).tex;
      uniforms.uDetail.value = 1;
      for (const cb of listeners) cb();
    })
    .catch(() => {
      started = false; // the scenes keep their plain colours; a later scene tries again
    });
}

const COMMON = /* glsl */ `
uniform highp sampler2DArray uAlbedo;
uniform highp sampler2DArray uNormal;
uniform highp sampler2DArray uRough;
uniform vec3 uMean[${LAYERS}];
uniform float uScale[${LAYERS}];
uniform float uDetail;
varying vec3 vWPos;
varying vec3 vWNrm;
`;

/** Nearest named tone, in chromaticity and (weakly) brightness, so dimmed or shaded copies of a tone still match. */
const PICK = /* glsl */ `
uniform vec3 uAnchor[${WEARS.length}];
uniform float uAnchorLayer[${WEARS.length}];
float surfaceOf(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) + 1e-4;
  vec3 ch = c / l;
  float best = 1e9;
  float layer = 0.0;
  for (int i = 0; i < ${WEARS.length}; i++) {
    vec3 a = uAnchor[i];
    float la = dot(a, vec3(0.2126, 0.7152, 0.0722)) + 1e-4;
    vec3 d = ch - a / la;
    float dl = log(l / la);
    float e = dot(d, d) + dl * dl * 0.08;
    if (e < best) { best = e; layer = uAnchorLayer[i]; }
  }
  return layer;
}
`;

const WORLD = /* glsl */ `
{
  vec3 wn = objectNormal;
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wn = mat3(instanceMatrix) * wn;
    wp = instanceMatrix * wp;
  #endif
  vWNrm = normalize(mat3(modelMatrix) * wn);
  vWPos = (modelMatrix * wp).xyz;
}
`;

/** Triplanar samples of one layer: colour as detail, a bumped normal, and roughness. */
const SAMPLE = /* glsl */ `
#ifdef SURFACE_DETAIL
vec3 tpW = pow(abs(normalize(vWNrm)), vec3(4.0));
tpW /= (tpW.x + tpW.y + tpW.z);
float tpL = vLayer;
int tpI = int(tpL + 0.5);
float tpS = uScale[tpI];
vec2 tpX = vWPos.zy * tpS;
vec2 tpY = vWPos.xz * tpS;
vec2 tpZ = vWPos.xy * tpS;
vec3 tpA = texture(uAlbedo, vec3(tpX, tpL)).rgb * tpW.x + texture(uAlbedo, vec3(tpY, tpL)).rgb * tpW.y + texture(uAlbedo, vec3(tpZ, tpL)).rgb * tpW.z;
vec3 tpD = tpA / max(uMean[tpI], vec3(0.004));
float tpLum = dot(tpD, vec3(0.2126, 0.7152, 0.0722));
tpD = clamp(mix(vec3(tpLum), tpD, 0.55), 0.0, 2.6);
// Part detail on the colour, part the photograph's own colour at the colour's brightness (which keeps dimming).
float tpB = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(dot(uMean[tpI], vec3(0.2126, 0.7152, 0.0722)), 0.004);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * tpD, tpA * tpB, uPhoto), uDetail);
// Weathering: broad blotches everywhere, and streaks that run down upright faces.
float tpG = texture(uAlbedo, vec3(vWPos.xz * 0.045 + vWPos.y * 0.02, 4.0)).r / max(uMean[4].r, 0.004);
float tpR = texture(uAlbedo, vec3(dot(vWPos.xz, vec2(0.7071)) * 0.9, vWPos.y * 0.07, 1.0)).r / max(uMean[1].r, 0.004);
float tpWear = clamp(0.62 + 0.3 * tpG, 0.55, 1.05) * mix(1.0, clamp(0.68 + 0.3 * tpR, 0.55, 1.05), 1.0 - tpW.y);
diffuseColor.rgb *= mix(1.0, tpWear, uWear * uDetail);
#endif
`;

const BUMP = /* glsl */ `
#ifdef SURFACE_DETAIL
if (uDetail > 0.0) {
  vec3 n0 = normalize(vWNrm);
  vec3 nx = texture(uNormal, vec3(tpX, tpL)).xyz * 2.0 - 1.0;
  vec3 ny = texture(uNormal, vec3(tpY, tpL)).xyz * 2.0 - 1.0;
  vec3 nz = texture(uNormal, vec3(tpZ, tpL)).xyz * 2.0 - 1.0;
  nx = vec3(nx.xy + n0.zy, abs(nx.z) * n0.x);
  ny = vec3(ny.xy + n0.xz, abs(ny.z) * n0.y);
  nz = vec3(nz.xy + n0.xy, abs(nz.z) * n0.z);
  vec3 wN = normalize(nx.zyx * tpW.x + ny.xzy * tpW.y + nz.xyz * tpW.z);
  normal = normalize((viewMatrix * vec4(normalize(mix(n0, wN, 0.85 * uDetail)), 0.0)).xyz);
}
#endif
`;

const ROUGH = /* glsl */ `
#ifdef SURFACE_DETAIL
{
  float tr = texture(uRough, vec3(tpX, tpL)).r * tpW.x + texture(uRough, vec3(tpY, tpL)).r * tpW.y + texture(uRough, vec3(tpZ, tpL)).r * tpW.z;
  roughnessFactor = clamp(mix(roughnessFactor, tr, 0.6 * uDetail), 0.05, 1.0);
}
#endif
`;

/**
 * Sunlight through thin leaves (a cheap stand-in for light scattered inside them): when the sun is behind a crown
 * as seen from the camera, its edges glow with the sun's colour, more where they are lit and thin, never in shade.
 */
const GLOW = /* glsl */ `
#if defined(SURFACE_DETAIL) && NUM_DIR_LIGHTS > 0
{
  vec3 toEye = normalize(vViewPosition);
  float behind = pow(max(dot(-toEye, directionalLights[0].direction), 0.0), 3.0);
  float edge = 1.0 - abs(dot(normal, toEye));
  float lit = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    lit = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
  #endif
  outgoingLight += diffuseColor.rgb * directionalLights[0].color * behind * mix(0.2, 1.0, edge) * lit * 0.7;
}
#endif
`;

/** A standard (PBR) material whose surfaces are picked from vertex or instance colours. `fixed` forces one layer. */
/** `photo`: how much of the photograph's own colour shows. `wear`: how much grime and streaking. */
export function surfaced(params: THREE.MeshStandardMaterialParameters, fixed?: Layer, photo = 0.35, wear = 1): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uPhoto: { value: photo }, uWear: { value: wear } });
    const pick = fixed === undefined ? "vLayer = surfaceOf(vColor.rgb);" : `vLayer = ${LAYER[fixed].toFixed(1)};`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${COMMON}\nflat varying float vLayer;\n${fixed === undefined ? PICK : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD}`)
      .replace("#include <color_vertex>", `#include <color_vertex>\n${fixed === undefined ? "#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\n" + pick + "\n#else\nvLayer = 0.0;\n#endif" : pick}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\nflat varying float vLayer;\nuniform float uPhoto;\nuniform float uWear;`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${SAMPLE}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${ROUGH}`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${BUMP}`)
      .replace("#include <opaque_fragment>", `${fixed === "foliage" ? GLOW : ""}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `surfaced-${fixed ?? "auto"}`; // uPhoto and uWear are uniforms: one program serves every amount
  return track(m);
}

// ---------------------------------------------------------------- terrain

/** Terrain tones and the layer each one becomes. Ground blends smoothly between these by its vertex colour. */
const LAND: [THREE.Color, Layer][] = [
  [TONE.mossy, "grass"], [TONE.ground, "dirt"], [TONE.groundDry, "dirt"], [TONE.gravel, "gravel"], [TONE.rock, "rock"],
];

const TERRAIN_FRAG = /* glsl */ `
#ifdef SURFACE_DETAIL
vec4 tW = vSplat;
vec2 tUV = vWPos.xz;
vec3 tN0 = normalize(vWNrm);
float steepW = smoothstep(0.55, 0.8, 1.0 - tN0.y);
vec3 tA = vec3(0.0);
vec3 tM = vec3(0.0);
vec3 tNrm = vec3(0.0, 0.0, 1.0);
float tR = 0.0;
float tSum = 0.0;
int tLayers[4] = int[4](__LAND_IDS__);
for (int k = 0; k < 4; k++) {
  float w = k == 3 ? max(tW[k], steepW) : tW[k] * (1.0 - steepW);
  if (w < 0.01) continue;
  int li = tLayers[k];
  float s = uScale[li];
  vec3 a = texture(uAlbedo, vec3(tUV * s, float(li))).rgb;
  // Sharper edges where one layer is bright (high) and the other dark: a cheap height blend.
  w *= 0.35 + dot(a, vec3(0.33));
  tA += a * w;
  tM += uMean[li] * w;
  tNrm += (texture(uNormal, vec3(tUV * s, float(li))).xyz * 2.0 - 1.0) * w;
  tR += texture(uRough, vec3(tUV * s, float(li))).r * w;
  tSum += w;
}
tA /= max(tSum, 1e-3);
tM /= max(tSum, 1e-3);
tR /= max(tSum, 1e-3);
// The texture as detail around its own mean, on top of the vertex colour, which carries the state of the land.
vec3 tD = tA / max(tM, vec3(0.004));
tD = clamp(mix(vec3(dot(tD, vec3(0.2126, 0.7152, 0.0722))), tD, 0.7), 0.0, 2.6);
// Large, slow variation so the tiling never shows from far away.
float tBig = mix(0.86, 1.1, clamp(texture(uAlbedo, vec3(tUV * 0.031, 4.0)).g / max(uMean[4].g, 0.004) * 0.5, 0.0, 1.0));
// Half the land colour with the photograph as detail, half the photograph's own colour: natural, but still the state.
diffuseColor.rgb = mix(vColor.rgb, mix(vColor.rgb * tD, tA, 0.5) * tBig, uDetail);
#else
diffuseColor.rgb *= vColor.rgb;
#endif
`;

const TERRAIN_BUMP = /* glsl */ `
#ifdef SURFACE_DETAIL
if (uDetail > 0.0) {
  vec3 tn = normalize(tNrm);
  vec3 wN = normalize(vec3(tn.x, 0.0, -tn.y) * 0.9 + tN0 * max(tn.z, 0.2));
  normal = normalize((viewMatrix * vec4(normalize(mix(tN0, wN, uDetail)), 0.0)).xyz);
}
#endif
`;

const TERRAIN_VERT = /* glsl */ `
uniform vec3 uLand[${LAND.length}];
uniform float uLandSlot[${LAND.length}];
varying vec4 vSplat;
`;

/** The ground: grass, dirt, gravel and rock blended by the land colour, with rock on steep faces. */
export function terrainMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const slots: number[] = [LAYER.grass, LAYER.dirt, LAYER.gravel, LAYER.rock];
  // Each land tone feeds one of the four slots.
  const slotOf = (l: Layer): number => slots.indexOf(LAYER[l]);
  const landUniforms = {
    uLand: { value: LAND.map(([c]) => new THREE.Vector3(c.r, c.g, c.b)) },
    uLandSlot: { value: LAND.map(([, l]) => slotOf(l)) },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, landUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${TERRAIN_VERT}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD}`)
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
{
  // Soft weights from the distance to each land tone, relative to the nearest one, so a mix of tones blends.
  float dMin = 1e9;
  float dd[${LAND.length}];
  for (int i = 0; i < ${LAND.length}; i++) {
    vec3 d = vColor.rgb - uLand[i];
    dd[i] = dot(d, d);
    dMin = min(dMin, dd[i]);
  }
  vec4 w = vec4(0.0);
  for (int i = 0; i < ${LAND.length}; i++) {
    int s = int(uLandSlot[i] + 0.5);
    w[s] += exp(-(dd[i] - dMin) * 900.0);
  }
  vSplat = w / (w.x + w.y + w.z + w.w);
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\nvarying vec4 vSplat;`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${TERRAIN_FRAG.replace("__LAND_IDS__", slots.join(", "))}`)
      .replace("#include <color_fragment>", "")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n#ifdef SURFACE_DETAIL\nroughnessFactor = clamp(mix(roughnessFactor, tR, 0.6 * uDetail), 0.3, 1.0);\n#endif")
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${TERRAIN_BUMP}`);
  };
  m.customProgramCacheKey = () => "terrain";
  return track(m);
}

/** Wave trains at odd angles and lengths, fixed in place, so the reflection breaks up without a regular pattern. */
const RIPPLE = /* glsl */ `
#ifdef SURFACE_DETAIL
if (vWNrm.y > 0.5) {
  vec2 wp = vWPos.xz;
  wp += 0.45 * vec2(sin(wp.y * 1.9 + 0.7), sin(wp.x * 1.6 + 2.3)); // bends the crests, so no grid shows
  vec2 g = vec2(0.0);
  vec2 d;
  d = vec2(0.83, 0.56);   g += d * cos(dot(wp, d) * 6.1) * 0.4;
  d = vec2(-0.47, 0.88);  g += d * cos(dot(wp, d) * 10.3 + 1.3) * 0.3;
  d = vec2(0.21, -0.98);  g += d * cos(dot(wp, d) * 16.7 + 2.1) * 0.22;
  d = vec2(-0.93, -0.36); g += d * cos(dot(wp, d) * 25.9 + 0.4) * 0.14;
  d = vec2(0.6, -0.8);    g += d * cos(dot(wp, d) * 37.3 + 1.9) * 0.08;
  normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x * 0.2, 1.0, -g.y * 0.2)), 0.0)).xyz);
}
#endif
`;

/**
 * Open water: smooth, and on the full setting dark, rippled and a strong mirror of the sky, which is how deep water
 * looks from above. The light setting has no sky to mirror, so there it keeps its plain, lighter tone.
 */
export function waterMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: TONE.water.clone().lerp(TONE.waterDeep, 0.35), roughness: 0.04, metalness: 0, emissive: TONE.waterDeep, emissiveIntensity: 0.12 });
  m.onBeforeCompile = (shader) => {
    const head = "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;";
    shader.vertexShader = shader.vertexShader.replace("#include <common>", head).replace("#include <project_vertex>", `#include <project_vertex>\n${WORLD}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", head)
      .replace("#include <color_fragment>", "#include <color_fragment>\n#ifdef SURFACE_DETAIL\ndiffuseColor.rgb *= 0.45;\n#endif")
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${RIPPLE}`)
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n#ifdef SURFACE_DETAIL\nradiance *= 1.8;\n#endif");
  };
  m.customProgramCacheKey = () => "water";
  return track(m);
}
