// Exchange in 3D: a stall for each good with its price post, crates and sales, and the cash rack in front.
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { moduleFor, mulberry32, type ExchangeState } from "@aftermath/simulation";
import type { Inner } from "./CrisisScene.js";
import { entitiesOf } from "./crisisModel.js";
import { shopView, type ShopView } from "./exchangeModel.js";
import { Flows } from "./flowLines.js";
import type { Box, V3 } from "./frame.js";
import { fbm, Geo, heightfield, smooth, UNIT_BOX, woods } from "./geo.js";
import { Batch } from "./harvestRig.js";
import { Plate } from "./labels.js";
import { MAT } from "./materials.js";
import { Models, useUnitModels, type Put, type UnitModel } from "./models.js";
import { TONE } from "./palette.js";
import { Brackets, Scatter, type Spot } from "./props.js";
import { landTone } from "./site.js";
import { Stage, useCursor, useEased, useStageQuality, type Framing } from "./stage.js";

const ANGLES = { wide: { azimuth: 16, elevation: 36 }, tall: { azimuth: 46, elevation: 48 }, turn: 60 };
const NONE: readonly string[] = [];
const STALL = 7.6;
const CRATE = 0.4;
const PITCH = 0.5;
const COLS = 8;
/** Most crates of one kind that are drawn: three layers of eight. */
const MOST = 40;
const RACK = { z: 7.6, size: 0.34, pitch: 0.44 } as const;
/** World distance of one day on the delivery road behind a stall, and where the road begins: past what the awning hides. */
const DAY = 1.9;
const ROAD = -6.6;

interface Shop {
  /** World height of one credit on the price posts. */
  credit: number;
  x: (i: number) => number;
  rackX: number;
  width: number;
  board: V3;
  frame: V3[];
  extent: Box;
}
function layoutShop(s: ExchangeState, view: ShopView): Shop {
  const width = s.goods.length * STALL;
  const x = (i: number): number => (i - (s.goods.length - 1) / 2) * STALL;
  const credit = 3 / Math.max(...s.goods.map((g) => g.listPrice));
  const rackX = (-view.cash.slots * RACK.pitch) / 2;
  const board: V3 = [-width / 2 - 1.6, 0, 3.4];
  const [x0, x1] = [Math.min(rackX, board[0] - 1.2), Math.max(width / 2, -rackX)];
  const frame: V3[] = [[x0, 0, RACK.z + 0.6], [x1, 0, RACK.z + 0.6], [x0, 4, -3], [x1, 4, -3], [-width / 2, 0, ROAD - 1 - DAY * Math.max(...s.goods.map((g) => g.leadDays))], [width / 2, 0, ROAD - 1 - DAY * Math.max(...s.goods.map((g) => g.leadDays))]];
  return { credit, x, rackX, width, board, frame, extent: { min: [x0 - 4, -2, -15], max: [x1 + 4, 7, RACK.z + 4] } };
}

const ground = (shop: Shop, x: number, z: number): number => {
  const out = Math.max(Math.abs(x) - shop.width / 2 - 3, -12 - z, z - RACK.z - 1.2, 0);
  return -0.14 + smooth(0, 7, out) * (fbm(x * 0.14 - 3, z * 0.14 + 7) - 0.4) * 3 + smooth(4, 40, -z - 12) * 9;
};

