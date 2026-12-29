// The crisis in 3D. Harvest is drawn as its terraces, Foundry as its network and Exchange as its market.
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import { SETTLEMENT, type BlackoutState, type Entity, type ExchangeState, type HarvestState, type NexusState } from "@aftermath/simulation";
import { describeScene, entitiesOf, harvestView, isHarvest, type CrisisSceneProps, type FieldView, type HarvestView } from "./crisisModel.js";
import type { V3 } from "./frame.js";
import { City } from "./NexusWorld.js";
import { Shopfront } from "./ExchangeWorld.js";
import { Flows } from "./flowLines.js";
import { Grid } from "./FoundryWorld.js";
import { createHarvestRig } from "./harvestRig.js";
import { Plate, type Glyph } from "./labels.js";
import { MAT } from "./materials.js";
import { Models, Sails, useUnitModels } from "./models.js";
import { TONE } from "./palette.js";
import { Brackets, Scatter } from "./props.js";
import { buildSite, buildSiteTerrain, dockAt, layoutSite, siteModels, siteSpots, X0, type Rect, type Site } from "./site.js";
import { Stage, useCursor, useEased, useIdle, useStageQuality, type Framing } from "./stage.js";

export { describeScene } from "./crisisModel.js";
export type { CrisisSceneProps } from "./crisisModel.js";

const ANGLES = { wide: { azimuth: 27, elevation: 33 }, tall: { azimuth: 12, elevation: 44 }, turn: 60 };

export default function CrisisScene(props: CrisisSceneProps) {
  const { scenario, state } = props;
  const description = describeScene(scenario, state, props.selected);
  if (scenario.kind === "blackout" && state.kind === "blackout") return <Grid {...props} state={state as BlackoutState} description={description} />;
  if (scenario.kind === "exchange" && state.kind === "exchange") return <Shopfront {...props} state={state as ExchangeState} description={description} />;
  if (state.kind === "nexus") return <City {...props} state={state as NexusState} description={description} />;
  return isHarvest(scenario, state) ? <Terraces {...props} state={state} description={description} /> : null;
}

const NONE: readonly string[] = [];
export type Inner<S> = Omit<CrisisSceneProps, "state"> & { state: S; description: string };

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
/** The symbols after a terrace's name. None while planning: the plan view gives no verdict. */
const marksOf = (f: FieldView): Glyph[] => [...(f.limiting === "water" ? (["water"] as const) : f.limiting === "nutrients" ? (["nutrients"] as const) : []), ...(f.runoff ? (["runoff"] as const) : [])];

/** What fills the crates on the dock. */
const HARVEST = ["lettuce_crate", "carrot_crate", "potato_crate", "tomato_crate"] as const;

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
  const full = useStageQuality() === "full";
  const statics = useMemo(() => ({ mass: buildSite(site, view.scale, { slots, goal }), land: buildSiteTerrain(site), spots: siteSpots(site, 9, full), models: siteModels(site) }), [site, view.scale, slots, goal, full]);
  const food = useUnitModels(HARVEST);
  const rig = useMemo(() => createHarvestRig(site, crops.split(","), mounds, slots, true, food), [site, crops, mounds, slots, food]);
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
      <mesh geometry={statics.land} material={MAT.land} receiveShadow dispose={null} />
      <mesh geometry={statics.mass} material={MAT.matte} castShadow receiveShadow dispose={null} />
      <primitive object={rig.group} />
      <Scatter spots={statics.spots} />
      <Models list={statics.models} />
      <Sails list={statics.models} turning={playing} />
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
