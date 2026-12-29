// Review page for the 3D scenes, shown at `?scene`. Not part of the game. Every state the scenes support can be
// set here and is kept in the address, so a screenshot of any state needs no clicks:
//   ?scene=crisis&plan=equal&tick=10&sel=B     ?scene=world&fields=restored&foundry=damaged     add &motion=reduced, &bare=1
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/space-grotesk/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./demo.css";
import type { DistrictId, Scenario } from "@aftermath/contracts";
import { moduleFor, replay, type BlackoutState, type ExchangeState, type HarvestState } from "@aftermath/simulation";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { content, scenarioById } from "../../content.js";
import { describeScene as describeCrisis, entitiesOf } from "../crisisModel.js";
import { drawGlyph, type Glyph } from "../labels.js";
import { webglAvailable } from "../support.js";
import { describeScene as describeWorld, type District, type Shown } from "../worldModel.js";

const CrisisScene = lazy(() => import("../CrisisScene.js"));
const WorldScene = lazy(() => import("../WorldScene.js"));
const ModelSheet = lazy(() => import("./ModelSheet.js"));

type SceneId = "world" | "crisis";
type PlanId = "none" | "equal" | "need" | "over";
const PLANS: Record<PlanId, string> = { none: "Nothing assigned", equal: "Equal shares", need: "By need", over: "Over-watered" };
const DISTRICTS: { id: DistrictId; label: string }[] = [
  { id: "fields", label: "Fields" },
  { id: "foundry", label: "Foundry" },
  { id: "exchange", label: "Exchange" },
  { id: "nexus", label: "Nexus" },
];
const SHOWN: Shown[] = ["dormant", "damaged", "stabilizing", "restored"];

/** Foundry: every line closed. "need" bridges the failed line and serves by priority what the stores can keep up; the others use full power and serve all, and "over" also leaves the link away. */
function nightActions(s: BlackoutState, plan: PlanId): unknown[] {
  const hours = s.maxTicks * s.hoursPerTick;
  const rate = (g: BlackoutState["generators"][number]): number => (plan === "need" && g.storeKwh !== null ? Math.min(g.capacityKw, Math.floor(g.storeKwh / hours)) : g.capacityKw);
  let left = plan === "need" ? s.generators.reduce((a, g) => a + rate(g), 0) : Infinity;
  const failed = s.lines.find((l) => l.failed);
  return [
    ...s.generators.map((g) => ({ type: "dispatch", generatorId: g.id, kw: rate(g) })),
    ...s.lines.filter((l) => !l.closed).map((l) => ({ type: "closeLine", lineId: l.id })),
    ...(failed && plan !== "over" ? [{ type: "bridge", lineId: failed.id }] : []),
    ...[...s.loads].sort((a, b) => a.priority - b.priority).map((l) => {
      const on = l.demandKw <= left;
      if (on) left -= l.demandKw;
      return { type: on ? "serve" : "shed", loadId: l.id };
    }),
  ];
}

/** Engine actions for a named plan, worked out from the scenario's own numbers. */
function planActions(scenario: Scenario, plan: PlanId): unknown[] {
  if (scenario.kind === "blackout" && plan !== "none") return nightActions(moduleFor(scenario).init(scenario) as BlackoutState, plan);
  if (scenario.kind === "exchange" && plan !== "none") {
    // The affordable plan in thirds of the budget, with a rise back to list price ("need") or the same percent as the cut.
    const m = moduleFor(scenario).init(scenario) as ExchangeState;
    const share = (m.budget.initial - (plan === "over" ? 0 : m.budget.reserve)) / m.goods.length;
    return [...m.goods.map((g) => ({ type: "produce", goodId: g.id, units: Math.floor(share / g.unitCost) })), { type: "reprice", percent: plan === "need" ? Math.round((100 * m.market.cutPct) / (100 - m.market.cutPct)) : m.market.cutPct }];
  }
  const s = moduleFor(scenario).init(scenario) as HarvestState;
  if (plan === "none" || s.kind !== "harvest") return [];
  const volume = s.reservoir.volume;
  const n = s.fields.length;
  const demand = s.fields.reduce((a, f) => a + f.waterDemand, 0);
  const share = Math.min(1, volume / demand);
  const water = s.fields.map((f, i) =>
    plan === "equal" ? Math.floor(volume / n) + (i === n - 1 ? volume % n : 0) : plan === "need" ? Math.floor(f.waterDemand * share) : Math.floor((volume * (i === n - 1 ? 2 : 4)) / (4 * (n - 1) + 2)),
  );
  let compost = s.compost.available;
  return s.fields.flatMap((f, i) => {
    const units = plan === "over" ? 0 : Math.min(compost, Math.max(0, f.nutrientNeed - f.nutrientBase));
    compost -= units;
    return [{ type: "allocate", fieldId: f.id, liters: water[i] }, ...(units ? [{ type: "compost", fieldId: f.id, units }] : [])];
  });
}