function buildShop(shop: Shop, s: ExchangeState, view: ShopView): THREE.BufferGeometry {
  const g = new Geo(13);
  g.box(shop.width + 1.6, 0.3, 12.4, 0, -0.3, 0.2, TONE.concreteDark, { top: TONE.concrete, vary: 0.05 });
  // The hall's bones: columns and the arches that still stand.
  for (let i = 0; i <= s.goods.length; i++) {
    const x = shop.x(i) - STALL / 2;
    for (const z of [-3.2]) g.box(0.42, 4, 0.42, x, 0, z, TONE.concreteLight, { vary: 0.1 });
    if (i % 2 === 0) g.box(0.36, 0.3, 2.4, x, 3.9, -2.2, TONE.concrete, { rot: [0.12, 0, 0] });
  }
  g.box(shop.width + 0.6, 0.34, 0.5, 0, 4, -3.2, TONE.concrete, { vary: 0.08, top: TONE.moss, topShare: 0.3 });
  s.goods.forEach((good, i) => {
    const x = shop.x(i);
    g.box(5, 0.5, 2.1, x + 0.5, 0, -0.9, TONE.timber, { vary: 0.08 }); // the shelf
    for (const dx of [-1.9, 2.9]) g.box(0.1, 2.5, 0.1, x + dx, 0, -1.9, TONE.timber);
    g.box(5.4, 0.08, 1.3, x + 0.5, 2.45, -1.9, i % 2 ? TONE.panel : TONE.rust, { rot: [0.3, 0, 0] });
    // Two trays in front: what was sold, and what buyers wanted and did not get.
    for (const [z, tone] of [[1.35, TONE.concreteLight], [3.55, TONE.pit]] as const) g.box(4.4, 0.06, 1.75, x + 0.5, 0, z, tone, { vary: 0.02 });
    // The price post: cost to make as a solid column, a notch at the list price.
    const px = x - 2.9;
    g.box(0.16, 3.5, 0.16, px, 0, 0.2, TONE.concreteDark);
    g.box(0.5, good.unitCost * shop.credit, 0.5, px - 0.42, 0, 0.2, TONE.rust, { vary: 0.03 });
    g.box(0.9, 0.05, 0.2, px + 0.1, good.listPrice * shop.credit, 0.2, TONE.mark, { vary: 0 });
    // The delivery road: a slab for every day an order needs.
    for (let d = 0; d <= good.leadDays; d++) g.box(4.4, 0.1, DAY - 0.14, x + 0.5, -0.08, ROAD - d * DAY, d === 0 ? TONE.concreteLight : TONE.concrete);
  });
  // The market board, and the cash rack with its posts.
  const [bx, , bz] = shop.board;
  for (const dx of [-0.7, 0.7]) g.box(0.12, 2.4, 0.12, bx + dx, -0.1, bz, TONE.timber);
  g.box(1.8, 1.2, 0.1, bx, 1.1, bz, TONE.concreteLight, { vary: 0 });
  const long = view.cash.slots * RACK.pitch;
  g.box(long + 0.3, 0.35, 0.8, 0, -0.25, RACK.z, TONE.concreteDark, { top: TONE.concrete });
  const post = (cells: number, tall: number): void => void g.box(0.06, tall, 0.7, shop.rackX + cells * RACK.pitch, 0.1, RACK.z, TONE.mark, { vary: 0 });
  post(view.cash.reserve, 0.55);
  post(view.cash.start, 0.55);
  if (view.cash.goal !== null) {
    post(view.cash.goal, 1.3);
    g.box(0.5, 0.3, 0.05, shop.rackX + view.cash.goal * RACK.pitch + 0.25, 1.1, RACK.z, TONE.mark, { vary: 0 });
  }
  return g.build();
}

function spotsOf(shop: Shop, cover: boolean): Spot[] {
  const rand = mulberry32(29);
  const out: Spot[] = [];
  for (let i = 0; i < 230; i++) {
    const [x, z, roll] = [(rand() - 0.5) * (shop.width + 44), rand() * 46 - 28, rand()];
    if (Math.abs(x) < shop.width / 2 + 9 && z < 5 && z > -21) continue;
    if (Math.abs(x) < shop.width / 2 + 4 && z > -13 && z < RACK.z + 2) continue;
    const kind = roll < 0.45 ? "rock" : roll < 0.6 ? "rubble" : roll < 0.78 ? "dead" : "scrub";
    out.push({ kind, x, z, y: ground(shop, x, z), size: kind === "dead" ? 1.2 + rand() * 1.4 : 0.18 + rand() * rand() * 0.8, turn: rand() * 6.28 });
  }
  const open = (x: number, z: number): number => Math.max(Math.abs(x) - shop.width / 2 - 8, -19 - z, z - RACK.z - 2, 0);
  out.push(...woods(41, [shop.extent.min[0] - 30, -50, shop.extent.max[0] + 30, RACK.z + 22], (x, z) => ground(shop, x, z), (x, z) => smooth(2, 8, open(x, z)) * (1 - smooth(RACK.z, RACK.z + 14, z) * 0.85), 1, cover));
  return out;
}

const pack = (v: ShopView): number[] => [v.cash.now, ...v.goods.flatMap((g) => [g.price, g.shelf, g.coming, g.away, g.sold, g.unmet])];

