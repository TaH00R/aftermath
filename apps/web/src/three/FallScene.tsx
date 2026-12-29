// The intro in 3D: the whole city, and how it fell. Everything is a function of the clock the screen keeps, so a pause
// holds it, and with reduced motion one moment of each part is drawn as a still. A picture only: nothing to pick.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { DistrictId } from "@aftermath/contracts";
import { FALLS } from "../screens/fallStory.js";
import { EXTENT, PLACES, pointsOf, type PlaceId } from "./citySite.js";
import { fitCamera } from "./frame.js";
import { Models, modelsHere, Sails } from "./models.js";
import { TONE } from "./palette.js";
import { cityModels } from "./places.js";
import { useQuality } from "./quality.js";
import { FOV, Stage, type Framing } from "./stage.js";
import { Mills, PlaceView, Valley } from "./WorldScene.js";

export interface FallSceneProps {
  /** Seconds into the intro. The screen moves it on; the scene only reads it. */
  clock: { readonly current: number };
  /** The moment to hold, when nothing moves. */
  still: number | null;
  reducedMotion: boolean;
  description: string;
  /** The first frame has been drawn. */
  onReady: () => void;
}

const IDS = Object.keys(FALLS) as DistrictId[];
const FRAMING: Framing = { points: pointsOf([]), wide: { azimuth: 0, elevation: 30 }, tall: { azimuth: 20, elevation: 46 }, turn: 0 };
/** How long a district takes to go down, and its dust to settle. */
const DOWN = 2.2;
const DUST = 6;

const ease = (x: number): number => x * x * (3 - 2 * x);
const within = (t: number, from: number, length: number): number => Math.min(1, Math.max(0, (t - from) / length));
/** The same number for the same seed, so the intro is the same every time. */
const chance = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Camera: [seconds, what is framed, azimuth, elevation, distance]. It glides from one to the next. */
const MOVES: readonly (readonly [number, readonly PlaceId[], number, number, number])[] = [
  [0, [], -26, 20, 0.92], [7, [], -4, 25, 0.78],
  [9.4, ["fields"], 58, 17, 1.1], [14.2, ["fields"], 38, 21, 1.25],
  [16.8, ["foundry"], 34, 17, 1.15], [21.2, ["foundry"], 8, 21, 1.35],
  [23.4, ["exchange"], -34, 18, 1.15], [27.6, ["exchange"], -8, 22, 1.35],
  [30, [], -10, 32, 0.8], [35, [], 12, 38, 0.92], [45, [], 30, 48, 1.15],
];

/** Light: [seconds, sun, its colour, sky light, colour of the haze]. A bright day, a dry dusk, a night without lamps, a grey dawn. */
const DUSK = new THREE.Color("#d9824a");
const DRY = new THREE.Color("#cbb489");
const NIGHT = new THREE.Color("#131f2e");
const MOON = new THREE.Color("#6f9be0");
const ASH = new THREE.Color("#6d7476");
const LIGHT: readonly (readonly [number, number, THREE.Color, number, THREE.Color])[] = [
  [0, 1, TONE.sun, 1, TONE.haze], [8, 1, TONE.sun, 1, TONE.haze], [12, 1, DUSK, 0.8, DRY],
  [16, 0.42, DUSK, 0.42, new THREE.Color("#6a5148")], [19.5, 0.3, MOON, 0.2, NIGHT], [33, 0.3, MOON, 0.2, NIGHT],
  [38, 0.42, TONE.moon, 0.5, ASH], [45, 0.42, TONE.moon, 0.5, ASH],
];

/** Grading of the picture: [seconds, saturation, sepia, brightness]. The grass dries out, and the colour leaves with the people. */
const GRADE: readonly (readonly [number, number, number, number])[] = [
  [0, 1.12, 0, 1.03], [8, 1.12, 0, 1.03], [12.5, 0.85, 0.5, 1], [17, 0.75, 0.35, 0.95], [20, 0.5, 0, 1.05], [33, 0.45, 0, 1.05], [38, 0.28, 0.12, 1], [39.4, 0.28, 0.12, 1], [41, 0.28, 0.12, 0], [45, 0.28, 0.12, 0],
];

function between<T extends readonly [number, ...unknown[]]>(rows: readonly T[], t: number): readonly [T, T, number] {
  const i = Math.max(0, Math.min(rows.length - 2, rows.filter((r) => r[0] <= t).length - 1));
  const [a, b] = [rows[i]!, rows[i + 1]!];
  return [a, b, ease(within(t, a[0], b[0] - a[0]))];
}

export default function FallScene({ clock, still, reducedMotion, description, onReady }: FallSceneProps) {
  const quality = useQuality((q) => q.quality);
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={FRAMING} extent={EXTENT} quality={quality}>
      <Film clock={clock} still={still} onReady={onReady} />
      <Valley />
      <PlaceView id="station" shown="dormant" />
      <Models list={STATION} />
      {IDS.map((id) => (
        <District key={id} id={id} clock={clock} />
      ))}
      <Dust clock={clock} />
    </Stage>
  );
}
const STATION = cityModels("station", "restored");

