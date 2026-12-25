// The crisis in 3D. Harvest is drawn as its terraces; any other kind as labelled blocks, one per object.
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SETTLEMENT, type Entity, type HarvestState } from "@aftermath/simulation";
import { describeScene, entitiesOf, harvestView, isHarvest, type CrisisSceneProps, type FieldView, type HarvestView } from "./crisisModel.js";
import { corners, type Box, type V3 } from "./frame.js";
import { Geo, heightfield, noise } from "./geo.js";
import { createHarvestRig } from "./harvestRig.js";
import { Plate, type Glyph } from "./labels.js";
import { MAT } from "./materials.js";
import { TONE } from "./palette.js";
import { Brackets, Scatter } from "./props.js";
import { buildSite, buildSiteTerrain, dockAt, landTone, layoutSite, siteSpots, X0, type Rect, type Site } from "./site.js";
import { Stage, useCursor, useEased, useIdle, type Framing } from "./stage.js";

export { describeScene } from "./crisisModel.js";
export type { CrisisSceneProps } from "./crisisModel.js";

const ANGLES = { wide: { azimuth: 27, elevation: 33 }, tall: { azimuth: 12, elevation: 44 }, turn: 40 };

export default function CrisisScene(props: CrisisSceneProps) {
  const { scenario, state } = props;
  const description = describeScene(scenario, state, props.selected);
  return isHarvest(scenario, state) ? <Terraces {...props} state={state} description={description} /> : <StandIn {...props} description={description} />;
}

const NONE: readonly string[] = [];
type Inner<S> = Omit<CrisisSceneProps, "state"> & { state: S; description: string };

/** The middle of an object, for the view to close in on. */
function centreOf(site: Site, view: HarvestView, id: string | null): V3 | null {
  const mid = (r: { x0: number; x1: number; z0: number; z1: number; y: number }): V3 => [(r.x0 + r.x1) / 2, r.y, (r.z0 + r.z1) / 2];
  if (id === "reservoir") return mid(site.basin);
  if (id === "compost") return mid(site.store);
  const level = site.levels[view.fields.findIndex((f) => f.id === id)];
  return level ? [level.length / 2, level.y, level.zc] : null;
}

function Terraces({ scenario, state, selected, onSelect, reducedMotion, insets, quality, wheel, playing = false, flows, changed = NONE, description }: Inner<HarvestState>) {
  const view = harvestView(scenario, state);
  const lengths = view.fields.map((f) => f.length).join();
  const site = useMemo(() => layoutSite(lengths.split(",").map(Number)), [lengths]);
  const framing = useMemo<Framing>(() => ({ points: site.frame, ...ANGLES }), [site]);
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={framing} extent={site.extent} insets={insets} quality={quality} wheel={wheel} focus={centreOf(site, view, selected)}>
      <TerraceWorld site={site} view={view} state={state} playing={playing} changed={changed} selected={selected} onSelect={onSelect} entities={entitiesOf(scenario, state)} />
      {flows && <Flows flows={flows} at={(id) => (id === SETTLEMENT ? dockCentre(site, view.dock.slots) : centreOf(site, view, id))} />}
    </Stage>
  );
}

const dockCentre = (site: Site, slots: number): V3 => {
  const at = dockAt(site, slots / 2);
  return [at.x, at.y + 0.4, at.z];
};
/** Drawn share and length of the pieces a line is made of. The pattern carries the meaning, not a colour. */
const LINE = { observed: { piece: 1, gap: 0, r: 0.055 }, inferred: { piece: 0.42, gap: 0.3, r: 0.05 }, uncertain: { piece: 0.1, gap: 0.3, r: 0.045 } } as const;

/** Flows as arcs from object to object. */
function Flows({ flows, at }: { flows: NonNullable<CrisisSceneProps["flows"]>; at: (id: string) => V3 | null }) {
  const lines = flows.flatMap((f, i) => {
    const [a, b] = [at(f.from), at(f.to)];
    return a && b ? [{ known: f.known, a, b, side: ((i % 3) - 1) * 0.35 }] : [];
  });
  const key = JSON.stringify(lines);
  const shape = useMemo(() => {
    const g = new Geo(1);
    for (const { known, a, b, side } of JSON.parse(key) as typeof lines) {
      const top = Math.max(a[1], b[1]) + 1.5;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0] + side, a[1] + 0.3, a[2]), new THREE.Vector3((a[0] + b[0]) / 2 + side, top, (a[2] + b[2]) / 2), new THREE.Vector3(b[0] + side, b[1] + 0.3, b[2]));
      const length = curve.getLength();
      const { piece, gap, r } = LINE[known];
      const step = gap === 0 ? length : piece + gap;
      for (let s = 0; s < length - 1e-3; s += step) {
        const end = Math.min(length, gap === 0 ? length : s + piece);
        const points = Array.from({ length: gap === 0 ? 24 : 3 }, (_, k, n = gap === 0 ? 23 : 2) => curve.getPointAt((s + ((end - s) * k) / n) / length));
        g.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length - 1, r, 5).toNonIndexed(), 1, 1, 1, 0, 0, 0, TONE.mark, { vary: 0 });
      }
    }
    return g.build();
  }, [key]);
  useEffect(() => () => shape.dispose(), [shape]);
  return <mesh geometry={shape} material={MAT.mark} />;
}