/** The market town around the hall. */
function townOf(shop: Shop): Put[] {
  const side = shop.width / 2 + 4.6;
  const rows: [string, number, number, number, number][] = [
    ["block_e", -side + 1, -16.5, 2.4, 0], ["block_c", -side + 7, -17.5, 2.4, 0], ["block_g", 0, -17, 2.4, 0], ["block_d", side - 6.4, -17.5, 2.4, 0], ["block_h", side - 1, -16.5, 2.4, 0],
    ["tavern", -side - 1.6, -5.6, 2.6, 60], ["market", -side - 1.4, -0.4, 2.4, 60], ["hall", side + 1.4, -6.4, 2.8, -50], ["smithy", side + 1.6, -1.4, 2.5, -60], ["home_b", side + 1.6, 3.6, 2.2, -70],
    ["barrel", -side + 1.4, 1.8, 2.8, 0], ["barrel", -side + 1.9, 2.3, 2.8, 30], ["wagon", side - 1.2, -11, 1.9, 90], ["streetlight", -side + 2.2, 6.2, 2.4, 90], ["streetlight", side - 2.4, 6.2, 2.4, 90], ["bench", side - 1.6, 3, 2.6, 90],
  ];
  return rows.map(([m, x, z, size, deg]) => ({ m, x, y: ground(shop, x, z) - 0.05, z, size, turn: (deg * Math.PI) / 180 }));
}
/** The crate or box a good is packed in. */
const packed = (name: string): string => (/bread|loaf|bun/i.test(name) ? "bread_crate" : /candle|jar|oil|soap/i.test(name) ? "jar" : /potato|veg|root/i.test(name) ? "potato_crate" : "carton");

function createShopRig(shop: Shop, goods: number, boxes: readonly UnitModel[] | null) {
  const crates = Array.from({ length: goods }, (_, i) => new Batch(boxes?.[i]?.shape ?? UNIT_BOX, boxes?.[i]?.material ?? MAT.tint, MOST * 3));
  const marks = new Batch(UNIT_BOX, MAT.mark, goods * (MOST * 4 + 2), false);
  const coins = new Batch(UNIT_BOX, MAT.glow, 80, false);
  const group = new THREE.Group();
  group.add(...crates.map((c) => c.mesh), marks.mesh, coins.mesh);
  /** A pile that fills by row and then by layer. The last crate is as full as its share. */
  const pile = (n: number, x: number, y: number, z: number, rows: number, put: (x: number, y: number, z: number, fill: number) => void): void => {
    for (let k = 0; k < Math.min(MOST, Math.ceil(n - 1e-6)); k++) {
      const layer = Math.floor(k / (COLS * rows));
      const row = Math.floor(k / COLS) % rows;
      put(x + ((k % COLS) - (COLS - 1) / 2) * PITCH, y + layer * PITCH, z + row * PITCH, Math.min(1, n - k));
    }
  };
  return {
    group,
    update(v: ArrayLike<number>): void {
      for (const b of [...crates, marks, coins]) b.begin();
      let k = 0;
      const next = (): number => v[k++]!;
      const cash = next();
      for (let c = 0; c < Math.ceil(cash - 1e-6); c++) coins.put(shop.rackX + (c + 0.5) * RACK.pitch, 0.1, RACK.z, RACK.size, RACK.size * Math.min(1, cash - c), RACK.size);
      for (let i = 0; i < goods; i++) {
        const x = shop.x(i);
        const [price, shelf, coming, away, sold, unmet] = [next(), next(), next(), next(), next(), next()];
        marks.put(x - 2.5, price * shop.credit - 0.09, 0.34, 0.7, 0.2, 0.08);
        coins.put(x - 2.95, 0.02, 0.34, 0.12, price * shop.credit, 0.06);
        const box = (color: THREE.Color) => (cx: number, cy: number, cz: number, fill: number) => crates[i]!.put(cx, cy, cz, CRATE, CRATE * fill, CRATE, boxes ? undefined : color);
        pile(shelf, x + 0.5, 0.5, -1.5, 3, box(TONE.straw));
        pile(coming, x + 0.5, 0.02, ROAD - 0.5 - away * DAY, 3, box(TONE.timber));
        pile(sold, x + 0.5, 0.06, 0.85, 3, box(TONE.leaf));
        // An empty frame for crates that buyers wanted and did not get.
        pile(unmet, x + 0.5, 0.06, 3.05, 3, (cx, cy, cz, fill) => {
          const w = CRATE * fill;
          for (const s of [-1, 1]) {
            marks.put(cx, cy, cz + (s * CRATE) / 2, w, 0.05, 0.05);
            marks.put(cx + (s * w) / 2, cy, cz, 0.05, 0.05, CRATE);
          }
        });
      }
      for (const b of [...crates, marks, coins]) b.end();
    },
    dispose: (): void => [...crates, marks, coins].forEach((b) => void b.mesh.dispose()),
  };
}