interface View {
  scene: SceneId;
  scenario: string;
  plan: PlanId;
  tick: number;
  paused: boolean;
  sel: string;
  reduced: boolean;
  bare: boolean;
  districts: Record<DistrictId, Shown>;
}

function readAddress(): View {
  const q = new URLSearchParams(location.search);
  const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => (options.includes(q.get(key) as T) ? (q.get(key) as T) : fallback);
  const all = q.get("all");
  return {
    scene: pick("scene", ["world", "crisis"], "world"),
    scenario: content.scenarios.some((s) => s.id === q.get("scenario")) ? q.get("scenario")! : (content.scenarios[0]?.id ?? ""),
    plan: pick("plan", ["none", "equal", "need", "over"], "none"),
    tick: Math.max(0, Number.parseInt(q.get("tick") ?? "0", 10) || 0),
    paused: q.get("paused") === "1",
    sel: q.get("sel") ?? "",
    reduced: q.get("motion") === "reduced" || (!q.has("motion") && matchMedia("(prefers-reduced-motion: reduce)").matches),
    bare: q.get("bare") === "1",
    // The game today: Fields is open, the other three are dormant.
    districts: Object.fromEntries(DISTRICTS.map((d) => [d.id, pick(d.id, SHOWN, SHOWN.includes(all as Shown) ? (all as Shown) : d.id === "fields" ? "damaged" : "dormant")])) as Record<DistrictId, Shown>,
  };
}

function writeAddress(v: View): void {
  const q = new URLSearchParams({ scene: v.scene });
  if (v.scene === "world") for (const d of DISTRICTS) q.set(d.id, v.districts[d.id]);
  else {
    q.set("scenario", v.scenario);
    q.set("plan", v.plan);
    q.set("tick", String(v.tick));
    if (v.paused) q.set("paused", "1");
  }
  if (v.sel) q.set("sel", v.sel);
  q.set("motion", v.reduced ? "reduced" : "full");
  if (v.bare) q.set("bare", "1");
  history.replaceState(null, "", `?${q}`);
}

const LEGEND: [Glyph, string][] = [
  ["ok", "Working, thriving or restored"],
  ["warning", "Stressed or stabilizing"],
  ["critical", "Failing or damaged"],
  ["inactive", "Waiting or dormant"],
  ["water", "Held back by water"],
  ["nutrients", "Held back by nutrients"],
  ["runoff", "Water ran off"],
];

function Symbol({ glyph }: { glyph: Glyph }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 36, 36);
    drawGlyph(c, glyph, 4, 4, 28);
  }, [glyph]);
  return <canvas ref={ref} width={36} height={36} aria-hidden="true" />;
}

export default function SceneDemo() {
  if (new URLSearchParams(location.search).get("scene") === "models") return <main className="demo demo-bare"><Suspense fallback={null}><ModelSheet /></Suspense></main>;
  return <Scenes />;
}

