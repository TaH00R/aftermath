// The frame both scenes share: one canvas, one sky and sun, one camera rig, and the rules for when a frame is drawn.
// Nothing here knows about terraces or districts.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Component, createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { gameKey } from "../game/controls.js";
import { basis, closer, fitCamera, ZOOM, type Box, type V3 } from "./frame.js";
import { clearArea, NO_INSETS, SHORT, type Insets } from "./insets.js";
import { TONE } from "./palette.js";
import { OVERLAY, Post } from "./post.js";
import type { Quality } from "./quality.js";
import { loadSurfaces, onSurfaces, releaseSurfaces, setDetail } from "./surfaces.js";
import "./scene.css";

/** Vertical field of view. Narrow, so the view is close to isometric but keeps some depth. */
export const FOV = 30;

export interface Angle {
  azimuth: number;
  elevation: number;
}
export interface Framing {
  /** The points of the world to keep in view. */
  points: readonly V3[];
  /** The view angle on a wide canvas and on a tall one, in degrees. */
  wide: Angle;
  tall: Angle;
  /** How far the view can be turned either way, in degrees. */
  turn: number;
}

interface StageState {
  reducedMotion: boolean;
  onScreen: { current: boolean };
  insets: Insets;
  quality: Quality;
}
const StageContext = createContext<StageState>({ reducedMotion: true, onScreen: { current: true }, insets: NO_INSETS, quality: "full" });
export const useReducedMotion = (): boolean => useContext(StageContext).reducedMotion;
export const useStageQuality = (): Quality => useContext(StageContext).quality;

/** World scale of one CSS pixel for a sprite that keeps its size on screen. */
export function usePixel(): number {
  const { insets } = useContext(StageContext);
  const size = useThree((s) => s.size);
  return (2 * Math.tan((FOV * Math.PI) / 360)) / clearArea(size.width, size.height, insets).height;
}

/** Only a strip of the picture is in the clear, as above a sheet on a phone. */
export function useShort(): boolean {
  const { insets } = useContext(StageContext);
  const size = useThree((s) => s.size);
  return clearArea(size.width, size.height, insets).height < SHORT;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export interface StageProps {
  /** The scene in words. It becomes the canvas's accessible name, and the text shown if WebGL fails. */
  description: string;
  reducedMotion: boolean;
  framing: Framing;
  /** The whole world, for the sun and its shadow. */
  extent: Box;
  /** Let the camera sway slowly while idle. Never happens with reduced motion. */
  drift?: boolean;
  insets?: Insets;
  /** The point the view closes in on. */
  focus?: V3 | null;
  quality?: Quality;
  wheel?: boolean;
  /** Little light from the sky, so that lamps are what stands out. */
  night?: boolean;
  children: ReactNode;
}

type Pan = readonly [number, number];
const HOME: Pan = [0, 0];
/** In half-widths of what is framed: the site never leaves the picture. */
const clampPan = (x: number): number => Math.min(0.8, Math.max(-0.8, x));

interface ViewMoves {
  turnBy(degrees: number): void;
  zoomBy(steps: number): void;
  panBy(x: number, z: number): void;
  resetView(): void;
}
const MOVES: Record<string, readonly [number, number, number]> = { w: [0, -1, 0], s: [0, 1, 0], a: [-1, 0, 0], d: [1, 0, 0], q: [0, 0, -1], e: [0, 0, 1] };
/** The keys of the view: held ones move it a little every frame, as in any game. The buttons do the same. */
function useViewKeys(active: boolean, moves: ViewMoves): void {
  const now = useRef(moves);
  now.current = moves;
  useEffect(() => {
    if (!active) return;
    const held = new Set<string>();
    let frame = 0;
    let last = 0;
    const move = (t: number): void => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const [x, z, turn] = ([0, 1, 2] as const).map((i) => [...held].reduce((sum, k) => sum + MOVES[k]![i], 0)) as [number, number, number];
      if (x || z) now.current.panBy(x * dt * 0.9, z * dt * 0.9);
      if (turn) now.current.turnBy(turn * dt * 70);
      frame = held.size ? requestAnimationFrame(move) : 0;
    };
    const down = (e: globalThis.KeyboardEvent): void => {
      const key = gameKey(e);
      if (key === null) return;
      if (key in MOVES) {
        held.add(key);
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(move);
        }
      } else if (key === "+" || key === "=") now.current.zoomBy(1);
      else if (key === "-") now.current.zoomBy(-1);
      else if (key === "r") now.current.resetView();
      else return;
      e.preventDefault();
    };
    const up = (e: globalThis.KeyboardEvent): void => void held.delete(e.key.toLowerCase());
    const drop = (): void => held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", drop);
    };
  }, [active]);
}