/** The symbols after a terrace's name. None while planning: the plan view gives no verdict. */
const marksOf = (f: FieldView): Glyph[] => [...(f.limiting === "water" ? (["water"] as const) : f.limiting === "nutrients" ? (["nutrients"] as const) : []), ...(f.runoff ? (["runoff"] as const) : [])];

interface TerraceWorldProps {
  site: Site;
  view: HarvestView;
  state: HarvestState;
  playing: boolean;
  changed: readonly string[];
  selected: string | null;
  onSelect: (id: string) => void;
  entities: Entity[];
}

function TerraceWorld({ site, view, state, playing, changed, selected, onSelect, entities }: TerraceWorldProps) {
  const crops = view.fields.map((f) => f.crop).join();
  const mounds = Math.min(60, state.compost.initial); // shortcut: at most 60 heaps are drawn; raise it if a scenario has more compost units
  const { slots, goal } = view.dock;
  const statics = useMemo(() => ({ mass: buildSite(site, view.scale, { slots, goal }), land: buildSiteTerrain(site), spots: siteSpots(site) }), [site, view.scale, slots, goal]);
  const rig = useMemo(() => createHarvestRig(site, crops.split(","), mounds, slots, true), [site, crops, mounds, slots]);
  useEffect(() => () => void (statics.mass.dispose(), statics.land.dispose()), [statics]);
  useEffect(() => () => rig.dispose(), [rig]);

  // One step eases over a short moment; a whole season run at once takes a little longer.
  const ticks = useRef({ last: state.tick, moved: 1 });
  if (ticks.current.last !== state.tick) ticks.current = { last: state.tick, moved: Math.abs(state.tick - ticks.current.last) };
  useEased(rig.pack(view), rig.update, Math.min(1800, 450 + 140 * ticks.current.moved), [rig]);
  useIdle(playing, rig.ripple);

  // On a narrow canvas the terrace plates hang inwards from the site's west edge, so none is cut off.
  const narrow = useThree((three) => three.size.width < 560);
  const b = site.basin;
  const s = site.store;
  const places: { id: string; rect: Rect; plate: [number, number, number]; height: number }[] = [
    { id: "reservoir", rect: { x0: b.x0 - 0.4, x1: b.x1 + 0.4, z0: b.z0 - 0.4, z1: b.z1 + 0.4, y: b.y + b.depth + 0.02 }, plate: [0.5, b.y + b.depth + 0.75, b.z0], height: 1.9 },
    { id: "compost", rect: { x0: s.x0 - 0.2, x1: s.x1 + 0.2, z0: s.z0 - 0.2, z1: s.z1 + 0.2, y: s.y + 0.1 }, plate: [(s.x0 + s.x1) / 2, s.y + 2.1, s.z0], height: 1.6 },
    ...site.levels.map((L, i) => ({ id: view.fields[i]!.id, rect: { x0: -0.45, x1: L.length + 0.4, z0: L.fz0 - 0.3, z1: L.fz1 + 0.3, y: L.y + 0.08 }, plate: [narrow ? X0 : -2.35, L.y + 1.15, L.zc] as [number, number, number], height: 0.9 })),
  ];
  const cursor = useCursor();
  return (
    <>
      <mesh geometry={statics.land} material={MAT.matte} receiveShadow dispose={null} />
      <mesh geometry={statics.mass} material={MAT.matte} castShadow receiveShadow dispose={null} />
      <primitive object={rig.group} />
      <Scatter spots={statics.spots} />
      {places.map(({ id, rect, plate, height }) => {
        const entity = entities.find((e) => e.id === id);
        const field = view.fields.find((f) => f.id === id);
        const pick = (e: ThreeEvent<MouseEvent>): void => {
          e.stopPropagation();
          if (e.delta < 6) onSelect(id);
        };
        return (
          <group key={id}>
            <mesh position={[(rect.x0 + rect.x1) / 2, rect.y + height / 2, (rect.z0 + rect.z1) / 2]} visible={false} onClick={pick} {...cursor}>
              <boxGeometry args={[rect.x1 - rect.x0, height, rect.z1 - rect.z0]} />
            </mesh>
            {selected === id && <Brackets {...rect} />}
            <Plate at={plate} text={entity?.label ?? id} status={entity?.status} marks={[...(field ? marksOf(field) : []), ...(changed.includes(id) ? (["differs"] as const) : [])]} selected={selected === id} fromLeft={narrow && !!field} onClick={() => onSelect(id)} />
          </group>
        );
      })}
    </>
  );
}