function Scenes() {
  const [view, setView] = useState(readAddress);
  const set = (patch: Partial<View>): void => setView((v) => ({ ...v, ...patch }));
  useEffect(() => writeAddress(view), [view]);
  useEffect(() => {
    document.title = "Scenes: Aftermath";
  }, []);

  const scenario = scenarioById(view.scenario);
  const play = useMemo(() => {
    const init = moduleFor(scenario).init(scenario);
    const tick = Math.min(view.tick, init.maxTicks);
    const actions = [...planActions(scenario, view.plan), ...Array.from({ length: tick }, () => ({ type: "step" })), ...(view.paused && tick > 0 && tick < init.maxTicks ? [{ type: "pause" }] : [])];
    return replay(moduleFor(scenario), scenario, actions).state;
  }, [scenario, view.plan, view.tick, view.paused]);
  const entities = entitiesOf(scenario, play);

  const districts: District[] = DISTRICTS.map((d) => ({ ...d, available: view.districts[d.id] !== "dormant", recovery: view.districts[d.id] === "dormant" ? "damaged" : (view.districts[d.id] as District["recovery"]) }));
  const selectedDistrict = DISTRICTS.find((d) => d.id === view.sel)?.id ?? null;
  const words = view.scene === "world" ? describeWorld(districts, selectedDistrict) : describeCrisis(scenario, play, view.sel || null);
  const [entered, setEntered] = useState("");

  const stage = !webglAvailable() ? (
    <p className="demo-empty">This browser cannot draw 3D graphics (WebGL2 is not available), so the scene is given in words beside this panel.</p>
  ) : view.scene === "world" ? (
    <WorldScene districts={districts} selected={selectedDistrict} onSelect={(id) => set({ sel: id })} onEnter={(id) => setEntered(`Enter ${id}: the game would open its crisis here.`)} reducedMotion={view.reduced} />
  ) : (
    <CrisisScene scenario={scenario} state={play} selected={view.sel || null} onSelect={(id) => set({ sel: id })} reducedMotion={view.reduced} />
  );
  if (view.bare) return <main className="demo demo-bare"><Suspense fallback={null}>{stage}</Suspense></main>;

  return (
    <main className="demo">
      <section className="demo-panel" aria-label="Scene settings">
        <h1>Scenes</h1>
        <p className="demo-lede">A review page for the two 3D scenes. It is not part of the game. Every setting is kept in the address.</p>

        <fieldset>
          <legend>Scene</legend>
          <div className="demo-seg">
            {([["world", "City"], ["crisis", "Crisis"]] as const).map(([id, label]) => (
              <label key={id}>
                <input type="radio" name="scene" checked={view.scene === id} onChange={() => set({ scene: id, sel: "" })} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {view.scene === "world" ? (
          <fieldset>
            <legend>Districts</legend>
            {DISTRICTS.map((d) => (
              <label key={d.id} className="demo-row">
                <span>{d.label}</span>
                <select value={view.districts[d.id]} onChange={(e) => set({ districts: { ...view.districts, [d.id]: e.target.value as Shown } })}>
                  {SHOWN.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className="demo-row">
              <span>Selected</span>
              <select value={view.sel} onChange={(e) => set({ sel: e.target.value })}>
                <option value="">Nothing</option>
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </label>
            <p className="demo-note" role="status">{entered}</p>
          </fieldset>
        ) : (
          <fieldset>
            <legend>Season</legend>
            <label className="demo-row">
              <span>Scenario</span>
              <select value={view.scenario} onChange={(e) => set({ scenario: e.target.value, sel: "" })}>
                {content.scenarios.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
            </label>
            <label className="demo-row">
              <span>Plan</span>
              <select value={view.plan} onChange={(e) => set({ plan: e.target.value as PlanId })}>
                {(Object.keys(PLANS) as PlanId[]).map((p) => (
                  <option key={p} value={p}>{PLANS[p]}</option>
                ))}
              </select>
            </label>
            <label className="demo-row">
              <span>Tick {Math.min(view.tick, play.maxTicks)} of {play.maxTicks}</span>
              <input type="range" min={0} max={play.maxTicks} value={Math.min(view.tick, play.maxTicks)} onChange={(e) => set({ tick: Number(e.target.value) })} />
            </label>
            <div className="demo-buttons">
              <button type="button" onClick={() => set({ tick: 0, paused: false })}>Back to the plan</button>
              <button type="button" onClick={() => set({ tick: Math.min(view.tick + 1, play.maxTicks) })}>Step</button>
              <button type="button" onClick={() => set({ tick: play.maxTicks, paused: false })}>Run the season</button>
            </div>
            <label className="demo-check">
              <input type="checkbox" checked={view.paused} onChange={(e) => set({ paused: e.target.checked })} />
              <span>Paused (while the season runs)</span>
            </label>
            <label className="demo-row">
              <span>Selected</span>
              <select value={view.sel} onChange={(e) => set({ sel: e.target.value })}>
                <option value="">Nothing</option>
                {entities.map((e) => (
                  <option key={e.id} value={e.id}>{e.label}</option>
                ))}
              </select>
            </label>
          </fieldset>
        )}

        <label className="demo-check">
          <input type="checkbox" checked={view.reduced} onChange={(e) => set({ reduced: e.target.checked })} />
          <span>Reduced motion</span>
        </label>

        <h2>In words</h2>
        <p className="demo-words">{words}</p>
        {view.scene !== "world" && (
          <ul className="demo-facts">
            {entities.map((e) => (
              <li key={e.id}>
                <b>{e.label}</b> <span>{e.statusText}</span>
                <small>{e.facts.map((f) => `${f.label} ${f.value}`).join(", ")}</small>
              </li>
            ))}
          </ul>
        )}

        <h2>Symbols on the name plates</h2>
        <ul className="demo-legend">
          {LEGEND.map(([glyph, meaning]) => (
            <li key={glyph}>
              <Symbol glyph={glyph} />
              {meaning}
            </li>
          ))}
        </ul>
      </section>
      <section className="demo-stage" aria-label="Scene">
        <Suspense fallback={<p className="demo-empty">Loading the scene.</p>}>{stage}</Suspense>
      </section>
    </main>
  );
}