export function Stage({ description, reducedMotion, framing, extent, drift = false, insets = NO_INSETS, focus = null, quality = "full", wheel = false, night = false, children }: StageProps) {
  const [turn, setTurn] = useState(0);
  const [zoom, setZoom] = useState<number>(ZOOM.min);
  const zoomBy = (steps: number): void => setZoom((z) => Math.min(ZOOM.max, Math.max(ZOOM.min, z + steps * ZOOM.step)));
  const turnBy = (degrees: number): void => setTurn((t) => Math.min(framing.turn, Math.max(-framing.turn, t + degrees)));
  /** How far the view has been moved over the ground: right, and towards the camera. */
  const [pan, setPan] = useState<Pan>(HOME);
  const resetView = (): void => {
    setTurn(0);
    setZoom(ZOOM.min);
    setPan(HOME);
  };
  useViewKeys(framing.turn > 0, { turnBy, zoomBy, panBy: (x, z) => setPan((p) => [clampPan(p[0] + x), clampPan(p[1] + z)]), resetView });
  const [lost, setLost] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const drawn = useRef<THREE.Scene | null>(null);
  // Before the canvas goes (React first, then three.js a moment later), while its scene is still whole.
  useEffect(() => () => void (drawn.current && release(drawn.current)), [quality]);
  const onScreen = useRef(true);
  useEffect(() => {
    if (!host.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => void (onScreen.current = e?.isIntersecting ?? true));
    io.observe(host.current);
    return () => io.disconnect();
  }, []);
  const stage = useMemo(() => ({ reducedMotion, onScreen, insets, quality }), [reducedMotion, insets, quality]);
  const inWords = (why: string) => (
    <p className="am3-note">
      <strong>{why}</strong>
      {description}
    </p>
  );
  return (
    <div className="am3-scene" ref={host}>
      <Boundary fallback={inWords("The 3D view could not start in this browser. In words, it shows this.")}>
        <Canvas
          key={quality}
          role="img"
          aria-label={description}
          frameloop="demand"
          shadows={quality === "full" ? "percentage" : false}
          dpr={quality === "full" ? [1, 1.75] : 1}
          gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.98 }}
          camera={{ manual: true, fov: FOV, near: 1, far: 900, position: [20, 30, 40] }}
          onCreated={({ gl, camera, raycaster, scene }) => {
            drawn.current = scene;
            camera.layers.enable(OVERLAY);
            raycaster.layers.enable(OVERLAY);
            gl.shadowMap.autoUpdate = false; // the shadow map is redrawn only when something that casts one changes
            gl.shadowMap.needsUpdate = true;
            gl.domElement.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              setLost(true);
            });
            gl.domElement.addEventListener("webglcontextrestored", () => {
              gl.shadowMap.needsUpdate = true;
              setLost(false);
            });
          }}
        >
          <StageContext.Provider value={stage}>
            <Atmosphere box={extent} night={night} quality={quality} />
            {quality === "full" && <Post night={night} box={extent} />}
            <Rig framing={framing} turn={turn} onTurn={setTurn} zoom={zoom} onZoom={wheel ? zoomBy : null} focus={focus} drift={drift} pan={pan} />
            <Budget />
            {children}
          </StageContext.Provider>
        </Canvas>
      </Boundary>
      {lost && inWords("The 3D view stopped. In words, it showed this.")}
      {framing.turn > 0 && (
        <div className="am3-view" role="group" aria-label="View of the scene">
          {/* aria-disabled, so a press that reaches the limit does not lose the keyboard's place. */}
          {(
            [
              ["Turn the view left", "Q", <path key="p" d="M4.5 9.5a6 6 0 1 1 1.7 4.7M4 5v4.5h4.5" />, turn <= -framing.turn, () => turnBy(-15)],
              ["Turn the view right", "E", <path key="p" d="M15.5 9.5a6 6 0 1 0-1.7 4.7M16 5v4.5h-4.5" />, turn >= framing.turn, () => turnBy(15)],
              ["Move the view closer", "+", <path key="p" d="M10 4v12M4 10h12" />, zoom >= ZOOM.max, () => zoomBy(1)],
              ["Move the view farther", "-", <path key="p" d="M4 10h12" />, zoom <= ZOOM.min, () => zoomBy(-1)],
              ["Reset view", "R", <path key="p" d="M4 9V4h5M16 11v5h-5M4 4l5 5M16 16l-5-5" />, turn === 0 && zoom === ZOOM.min && pan === HOME, resetView],
            ] as const
          ).map(([label, key, icon, stopped, press]) => (
            <button key={label} type="button" className="am3-button" aria-label={label} title={`${label} (${key})`} aria-disabled={stopped || undefined} onClick={() => !stopped && press()}>
              <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                {icon}
              </svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A low sun in the west: tops and west faces are warm and bright, south faces are half lit, and shadows run long to the east. */
const SUN = new THREE.Vector3(-0.8, 0.52, 0.22).normalize();
/**
 * Full setting, by day: an evening sun 16 degrees up, at the right of the views (they look from about 20 degrees
 * round from +z), so shadows run long to the left. Not ahead of the camera, where it would put the leaves' glow in
 * view: from there each terrace wall would shade the bed in front of it, and the beds show how the crops are doing.
 * The sky panorama is turned to put its own sun there (Atmosphere), which stands only 2 degrees up: too flat to light by.
 */
const EVENING = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(74), THREE.MathUtils.degToRad(88));
const EMBER = new THREE.Color(1, 0.5, 0.22);

/** Image-based light: a sky panorama, fetched once per visit. CC0, Poly Haven (see tools/assets/fetch_textures.py). */
/**
 * Frees what a scene drew with, shared things too. A renderer leaves a listener on every geometry, material and
 * texture it draws, and through it stays alive after its canvas has gone. The next renderer uploads them again,
 * as it must anyway.
 */
function release(scene: THREE.Scene): void {
  const all = new Set<{ dispose(): void }>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) all.add(m.geometry);
    if ((o as THREE.InstancedMesh).isInstancedMesh) all.add(o as THREE.InstancedMesh);
    for (const mat of [m.material ?? []].flat()) {
      all.add(mat);
      for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) all.add(v as THREE.Texture);
    }
  });
  if ((scene.background as THREE.Texture | null)?.isTexture) all.add(scene.background as THREE.Texture);
  for (const x of all) x.dispose();
  releaseSurfaces();
}