/** The camera and the light. It runs after the stage's own rig, and has the last word. */
function Film({ clock, still, onReady }: Pick<FallSceneProps, "clock" | "still" | "onReady">) {
  const { camera, scene, size, gl, invalidate } = useThree();
  const aspect = size.width / size.height;
  const shots = useMemo(() => MOVES.map(([, ids, azimuth, elevation, far]) => {
    const { position, target } = fitCamera(pointsOf(ids), azimuth, elevation + (aspect < 0.9 ? 14 : 0), FOV, aspect);
    return { target, position: position.sub(target).multiplyScalar(far).add(target) };
  }), [aspect]);
  const [at, to] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], []);
  const full = useRef(new Map<THREE.Light, number>());
  const drawn = useRef(0);
  useEffect(() => invalidate(), [still, invalidate]);
  // Keep drawing while the clock runs. A still needs frames only until its light and its models have arrived.
  useEffect(() => {
    if (still !== null) return;
    let frame = 0;
    const next = (): void => {
      invalidate();
      frame = requestAnimationFrame(next);
    };
    next();
    return () => cancelAnimationFrame(frame);
  }, [still, invalidate]);
  useFrame(() => {
    const t = clock.current;
    const [a, b, k] = between(MOVES, t);
    const [from, on] = [shots[MOVES.indexOf(a)]!, shots[MOVES.indexOf(b)]!];
    camera.position.copy(at.lerpVectors(from.position, on.position, k));
    to.lerpVectors(from.target, on.target, k);
    if (still === null) for (const id of IDS) {
      const u = within(t, FALLS[id], 2);
      if (u > 0 && u < 1) camera.position.y += Math.sin(t * 38) * 0.05 * (1 - u) ** 2;
    }
    camera.lookAt(to);
    const [c, d, m] = between(LIGHT, t);
    const mix = (x: number, y: number): number => x + (y - x) * m;
    scene.traverse((o) => {
      const light = o as THREE.DirectionalLight & THREE.HemisphereLight;
      if (!light.isDirectionalLight && !light.isHemisphereLight) return;
      if (!full.current.has(light)) full.current.set(light, light.isDirectionalLight ? light.intensity : 0.9);
      light.intensity = full.current.get(light)! * (light.isDirectionalLight ? mix(c[1], d[1]) : mix(c[3], d[3]));
      if (light.isDirectionalLight) light.color.lerpColors(c[2], d[2], m);
    });
    scene.environmentIntensity = 0.7 * mix(c[3], d[3]);
    if (scene.background instanceof THREE.Color) scene.background.lerpColors(c[4], d[4], m);
    if (scene.fog) scene.fog.color.lerpColors(c[4], d[4], m);
    const [e, f, g] = between(GRADE, t);
    const graded = ([1, 2, 3] as const).map((i) => (e[i] + (f[i] - e[i]) * g).toFixed(3));
    gl.domElement.style.filter = `saturate(${graded[0]}) sepia(${graded[1]}) brightness(${graded[2]})`;
    // Start when a few frames with the buildings in them have been drawn.
    if (modelsHere() && drawn.current < 3 && ++drawn.current === 3) onReady();
    else if (still !== null && drawn.current < 3) invalidate();
  });
  return null;
}

/** A district as it was and as it is now. The first sinks into its dust, and the second is what the dust leaves. */
function District({ id, clock }: { id: DistrictId; clock: FallSceneProps["clock"] }) {
  const gl = useThree((s) => s.gl);
  const [before, after] = useMemo(() => [cityModels(id, "restored"), cityModels(id, "damaged")], [id]);
  const was = useRef<THREE.Group>(null);
  const now = useRef<THREE.Group>(null);
  const [fallen, setFallen] = useState(false);
  const last = useRef(-1);
  const { x, z } = PLACES[id];
  useFrame(() => {
    const u = within(clock.current, FALLS[id], DOWN);
    if (u === last.current) return;
    last.current = u;
    was.current!.visible = u < 1;
    now.current!.visible = u > 0;
    const lean = Math.sin(clock.current * 31) * 0.006 * (u > 0 ? 1 - u : 0);
    was.current!.position.set(x, -u * u * 5.5, z);
    was.current!.rotation.set(u * u * 0.09, 0, lean - u * u * 0.05);
    gl.shadowMap.needsUpdate = true;
    if (u > 0 !== fallen) setFallen(u > 0);
  });
  useLayoutEffect(() => void (last.current = -1), [before]);
  return (
    <>
      <group ref={was}>
        <group position={[-x, 0, -z]}>
          <PlaceView id={id} shown="restored" />
          <Models list={before} />
          <Sails list={before} turning={!fallen} />
          {id === "foundry" && <Mills shown={fallen ? "dormant" : "restored"} />}
        </group>
      </group>
      <group ref={now}>
        <PlaceView id={id} shown="damaged" />
        <Models list={after} />
      </group>
    </>
  );
}

const PUFFS = 90;
const SMOKE = 26;
const COUNT = IDS.length * PUFFS + 2 * SMOKE;

