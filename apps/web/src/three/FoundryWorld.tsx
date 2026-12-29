// Foundry in 3D: the network as ducts on the ground. Everything that moves is redrawn from one list of numbers, so
// easing between two states is easing the list.
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { moduleFor, type BlackoutState } from "@aftermath/simulation";
import { entitiesOf, type CrisisSceneProps } from "./crisisModel.js";
import { Flows } from "./flowLines.js";
import { gridView, type GridView } from "./foundryModel.js";
import { buildGrid, buildGround, CELL, GAUGE, gridModels, groundSpots, KW, layoutGrid, STORE_HEIGHT, type Duct, type GridSite } from "./foundrySite.js";
import type { V3 } from "./frame.js";
import { Geo, UNIT_BOX } from "./geo.js";
import { Batch } from "./harvestRig.js";
import { Plate } from "./labels.js";
import { MAT } from "./materials.js";
import { Models } from "./models.js";
import { TONE } from "./palette.js";
import { Brackets, Scatter } from "./props.js";
import { Stage, useCursor, useEased, useIdle, useStageQuality, type Framing } from "./stage.js";

const ANGLES = { wide: { azimuth: 24, elevation: 38 }, tall: { azimuth: 42, elevation: 48 }, turn: 60 };
const NONE: readonly string[] = [];

type Props = Omit<CrisisSceneProps, "state"> & { state: BlackoutState; description: string };

export function Grid({ scenario, state, selected, onSelect, reducedMotion, insets, quality, wheel, playing = false, flows, changed = NONE, description }: Props) {
  const site = useMemo(() => layoutGrid(moduleFor(scenario).init(scenario) as BlackoutState), [scenario]);
  const framing = useMemo<Framing>(() => ({ points: site.frame, ...ANGLES }), [site]);
  const view = gridView(scenario, state);
  const at = (id: string): V3 | null => placeOf(site, view, id);
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={framing} extent={site.extent} insets={insets} quality={quality} wheel={wheel} night focus={selected ? at(selected) : null}>
      <World site={site} view={view} scenario={scenario} state={state} playing={playing} changed={changed} selected={selected} onSelect={onSelect} />
      {flows && <Flows flows={flows} at={at} />}
    </Stage>
  );
}

const along = (d: Duct, t: number, side = 0): [number, number] => [d.a[0] + (d.b[0] - d.a[0]) * t + Math.sin(d.turn) * side, d.a[1] + (d.b[1] - d.a[1]) * t + Math.cos(d.turn) * side];

/** Where the name of a line or of the placed link floats: on the open ground beside it, clear of the yards' names. */
function nameOf(site: GridSite, view: GridView, id: string): V3 | null {
  const i = view.lines.findIndex((l) => (id === "link" ? l.linked : l.id === id));
  const d = site.ducts[i];
  if (!d) return null;
  const linked = view.lines[i]!.linked;
  const [x, z] = along(d, id === "link" ? 0.9 : linked ? 0.25 : 0.5, (linked ? d.beside + site.linkWidth / 2 : d.width / 2) + 1.5);
  return [x, 0.1, z];
}

/** The middle of an object on the ground. */
function placeOf(site: GridSite, view: GridView, id: string): V3 | null {
  const node = site.nodes.find((n) => n.id === id);
  if (node) return [node.x, 0.2, node.z];
  if (id === "link") {
    const i = view.lines.findIndex((l) => l.linked);
    if (i < 0) return [site.cart.x, 0.2, site.cart.z];
    const [x, z] = along(site.ducts[i]!, 0.72, site.ducts[i]!.beside);
    return [x, 0.2, z];
  }
  const duct = site.ducts.find((d) => d.id === id);
  if (!duct) return null;
  const [x, z] = along(duct, 0.5);
  return [x, 0.1, z];
}




function pack(v: GridView): number[] {
  return [
    v.meter.cells,
    ...v.lines.flatMap((l) => [l.closed ? 1 : 0, l.linked ? 1 : 0, l.own, l.link]),
    ...v.generators.flatMap((g) => [g.dispatch, g.output, g.store ?? 0]),
    ...v.yards.map((y) => (y.lit ? 1 : 0)),
    ...v.loads.flatMap((l) => [l.on ? 1 : 0, l.lit ? 1 : 0]),
  ];
}