const SKY = { day: "sky-belfast_sunset_puresky.hdr", night: "sky-moonless_golf.hdr" };
/** A panorama, and where its sun is: the angle atan2(z, x) at which three.js shows its brightest column. */
interface Sky {
  hdr: THREE.DataTexture;
  sun: number;
}
const skies = new Map<string, Promise<Sky>>();
const skyOf = (file: string): Promise<Sky> => {
  let p = skies.get(file);
  if (!p) {
    p = new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}assets/${file}`).then((hdr) => ({ hdr, sun: sunOf(hdr) }));
    skies.set(file, p);
    p.catch(() => skies.delete(file)); // a later scene tries again
  }
  return p;
};
function sunOf(hdr: THREE.DataTexture): number {
  const { data, width, height } = hdr.image as { data: Uint16Array | Float32Array; width: number; height: number };
  const at = data instanceof Uint16Array ? (i: number): number => THREE.DataUtils.fromHalfFloat(data[i]!) : (i: number): number => data[i]!;
  let best = -1;
  let column = 0;
  for (let i = 0; i < width * height; i++) {
    const v = at(i * 4) + at(i * 4 + 1) + at(i * 4 + 2);
    if (v > best) [best, column] = [v, i % width];
  }
  return ((column + 0.5) / width - 0.5) * Math.PI * 2;
}

/**
 * Sky, haze and the one light that casts shadows. The same in every scene, so they read as one place.
 * Light setting: a hemisphere light, a plain sky colour and linear fog. Full setting: the sky panorama lights the
 * scene and stands behind it, and the air pass (post.tsx) gives the haze; the hemisphere light stands in only
 * until the panorama arrives, so nothing waits and nothing is black.
 */
function Atmosphere({ box, night, quality }: { box: Box; night: boolean; quality: Quality }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const [lit, setLit] = useState(false);
  const [cx, cy, cz, r] = useMemo(() => {
    const [a, b] = [box.min, box.max];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2];
  }, [box]);
  useLayoutEffect(() => {
    sun.current?.target.position.set(cx, cy, cz);
    sun.current?.target.updateMatrixWorld();
    gl.shadowMap.needsUpdate = true;
  }, [cx, cy, cz, r, gl]);
  // Photographic surfaces and sky light only on full: on a slow device they would hold up every frame.
  const full = quality === "full";
  const evening = full && !night;
  useLayoutEffect(() => setDetail(full), [full]); // before the first frame, so no shader is built twice
  useEffect(() => {
    if (!full) return;
    loadSurfaces();
    return onSurfaces(() => {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    });
  }, [gl, invalidate, full]);
  useEffect(() => {
    if (!full) return;
    let live = true;
    let env: THREE.Texture | null = null;
    scene.background = night ? TONE.fog : TONE.haze;
    skyOf(night ? SKY.night : SKY.day)
      .then(({ hdr, sun }) => {
        if (!live) return;
        const pm = new THREE.PMREMGenerator(gl);
        env = pm.fromEquirectangular(hdr).texture;
        pm.dispose();
        scene.environment = env;
        scene.environmentIntensity = night ? 1.8 : 0.4;
        // three.js turns a panorama by -y about the vertical: this puts the panorama's sun where the light comes from.
        const turn = night ? 0 : sun - Math.atan2(EVENING.z, EVENING.x);
        scene.environmentRotation.set(0, turn, 0);
        scene.backgroundRotation.set(0, turn, 0);
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = hdr;
        setLit(true);
        invalidate();
      })
      .catch(() => {
        /* the hemisphere light carries on alone */
      });
    return () => {
      live = false;
      if (scene.environment === env) scene.environment = null;
      scene.background = null;
      env?.dispose();
      setLit(false);
    };
  }, [gl, scene, night, invalidate, full]);
  const haze = night ? TONE.fog : TONE.haze;
  const toSun = evening ? EVENING : SUN;
  return (
    <>
      {!full && <color attach="background" args={[haze]} />}
      {!full && <fog attach="fog" args={[haze, 40, 200]} />}
      {/* Light from the whole sky, so a face in shadow is cool and dim but never black. Once the sky panorama lights the scene, by day it is all sky. */}
      <hemisphereLight args={[night ? TONE.moon : TONE.sky, TONE.bounce, (night ? 1.5 : 1.9) * (lit ? (night ? 0.25 : 0) : 1)]} />
      <directionalLight
        ref={sun}
        color={night ? TONE.moon : evening ? EMBER : TONE.sun}
        intensity={night ? 1.6 : evening ? 5.5 : 3.4}
        position={[cx + toSun.x * r * 2.2, cy + toSun.y * r * 2.2, cz + toSun.z * r * 2.2]}
        castShadow
        shadow-mapSize={quality === "full" ? [4096, 4096] : [1024, 1024]}
        shadow-radius={2}
        shadow-bias={-0.0004}
        shadow-normalBias={evening ? 0.06 : 0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-r, r, r, -r, 0.5, r * 4.4]} />
      </directionalLight>
    </>
  );
}

/** Places the camera, eases it when the view changes, and turns the view on a sideways drag. */
interface RigProps {
  framing: Framing;
  turn: number;
  onTurn: (degrees: number) => void;
  zoom: number;
  onZoom: ((steps: number) => void) | null;
  focus: V3 | null;
  drift: boolean;
  pan: Pan;
}
function Rig({ framing, turn, onTurn, zoom, onZoom, focus, drift, pan }: RigProps) {
  const { reducedMotion, insets } = useContext(StageContext);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const clear = clearArea(size.width, size.height, insets);
  const aspect = clear.width / clear.height;
  // The picture is composed for the clear area and drawn on past its edges, under whatever covers them.
  useLayoutEffect(() => {
    camera.setViewOffset(clear.width, clear.height, -insets.left, -insets.top, size.width, size.height);
    invalidate();
  }, [camera, clear.width, clear.height, insets.left, insets.top, size.width, size.height, invalidate]);
  // Half the size of what is framed: the fog begins in front of it and closes behind it.
  const radius = useMemo(() => {
    const span = [0, 1, 2].map((i) => Math.max(...framing.points.map((p) => p[i]!)) - Math.min(...framing.points.map((p) => p[i]!)));
    return Math.hypot(...span) / 2;
  }, [framing.points]);
  const focusKey = focus?.join() ?? "";
  const goal = useMemo(() => {
    const angle = aspect < 0.9 ? framing.tall : framing.wide;
    const at = focusKey ? (focusKey.split(",").map(Number) as unknown as V3) : null;
    const shot = closer(fitCamera(framing.points, angle.azimuth + turn, angle.elevation, FOV, aspect), at && clear.height < SHORT ? Math.max(zoom, 2) : zoom, at);
    if (pan === HOME) return shot;
    const { out, right } = basis(angle.azimuth + turn, 0);
    const by = right.clone().multiplyScalar(pan[0] * radius).addScaledVector(out, pan[1] * radius);
    return { ...shot, position: shot.position.clone().add(by), target: shot.target.clone().add(by) };
  }, [framing, turn, aspect, zoom, focusKey, clear.height, pan, radius]);
  const now = useRef<{ p: THREE.Vector3; t: THREE.Vector3; d: number } | null>(null);
  const snap = useRef(true);
  const lastAspect = useRef(aspect);
  useLayoutEffect(() => {
    if (reducedMotion || lastAspect.current !== aspect) snap.current = true; // no easing: reduced motion, or a resize
    lastAspect.current = aspect;
    invalidate();
  }, [goal, reducedMotion, aspect, invalidate]);

  useFrame((_, dt) => {
    const c = (now.current ??= { p: goal.position.clone(), t: goal.target.clone(), d: goal.distance });
    const k = snap.current ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 7);
    snap.current = false;
    c.p.lerp(goal.position, k);
    c.t.lerp(goal.target, k);
    c.d += (goal.distance - c.d) * k;
    camera.position.copy(c.p);
    if (drift && !reducedMotion) {
      const a = Math.sin(performance.now() / 6400) * 0.028; // about 1.6 degrees either way, over 40 seconds
      const x = c.p.x - c.t.x;
      const z = c.p.z - c.t.z;
      camera.position.set(c.t.x + x * Math.cos(a) + z * Math.sin(a), c.p.y, c.t.z - x * Math.sin(a) + z * Math.cos(a));
    }
    camera.lookAt(c.t);
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = c.d + radius * 0.5;
      fog.far = c.d + radius * 5;
    }
    if (c.p.distanceToSquared(goal.position) > 1e-5) invalidate();
  });

  const turnNow = useRef(turn);
  turnNow.current = turn;
  useEffect(() => {
    if (framing.turn <= 0) return;
    const el = gl.domElement;
    let from: { x: number; turn: number } | null = null;
    const down = (e: PointerEvent): void => {
      if (e.isPrimary && e.button === 0) from = { x: e.clientX, turn: turnNow.current };
    };
    const move = (e: PointerEvent): void => {
      if (!from || !(e.buttons & 1)) return;
      const dx = e.clientX - from.x;
      if (Math.abs(dx) > 6) onTurn(Math.max(-framing.turn, Math.min(framing.turn, Math.round(from.turn - dx * 0.2))));
    };
    const up = (): void => void (from = null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointercancel", up);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointercancel", up);
      window.removeEventListener("pointerup", up);
    };
  }, [gl, framing.turn, onTurn]);
  const zoomNow = useRef(onZoom);
  zoomNow.current = onZoom;
  const wheels = onZoom !== null;
  useEffect(() => {
    if (!wheels) return;
    const el = gl.domElement;
    let sum = 0; // a trackpad sends many small moves: one step of zoom for each notch's worth
    const roll = (e: WheelEvent): void => {
      if (e.ctrlKey) return; // the browser's own page zoom
      e.preventDefault();
      sum += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40;
      if (Math.abs(sum) < 80) return;
      zoomNow.current?.(sum < 0 ? 1 : -1);
      sum = 0;
    };
    el.addEventListener("wheel", roll, { passive: false });
    return () => el.removeEventListener("wheel", roll);
  }, [gl, wheels]);
  return null;
}

/** Adaptive pixel ratio: if a run of frames is slow, stop drawing extra pixels. */
function Budget() {
  const slow = useRef(0);
  useFrame((state, dt) => {
    if (dt > 0.25) return; // a lone frame, not a run
    slow.current = dt > 0.045 ? slow.current + 1 : Math.max(0, slow.current - 1);
    if (slow.current > 20 && state.viewport.dpr > 1) {
      state.setDpr(1);
      slow.current = 0;
    }
  });
  return null;
}

/**
 * Moves a list of numbers towards `target` and hands every step to `apply`: a short run of frames, then silence.
 * With reduced motion, and on first use, the target is applied at once.
 */
export function useEased(target: readonly number[], apply: (values: Float32Array) => void, ms: number, deps: readonly unknown[]): void {
  const { reducedMotion } = useContext(StageContext);
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const run = useRef<{ from: Float32Array; to: Float32Array; now: Float32Array; start: number; busy: boolean } | null>(null);
  const applyNow = useRef(apply);
  applyNow.current = apply;
  const key = target.join(",");
  useLayoutEffect(() => {
    const to = Float32Array.from(target);
    const r = run.current;
    run.current = !r || reducedMotion || r.now.length !== to.length ? { from: to, to, now: to.slice(), start: 0, busy: false } : { from: r.now.slice(), to, now: r.now, start: performance.now(), busy: true };
    applyNow.current(run.current.now);
    gl.shadowMap.needsUpdate = true;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `target`
  }, [key, reducedMotion, gl, invalidate, ...deps]);
  useFrame(() => {
    const r = run.current;
    if (!r?.busy) return;
    const t = Math.min(1, (performance.now() - r.start) / ms);
    const e = t * t * (3 - 2 * t);
    for (let i = 0; i < r.now.length; i++) r.now[i] = r.from[i]! + (r.to[i]! - r.from[i]!) * e;
    r.busy = t < 1;
    applyNow.current(r.now);
    gl.shadowMap.needsUpdate = true;
    if (r.busy) invalidate();
  });
}

/** Calls `step` about `fps` times a second while `active`. Stops with reduced motion, a hidden tab, or the canvas off screen. */
export function useIdle(active: boolean, step: (seconds: number) => void, fps = 30): void {
  const { reducedMotion, onScreen } = useContext(StageContext);
  const invalidate = useThree((s) => s.invalidate);
  const on = active && !reducedMotion;
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => {
      if (!document.hidden && onScreen.current) invalidate();
    }, 1000 / fps);
    return () => window.clearInterval(id);
  }, [on, fps, invalidate, onScreen]);
  const stepNow = useRef(step);
  stepNow.current = step;
  useFrame(() => {
    if (on) stepNow.current(performance.now() / 1000);
  });
}

/** Sets the pointer cursor over things that can be clicked. A hint only: nothing depends on hover. */
export function useCursor(): { onPointerOver: () => void; onPointerOut: () => void } {
  const el = useThree((s) => s.gl.domElement);
  return useMemo(() => ({ onPointerOver: () => void (el.style.cursor = "pointer"), onPointerOut: () => void (el.style.cursor = "") }), [el]);
}