export function Shopfront({ scenario, state, selected, onSelect, reducedMotion, insets, quality, wheel, flows, changed = NONE, description }: Inner<ExchangeState>) {
  const { start, shape, shop } = useMemo(() => {
    const start = moduleFor(scenario).init(scenario) as ExchangeState;
    const shape = shopView(scenario, start);
    return { start, shape, shop: layoutShop(start, shape) };
  }, [scenario]);
  const framing = useMemo<Framing>(() => ({ points: shop.frame, ...ANGLES }), [shop]);
  const at = (id: string): V3 | null => {
    const i = start.goods.findIndex((g) => g.id === id);
    return i >= 0 ? [shop.x(i), 0.3, 0.2] : id === "budget" ? [0, 0.3, RACK.z] : id === "market" ? [shop.board[0], 0.3, shop.board[2]] : null;
  };
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={framing} extent={shop.extent} insets={insets} quality={quality} wheel={wheel} focus={selected ? at(selected) : null}>
      <World start={start} shape={shape} shop={shop} view={shopView(scenario, state)} scenario={scenario} state={state} at={at} changed={changed} selected={selected} onSelect={onSelect} />
      {flows && <Flows flows={flows} at={at} />}
    </Stage>
  );
}

type WorldProps = Pick<Inner<ExchangeState>, "scenario" | "state" | "selected" | "onSelect"> & { start: ExchangeState; shape: ShopView; shop: Shop; view: ShopView; at: (id: string) => V3 | null; changed: readonly string[] };

function World({ start, shape, shop, view, scenario, state, at, changed, selected, onSelect }: WorldProps) {
  const full = useStageQuality() === "full";
  const statics = useMemo(
    () => ({
      mass: buildShop(shop, start, shape),
      land: heightfield(shop.extent.min[0] - 44, -70, shop.extent.max[0] + 44, RACK.z + 30, 1.7, (x, z) => ground(shop, x, z), (x, z, _y, steep) => landTone(x, z, steep)),
      spots: spotsOf(shop, full),
      models: townOf(shop),
    }),
    [shop, start, shape, full],
  );
  const boxes = useUnitModels(start.goods.map((g) => packed(g.name)));
  const rig = useMemo(() => createShopRig(shop, start.goods.length, boxes), [shop, start, boxes]);
  useEffect(() => () => void (statics.mass.dispose(), statics.land.dispose()), [statics]);
  useEffect(() => () => rig.dispose(), [rig]);
  const ticks = useRef({ last: state.tick, moved: 1 });
  if (ticks.current.last !== state.tick) ticks.current = { last: state.tick, moved: Math.abs(state.tick - ticks.current.last) };
  useEased(pack(view), rig.update, Math.min(1500, 400 + 140 * ticks.current.moved), [rig]);
  const cursor = useCursor();
  const narrow = useThree((s) => s.size.width) < 560;
  return (
    <>
      <mesh geometry={statics.land} material={MAT.land} receiveShadow dispose={null} />
      <mesh geometry={statics.mass} material={MAT.matte} castShadow receiveShadow dispose={null} />
      <primitive object={rig.group} />
      <Scatter spots={statics.spots} />
      <Models list={statics.models} />
      {entitiesOf(scenario, state).map((e) => {
        const p = at(e.id);
        if (!p) return null;
        const [w, h, d] = e.kind === "good" ? [STALL - 0.8, 3, 9.4] : e.kind === "budget" ? [shape.cash.slots * RACK.pitch, 1, 1.2] : [2.4, 2.6, 1.2];
        const pick = (ev: ThreeEvent<MouseEvent>): void => {
          ev.stopPropagation();
          if (ev.delta < 6) onSelect(e.id);
        };
        const differs = changed.includes(e.id);
        const zc = e.kind === "good" ? 0 : p[2];
        return (
          <group key={e.id}>
            <mesh position={[p[0], h / 2, zc]} visible={false} onClick={pick} {...cursor}>
              <boxGeometry args={[w, h, d]} />
            </mesh>
            {selected === e.id && <Brackets x0={p[0] - w / 2} x1={p[0] + w / 2} z0={zc - d / 2} z1={zc + d / 2} y={0.06} />}
            <Plate at={[p[0], e.kind === "good" ? 3.3 : e.kind === "budget" ? (narrow ? -0.6 : 1.2) : 2.9, e.kind === "good" ? -1.9 : p[2]]} text={e.label} status={e.status} marks={differs ? ["differs"] : []} selected={selected === e.id} onClick={() => onSelect(e.id)} />
          </group>
        );
      })}
    </>
  );
}