const GAP = 3.2;
const BEACON: Record<Entity["status"], THREE.Color> = { ok: TONE.leafLight, warning: TONE.lamp, critical: TONE.rust, inactive: TONE.concreteLight };

/** Any crisis without a drawn scene of its own: one plain block per object, with its name and status symbol. */
function StandIn({ scenario, state, selected, onSelect, reducedMotion, description }: Inner<CrisisSceneProps["state"]>) {
  const entities = entitiesOf(scenario, state);
  const count = entities.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));
  const [framing, extent] = useMemo<[Framing, Box]>(() => {
    const max: V3 = [(cols - 0.3) * GAP, 3, (rows - 0.2) * GAP];
    return [{ points: corners({ min: [-GAP * 0.7, 0, -GAP * 0.7], max }), ...ANGLES }, { min: [-GAP * 3, -2, -GAP * 3], max: [max[0] + GAP * 3, 5, max[2] + GAP * 3] }];
  }, [cols, rows]);
  const statics = useMemo(() => {
    const g = new Geo(2);
    g.box(cols * GAP + 1.4, 0.3, rows * GAP + 1.4, ((cols - 1) * GAP) / 2, -0.3, ((rows - 1) * GAP) / 2, TONE.concreteDark, { top: TONE.concrete });
    for (let i = 0; i < count; i++) {
      g.box(1.7, 0.9, 1.7, (i % cols) * GAP, 0, Math.floor(i / cols) * GAP, TONE.concrete, { top: TONE.moss, topShare: 0.5, vary: 0.12 });
      g.box(0.5, 0.25, 0.5, (i % cols) * GAP, 0.9, Math.floor(i / cols) * GAP, TONE.concreteLight);
    }
    return { mass: g.build(), land: heightfield(-40, -40, 40 + cols * GAP, 40 + rows * GAP, 2.2, (x, z) => -0.32 - noise(x * 0.2, z * 0.2) * 0.5, (x, z, _y, steep) => landTone(x, z, steep)) };
  }, [cols, rows, count]);
  useEffect(() => () => void (statics.mass.dispose(), statics.land.dispose()), [statics]);
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={framing} extent={extent}>
      <mesh geometry={statics.land} material={MAT.matte} receiveShadow dispose={null} />
      <mesh geometry={statics.mass} material={MAT.matte} castShadow receiveShadow dispose={null} />
      <Plate at={[((cols - 1) * GAP) / 2, 0.1, (rows - 0.45) * GAP]} text={count ? `Stand-in view: ${scenario.title}` : `No view yet: ${scenario.title}`} />
      {entities.map((e, i) => (
        <Block key={e.id} entity={e} x={(i % cols) * GAP} z={Math.floor(i / cols) * GAP} selected={selected === e.id} onSelect={onSelect} />
      ))}
    </Stage>
  );
}

function Block({ entity, x, z, selected, onSelect }: { entity: Entity; x: number; z: number; selected: boolean; onSelect: (id: string) => void }) {
  const cursor = useCursor();
  const pick = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    if (e.delta < 6) onSelect(entity.id);
  };
  const status = entity.status;
  return (
    <group>
      <mesh position={[x, 0.8, z]} visible={false} onClick={pick} {...cursor}>
        <boxGeometry args={[2, 1.8, 2]} />
      </mesh>
      {/* The beacon repeats the status as a solid: ball, diamond, pyramid or ring. */}
      <mesh position={[x, 1.55, z]} castShadow>
        {status === "ok" ? <icosahedronGeometry args={[0.3, 1]} /> : status === "warning" ? <octahedronGeometry args={[0.36]} /> : status === "critical" ? <coneGeometry args={[0.36, 0.56, 3]} /> : <torusGeometry args={[0.26, 0.07, 6, 14]} />}
        <meshLambertMaterial color={BEACON[status]} />
      </mesh>
      {selected && <Brackets x0={x - 1.05} x1={x + 1.05} z0={z - 1.05} z1={z + 1.05} y={0} />}
      <Plate at={[x, 2.15, z]} text={entity.label} status={status} selected={selected} onClick={() => onSelect(entity.id)} />
    </group>
  );
}
