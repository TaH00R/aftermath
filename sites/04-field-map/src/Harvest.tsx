import { lazy, Suspense, useContext, useId, useRef, useState, type FormEvent } from "react";
import { harvestLimits, runHarvestDemo, type HarvestDemoResult } from "@aftermath/showcase";
import { Button } from "@/components/fabricui/button";
import { GooSlider } from "@/components/fabricui/goo-slider";
import { reduce } from "@/lib/fabricui/reduce";
import { HARVEST } from "./copy";
import { AsText, fmt, Meter, pct } from "./ui";

// three.js arrives only when a result is first drawn: the text and the controls never wait for it
const TerraceDrawing = lazy(() => import("./TerraceDrawing"));

type Triple = [number, number, number];
const ZERO: Triple = [0, 0, 0];
const HELD_BACK: Record<HarvestDemoResult["fields"][number]["limiting"], string> = { water: "water", nutrients: "nutrients", none: "nothing" };

/** One sentence per field for the drawing: the words that stand in for it. Every number is the engine's. */
export function describeDrawing(r: HarvestDemoResult): string[] {
  return r.fields.map(f =>
    `${f.name} was given ${fmt(f.waterAllocated)} litres and needs ${fmt(f.waterDemand)}.` +
    (f.runoff > 0 ? ` ${fmt(f.runoff)} litres spilled over its edge.` : "") +
    ` Its ${f.crop} stands at ${pct(f.growth)} of its potential.`);
}

/** The plan and its last result. It lives in the page, so the sheet and the text view show the same run. */
export function useHarvest(announce: (message: string) => void) {
  const [water, setWater] = useState<Triple>(ZERO);
  const [compost, setCompost] = useState<Triple>(ZERO);
  const [guess, setGuess] = useState("");
  const [result, setResult] = useState<HarvestDemoResult | null>(null);

  const run = (w: Triple = water, c: Triple = compost, g: string = guess) => {
    const r = runHarvestDemo({ water: w, compost: c, prediction: g.trim() === "" ? null : Number(g) });
    setResult(r);
    announce(r.ok
      ? `Season run. The whole harvest is ${fmt(r.totalYield)} kg. The settlement needs ${fmt(r.target)} kg.`
      : `${HARVEST.rejected} ${r.error ?? ""}`);
  };
  // a result belongs to the plan that made it: change the plan and the result goes
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setResult(null); };
  return {
    water, compost, guess, result, run,
    setWater: edit(setWater), setCompost: edit(setCompost), setGuess: edit(setGuess),
    apply: (w: Triple, c: Triple) => { setWater(w); setCompost(c); run(w, c); },
    reset: () => { setWater(ZERO); setCompost(ZERO); setGuess(""); setResult(null); },
  };
}

const at = (t: Triple, i: number, v: number): Triple => { const n: Triple = [...t]; n[i] = v; return n; };
const whole = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? 0 : Number(s));