/** The moving parts. Lamp light always stands for power, white for what the learner has set. */
function createGridRig(site: GridSite, shape: GridView) {
  const glow = new Batch(UNIT_BOX, MAT.glow, 200, false);
  const marks = new Batch(UNIT_BOX, MAT.mark, 80, false);
  const solid = new Batch(UNIT_BOX, MAT.tint, 60);
  const pulse = new Batch(UNIT_BOX, MAT.mark, 260, false);
  const group = new THREE.Group();
  group.add(glow.mesh, marks.mesh, solid.mesh, pulse.mesh);
  const rotor = new THREE.Group();
  const blades = new Geo(2);
  for (let i = 0; i < 3; i++) blades.box(0.2, 2.1, 0.06, 0, 0, 0, TONE.mark, { rot: [0, 0, (i * Math.PI * 2) / 3], vary: 0.03 });
  blades.box(0.3, 0.3, 0.24, 0, -0.15, 0, TONE.concrete);
  const rotorMesh = new THREE.Mesh(blades.build(), MAT.matte);
  rotorMesh.castShadow = true;
  rotor.add(rotorMesh);
  const wind = site.nodes.find((n) => n.look === "wind");
  if (wind) {
    rotor.position.set(wind.x, 5.58, wind.z + 0.52);
    group.add(rotor);
  }
  const node = (id: string) => site.nodes.find((n) => n.id === id)!;
  /** Bands that carry power now: the duct, how far beside it, and the width. */
  let live: { d: Duct; side: number; w: number }[] = [];
  let turning = 0;

  const ripple = (seconds: number): void => {
    pulse.begin();
    for (const { d, side, w } of live) {
      for (let s = (seconds * 1.6) % 1.1; s < d.length; s += 1.1) {
        const [x, z] = along(d, s / d.length, side);
        pulse.put(x, 0.17, z, 0.16, 0.02, w * 0.7, undefined, d.turn);
      }
    }
    pulse.end();
    rotor.rotation.z = -seconds * turning * 1.6;
  };

  return {
    group,
    ripple,
    update(v: ArrayLike<number>): void {
      for (const b of [glow, marks, solid]) b.begin();
      live = [];
      let k = 0;
      const next = (): number => v[k++]!;
      const cells = next();
      for (let c = 0; c < Math.min(shape.meter.slots, Math.ceil(cells - 1e-6)); c++) {
        const s = (c + 0.5) * CELL.pitch;
        glow.put(site.meter.x + site.meter.dx * s, 0.2, site.meter.z + site.meter.dz * s, CELL.size, CELL.size * Math.min(1, cells - c), CELL.size, undefined, site.meter.turn);
      }
      const band = (d: Duct, side: number, kw: number): void => {
        if (kw < 0.05) return;
        const [x, z] = along(d, 0.5, side);
        glow.put(x, 0.09, z, d.length, 0.06, kw * KW, undefined, d.turn);
        live.push({ d, side, w: kw * KW });
      };
      let placed = 0;
      shape.lines.forEach((_l, i) => {
        const d = site.ducts[i]!;
        const [closed, linked, own, link] = [next(), next(), next(), next()];
        band(d, 0, own);
        // The switch at the start of the line: its arm lies across the gap when closed and stands up when open.
        const [hx, hz] = along(d, 0.12);
        const [ax, az] = along(d, 0.12, -d.width / 2 - 0.22);
        solid.put(ax, 0, az, 0.14, 0.7, 0.14, TONE.rust, d.turn);
        marks.put(hx, 0.72, hz, 0.12, 0.09, (d.width + 0.6) * closed, undefined, d.turn);
        marks.put(ax, 0.7, az, 0.12, (d.width + 0.6) * (1 - closed), 0.09, undefined, d.turn);
        if (linked > 0.01) {
          const [x, z] = along(d, 0.5, d.beside);
          solid.put(x, -0.06, z, d.length * linked, 0.12, site.linkWidth, TONE.timber, d.turn);
          for (const side of [-1, 1]) {
            const [ex, ez] = along(d, 0.5, d.beside + side * (site.linkWidth / 2));
            marks.put(ex, 0, ez, d.length * linked, 0.1, 0.05, undefined, d.turn);
          }
          band(d, d.beside, link);
        }
        placed = Math.max(placed, linked);
      });
      // The spare link waits as a rolled mat on the ground.
      if (site.linkWidth > 0) {
        solid.put(site.cart.x, 0, site.cart.z, 1.3 * (1 - placed), 0.5, site.linkWidth, TONE.timber);
        marks.put(site.cart.x, 0.5, site.cart.z, 1.3 * (1 - placed), 0.03, 0.08);
      }
      turning = 0;
      for (const g of shape.generators) {
        const n = node(g.id);
        const [dispatch, output, store] = [next(), next(), next()];
        glow.put(n.x + 0.95, 0.13, n.z + 0.92, 0.26, output * GAUGE, 0.04);
        marks.put(n.x + 0.95, 0.11 + dispatch * GAUGE, n.z + 0.96, 0.56, 0.05, 0.05);
        if (g.store !== null) solid.put(n.x - 0.6, 0.12, n.z + 0.75, 0.8, STORE_HEIGHT * store, 0.8, TONE.straw);
        if (n.look === "wind") turning = output > 0 ? 1 : 0;
      }
      for (const y of shape.yards) {
        const n = node(y.id);
        const lit = next();
        glow.put(n.x + 0.95, 2.38, n.z + 0.7, 0.3 * lit, 0.24, 0.3 * lit);
      }
      shape.loads.forEach((l, i) => {
        const n = node(l.id);
        const [on, lit] = [next(), next()];
        marks.put(n.x - 1.25, 0.35 + 1.65 * on, n.z + 1.35, 0.46, 0.3, 0.04);
        for (const p of site.panes.get(l.id) ?? []) glow.put(p.x, p.y + 0.1, p.z + 0.02, p.w * lit, p.h, 0.04);
        const d = site.ducts[shape.lines.length + i]!;
        if (lit > 0.5) band(d, 0, d.width / KW);
      });
      for (const b of [glow, marks, solid]) b.end();
      ripple(0);
    },
    dispose(): void {
      for (const b of [glow, marks, solid, pulse]) b.mesh.dispose();
      rotorMesh.geometry.dispose();
    },
  };
}