/** One soft, uneven puff, drawn here: a round fade broken up by a few octaves of noise. */
function puffTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  const wave = (x: number, y: number): number => (Math.sin(x * 5.1 + Math.sin(y * 3.7) * 1.6) + Math.sin(y * 6.3 + Math.sin(x * 4.3) * 1.9) + Math.sin((x + y) * 9.7) * 0.5) / 2.5;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const [u, v] = [(x / (n - 1)) * 2 - 1, (y / (n - 1)) * 2 - 1];
      const edge = Math.max(0, 1 - Math.hypot(u, v) - (wave(u * 1.6, v * 1.6) + 1) * 0.12);
      const shade = 200 + wave(u * 2 + 3, v * 2) * 30 + v * 25;
      data.set([shade, shade, shade, 255 * Math.min(1, edge * 1.7) ** 1.3], (y * n + x) * 4);
    }
  const map = new THREE.DataTexture(data, n, n);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
const DUST_TONE = new THREE.Color("#cdb48c");
const SOOT_TONE = new THREE.Color("#3c3a3a");

/** Clouds of dust where a district goes down, and smoke from the Foundry and the Exchange afterwards. */
function Dust({ clock }: { clock: FallSceneProps["clock"] }) {
  const { shape, material } = useMemo(() => {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    shape.setAttribute("look", new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const tint = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) (i < IDS.length * PUFFS ? DUST_TONE : SOOT_TONE).toArray(tint, i * 3);
    shape.setAttribute("tint", new THREE.BufferAttribute(tint, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTexture() }, light: { value: 1 }, tall: { value: 1 } },
      // look: size in world units, how solid it is, how far it is turned.
      vertexShader: /* glsl */ `attribute vec3 look; attribute vec3 tint; uniform float tall; varying float vSolid; varying float vTurn; varying vec3 vTint;
        void main() { vSolid = look.y; vTurn = look.z; vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = look.x * projectionMatrix[1][1] * tall * 0.5 / -p.z; }`,
      fragmentShader: /* glsl */ `uniform sampler2D map; uniform float light; varying float vSolid; varying float vTurn; varying vec3 vTint;
        void main() { vec2 q = gl_PointCoord - 0.5; float c = cos(vTurn), s = sin(vTurn); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + 0.5; vec4 t = texture2D(map, clamp(q, 0.0, 1.0)); float a = t.a * vSolid; if (a < 0.004) discard; gl_FragColor = vec4(vTint * t.rgb * light, a); }`,
      transparent: true,
      depthWrite: false,
    });
    return { shape, material };
  }, []);
  useEffect(() => () => {
    shape.dispose();
    (material.uniforms.map!.value as THREE.Texture).dispose();
    material.dispose();
  }, [shape, material]);
  useFrame(({ gl }) => {
    const t = clock.current;
    const at = shape.getAttribute("position") as THREE.BufferAttribute;
    const look = shape.getAttribute("look") as THREE.BufferAttribute;
    IDS.forEach((id, d) => {
      const p = PLACES[id];
      for (let i = 0; i < PUFFS; i++) {
        const seed = d * 100 + i;
        const n = d * PUFFS + i;
        const u = within(t, FALLS[id] + chance(seed) * 1.5, DUST * (0.5 + chance(seed + 0.3) * 0.6));
        const angle = chance(seed + 0.5) * Math.PI * 2;
        const out = Math.sqrt(chance(seed + 0.7)) * p.half * (0.7 + u * 0.9);
        at.setXYZ(n, p.x + Math.cos(angle) * out + u * 1.5, 0.3 + chance(seed + 0.2) * p.tall * 0.6 + u * 2.6, p.z + Math.sin(angle) * out);
        look.setXYZ(n, (2.4 + chance(seed + 0.9) * 2.6) * (0.5 + u * 1.5), u <= 0 ? 0 : Math.min(1, u * 7) * (1 - u) ** 1.4 * 0.75, chance(seed + 0.1) * 6.3 + u * 0.5);
      }
    });
    (["foundry", "exchange"] as const).forEach((id, d) => {
      const p = PLACES[id];
      for (let i = 0; i < SMOKE; i++) {
        const n = IDS.length * PUFFS + d * SMOKE + i;
        const age = t - FALLS[id] - 1.2 - (i / SMOKE) * 6;
        const u = age > 0 ? (age % 6) / 6 : 0;
        at.setXYZ(n, p.x + 1.2 + u * u * 4.5 + (chance(i + d * 40) - 0.5) * 0.8, 1.6 + u * 9, p.z - 1 + (chance(i + 7) - 0.5) * 0.8);
        look.setXYZ(n, 1.2 + u * 5, u === 0 ? 0 : Math.min(1, u * 8) * (1 - u) * 0.7 * (1 - within(t, 36, 5) * 0.7), chance(i + 3) * 6.3 + u);
      }
    });
    at.needsUpdate = look.needsUpdate = true;
    const [a, b, k] = between(LIGHT, t);
    material.uniforms.light!.value = 0.12 + 0.88 * (a[1] + (b[1] - a[1]) * k) ** 0.8;
    material.uniforms.tall!.value = gl.domElement.height;
  });
  return <points geometry={shape} material={material} frustumCulled={false} raycast={() => undefined} renderOrder={5} dispose={null} />;
}