export function Harvest({ h }: { h: ReturnType<typeof useHarvest> }) {
  const id = useId();
  const asText = useContext(AsText);
  const resultRef = useRef<HTMLDivElement>(null);
  const L = harvestLimits;
  const waterLeft = L.reservoir - h.water.reduce((a, b) => a + b, 0);
  const compostLeft = L.compost - h.compost.reduce((a, b) => a + b, 0);
  const r = h.result;

  const show = () => requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "start", behavior: reduce.matches ? "auto" : "smooth" }));
  const submit = (e: FormEvent) => { e.preventDefault(); h.run(); show(); };

  return (
    <section className="inst flex flex-col gap-6" aria-labelledby={`${id}-h`}>
      <div className="flex flex-col gap-3">
        <h3 id={`${id}-h`}>{HARVEST.heading}</h3>
        <div className="prose">{HARVEST.briefing.map(p => <p key={p}>{p}</p>)}</div>
      </div>

      <div role="group" aria-labelledby={`${id}-plans`} className="flex flex-col gap-2">
        <h4 id={`${id}-plans`}>{HARVEST.plansHeading}</h4>
        <p className="text-[0.9375rem] text-mid">{HARVEST.plansHint}</p>
        <div className="flex flex-wrap gap-2">
          {HARVEST.plans.map(p => (
            <Button key={p.id} variant="soft" data-plan={p.id} onClick={() => { h.apply(p.water, p.compost); show(); }}>{p.name}</Button>
          ))}
        </div>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div className="flex flex-col gap-1">
          <h4>{HARVEST.planHeading}</h4>
          <p className="text-[0.9375rem] text-mid">{HARVEST.prompt}</p>
        </div>
        <ol className="ruled">
          {L.fields.map((f, i) => (
            <li key={f.id} className="flex flex-col gap-2">
              <p>
                <strong className="font-head text-[1.0625rem] font-medium">{f.name}</strong>{" "}
                <span className="text-[0.9375rem] text-mid">
                  {f.crop}. Needs <span className="num">{fmt(f.waterDemand)}</span> litres. Nutrients <span className="num">{f.nutrientBase}</span> of <span className="num">{f.nutrientNeed}</span> units.
                </span>
              </p>
              {/* the slider first: room above its track for the drop that carries the number */}
              <div className="px-3 pt-4">
                <GooSlider
                  className="water-slider"
                  min={0}
                  max={L.reservoir}
                  value={h.water[i] ?? 0}
                  onValueChange={v => h.setWater(at(h.water, i, v))}
                  label={`${HARVEST.water}, ${f.name}`}
                  valueText={v => `${fmt(v)} litres`}
                />
              </div>
              {/* then the same litres as a number to type, and the compost */}
              <div className="flex flex-wrap items-center gap-x-7 gap-y-2 text-[0.9375rem]">
                <span className="flex items-center gap-2.5">
                  <label htmlFor={`${id}-w${i}`} className="text-mid">{HARVEST.water}<span className="sr-only">, {f.name}</span></label>
                  <input
                    id={`${id}-w${i}`}
                    className="field"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={L.reservoir}
                    step={1}
                    value={h.water[i] ?? 0}
                    onChange={e => h.setWater(at(h.water, i, whole(e.target.value)))}
                  />
                </span>
                <span className="flex items-center gap-2.5">
                  <label htmlFor={`${id}-c${i}`} className="text-mid">{HARVEST.compost}<span className="sr-only">, {f.name}</span></label>
                  <input
                    id={`${id}-c${i}`}
                    className="field"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={L.compost}
                    step={1}
                    value={h.compost[i] ?? 0}
                    onChange={e => h.setCompost(at(h.compost, i, whole(e.target.value)))}
                  />
                </span>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-[0.9375rem]">
          Left in the reservoir: <span className="num">{fmt(waterLeft)}</span> of <span className="num">{fmt(L.reservoir)}</span> litres.{" "}
          Compost left: <span className="num">{compostLeft}</span> of <span className="num">{L.compost}</span> units.
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4">
          <label htmlFor={`${id}-g`} className="text-[0.9375rem]">{HARVEST.guess}</label>
          <input id={`${id}-g`} className="field" type="number" inputMode="numeric" min={0} step={1} value={h.guess} onChange={e => h.setGuess(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" size="lg" data-run="">{HARVEST.run}</Button>
          <Button variant="ghost" size="lg" onClick={h.reset}>{HARVEST.reset}</Button>
        </div>
      </form>

      <aside className="note" aria-labelledby={`${id}-note`}>
        <h4 id={`${id}-note`} className="text-[0.9375rem] text-text">{HARVEST.modelNoteHeading}</h4>
        <p className="mt-1">{HARVEST.modelNote}</p>
      </aside>

      <div ref={resultRef} className="flex scroll-mt-4 flex-col gap-5" data-result={r ? (r.ok ? "ok" : "rejected") : "none"}>
        <h4>{HARVEST.resultHeading}</h4>
        {!r && <p className="text-mid">{HARVEST.notRun}</p>}
        {r && !r.ok && (
          <p>
            <span aria-hidden="true">✕ </span>{HARVEST.rejected} <span className="text-text">{r.error}</span>
          </p>
        )}
        {r?.ok && (
          <>
            <div className="flex flex-col gap-2">
              <p className="text-[1.0625rem]">
                Whole harvest <strong className="num text-[1.375rem] font-medium">{fmt(r.totalYield)} kg</strong>. The settlement needs <span className="num">{fmt(r.target)} kg</span>.
              </p>
              <Meter share={r.totalYield / r.target} size="lg" ink="var(--color-recovery)" />
              <ul className="flex flex-col gap-1 text-[0.9375rem]">
                {r.objectives.map(o => (
                  <li key={o.description}><span aria-hidden="true">{o.met ? "✓" : "✕"}</span> <strong className="font-medium">{o.met ? "Met" : "Not met"}.</strong> {o.description}</li>
                ))}
              </ul>
            </div>

            {asText ? (
              <div className="prose">{describeDrawing(r).map(s => <p key={s}>{s}</p>)}</div>
            ) : (
              <figure className="drawing">
                <div className="drawing__stage">
                  <Suspense fallback={<p className="p-4 text-[0.875rem] text-mid">{HARVEST.drawingWait}</p>}>
                    <TerraceDrawing result={r} label={describeDrawing(r).join(" ")} />
                  </Suspense>
                </div>
                <figcaption>{HARVEST.drawingCaption}</figcaption>
              </figure>
            )}

            <ol className="ruled">
              {r.fields.map(f => (
                <li key={f.id} className="flex flex-col gap-2">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span><strong className="font-head text-[1.0625rem] font-medium">{f.name}</strong> <span className="text-[0.9375rem] text-mid">{f.crop}</span></span>
                    <span className="text-[0.9375rem]">{f.status}</span>
                  </p>
                  <dl className="dl">
                    <dt>Water</dt>
                    <dd><span className="num">{fmt(f.waterAllocated)}</span> of <span className="num">{fmt(f.waterDemand)}</span> litres needed{f.runoff > 0 && <>. <span className="num">{fmt(f.runoff)}</span> litres ran off</>}</dd>
                    <dt>Nutrients</dt>
                    <dd><span className="num">{f.nutrients}</span> of <span className="num">{f.nutrientNeed}</span> units</dd>
                    <dt>Harvest</dt>
                    <dd>
                      <span className="num">{fmt(f.harvest)}</span> of <span className="num">{fmt(f.potential)}</span> kg, <span className="num">{pct(f.growth)}</span> of its potential
                      <div className="mt-1.5 max-w-[16rem]"><Meter share={f.growth} ink="var(--color-recovery)" /></div>
                    </dd>
                    <dt>Held back by</dt>
                    <dd>{HELD_BACK[f.limiting]}</dd>
                  </dl>
                </li>
              ))}
            </ol>

            <p className="text-[0.9375rem]">
              Runoff: <span className="num">{fmt(r.runoff)}</span> litres. Left in the reservoir: <span className="num">{fmt(r.reservoirLeft)}</span> of <span className="num">{fmt(r.reservoirStart)}</span> litres.
              {r.prediction && <> You guessed <span className="num">{fmt(r.prediction.value)} kg</span>. {r.prediction.correct ? "The game counts that as close." : "The game does not count that as close."}</>}
            </p>

            <div className="flex flex-col gap-2">
              <h4>{HARVEST.engineSays}</h4>
              <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[0.9375rem] text-mid">{r.explanation.map(s => <li key={s}>{s}</li>)}</ul>
            </div>

            <div className="flex flex-col gap-1.5">
              <h4>{HARVEST.fingerprintHeading}</h4>
              <p className="text-[0.9375rem] text-mid">{HARVEST.fingerprint}</p>
              <p><code className="num break-all text-[0.9375rem]" data-fingerprint="">{r.hash}</code></p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