type WorldProps = Pick<Props, "scenario" | "state" | "selected" | "onSelect"> & { site: GridSite; view: GridView; playing: boolean; changed: readonly string[] };

function World({ site, view, scenario, state, playing, changed, selected, onSelect }: WorldProps) {
  const shape = useMemo(() => gridView(scenario, moduleFor(scenario).init(scenario) as BlackoutState), [scenario]);
  const full = useStageQuality() === "full";
  const statics = useMemo(() => ({ mass: buildGrid(site, shape), land: buildGround(site), spots: groundSpots(site, full), models: gridModels(site) }), [site, shape, full]);
  const rig = useMemo(() => createGridRig(site, shape), [site, shape]);
  useEffect(() => () => void (statics.mass.dispose(), statics.land.dispose()), [statics]);
  useEffect(() => () => rig.dispose(), [rig]);
  const ticks = useRef({ last: state.tick, moved: 1 });
  if (ticks.current.last !== state.tick) ticks.current = { last: state.tick, moved: Math.abs(state.tick - ticks.current.last) };
  useEased(pack(view), rig.update, Math.min(1500, 400 + 140 * ticks.current.moved), [rig]);
  useIdle(playing, rig.ripple);

  const cursor = useCursor();
  const width = useThree((s) => s.size.width);
  // A line is thin under a finger, so on a small canvas it can be picked a little beside itself.
  // Fourteen names do not fit a small canvas: there, lines and yards are named when they matter. The list has them all.
  const roomy = width >= 900;
  return (
    <>
      <mesh geometry={statics.land} material={MAT.land} receiveShadow dispose={null} />
      <mesh geometry={statics.mass} material={MAT.matte} castShadow receiveShadow dispose={null} />
      <primitive object={rig.group} />
      <Scatter spots={statics.spots} />
      <Models list={statics.models} />
      {entitiesOf(scenario, state).map((e) => {
        const spot = placeOf(site, view, e.id);
        if (!spot) return null;
        const node = site.nodes.find((n) => n.id === e.id);
        const duct = e.kind === "line" ? site.ducts.find((d) => d.id === e.id) : undefined;
        const half = node?.half ?? 0.9;
        const pick = (ev: ThreeEvent<MouseEvent>): void => {
          ev.stopPropagation();
          if (ev.delta < 6) onSelect(e.id);
        };
        const differs = changed.includes(e.id);
        const named = selected === e.id || differs || (node && node.look !== "yard") || (roomy ? true : e.status === "critical");
        return (
          <group key={e.id}>
            <mesh position={[spot[0], duct ? 0.3 : (node?.tall ?? 0.9) / 2, spot[2]]} rotation-y={duct?.turn ?? 0} visible={false} onClick={pick} {...cursor}>
              <boxGeometry args={duct ? (roomy ? [duct.length, 0.6, Math.max(1.1, duct.width + 0.4)] : [duct.length, 1, 2.4]) : [half * 2, node?.tall ?? 0.9, half * 2]} />
            </mesh>
            {selected === e.id && <Brackets x0={spot[0] - half - 0.2} x1={spot[0] + half + 0.2} z0={spot[2] - half - 0.2} z1={spot[2] + half + 0.2} y={0.16} />}
            {named && <Plate at={node ? [spot[0], node.tall + 0.5, spot[2]] : (nameOf(site, view, e.id) ?? [spot[0], 0.1, spot[2] + 1.7])} text={e.label} status={e.status} marks={differs ? ["differs"] : []} selected={selected === e.id} onClick={() => onSelect(e.id)} />}
          </group>
        );
      })}
    </>
  );
}
