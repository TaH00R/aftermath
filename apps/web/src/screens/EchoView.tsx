// Two timelines in one picture: switch between them, move through the season, and see which objects differ at
// that step. The scene is the crisis's own; without 3D, or without a scene, the drawing takes its place.
import type { Scenario } from "@aftermath/contracts";
import type { Branch } from "@aftermath/simulation";
import { lazy, useMemo, useState } from "react";
import { objectDiffs, seasonAt } from "../game/session.js";
import { useGame } from "../game/store.js";
import { useQuality } from "../three/quality.js";
import { webglAvailable } from "../three/support.js";
import { Button, DataTable, RangeField, Section, Toolbar } from "../ui/kit/index.js";
import { BOARDS } from "./boards/index.js";
import { inTerms } from "./words.js";
import { SceneSlot } from "./SceneSlot.js";

const CrisisScene = lazy(() => import("../three/CrisisScene.js"));

interface Line {
  id: string;
  name: string;
  branch: Branch;
}

export function EchoView({ scenario, left, right }: { scenario: Scenario; left: Line; right: Line }) {
  const prefs = useGame((g) => g.session.prefs);
  const quality = useQuality((q) => q.quality);
  const board = BOARDS[scenario.kind];
  const Drawing = board?.Scene;
  const [side, setSide] = useState<"left" | "right">("left");
  const [selected, setSelected] = useState<string | null>(null);
  const max = useMemo(() => seasonAt(scenario, left.branch, 0).maxTicks, [scenario, left.branch]);
  const [step, setStep] = useState(max);
  const [a, b] = useMemo(() => [seasonAt(scenario, left.branch, step), seasonAt(scenario, right.branch, step)], [scenario, left.branch, right.branch, step]);
  const diffs = useMemo(() => objectDiffs(scenario, a, b), [scenario, a, b]);
  const shown = side === "left" ? left : right;
  const state = side === "left" ? a : b;
  const in3d = board?.Detail !== undefined && prefs.renderer === "3d" && webglAvailable();
  const rows = selected ? diffs.filter((d) => d.objectId === selected) : diffs;
  const name = selected ? moduleLabel(diffs, selected) : null;
  const drawing = Drawing ? <Drawing scenario={scenario} state={state} /> : null;

  return (
    <Section title="Look at both" className="echo-view">
      <Toolbar label="Timeline shown">
        {([["left", left], ["right", right]] as const).map(([key, line]) => (
          <Button key={key} aria-pressed={side === key} onClick={() => setSide(key)}>
            Show {line.name.replace(/^Your/, "your")}
          </Button>
        ))}
      </Toolbar>
      <RangeField label={inTerms(scenario, "Step of the season")} min={0} max={max} value={step} onChange={setStep} hint="At step 0 you see the plan, before anything has run." />
      <p className="echo-view__now" role="status" data-walk="echo-view">
        {shown.name}, {step === 0 ? "the plan" : `step ${step} of ${max}`}
      </p>
      {in3d ? (
        <div className="echo-view__scene">
          <SceneSlot fallback={drawing}>
            <CrisisScene
              scenario={scenario}
              state={state}
              selected={selected}
              onSelect={(id) => setSelected((was) => (was === id ? null : id))}
              reducedMotion={prefs.reducedMotion}
              quality={quality}
              changed={[...new Set(diffs.map((d) => d.objectId))]}
            />
          </SceneSlot>
        </div>
      ) : (
        drawing && <div className="echo-view__drawing">{drawing}</div>
      )}
      {in3d && <p className="echo__hint">≠ after a name: the object is different in the two timelines at this step.</p>}
      {selected && (
        <Button onClick={() => setSelected(null)}>Show the differences of every object</Button>
      )}
      {rows.length === 0 ? (
        <p className="echo-diff__none">{name ?? "Every object"} is the same in both at this step.</p>
      ) : (
        <DataTable
          caption={`What differs ${step === 0 ? "in the two plans" : `at step ${step}`}`}
          rowHeader="Object"
          columns={[
            { key: "a", header: left.name, numeric: true },
            { key: "b", header: right.name, numeric: true },
          ]}
          rows={rows.map((d) => ({ key: `${d.objectId}/${d.label}`, header: `${d.object}, ${d.label}`, cells: { a: d.a, b: d.b } }))}
        />
      )}
    </Section>
  );
}

const moduleLabel = (diffs: { objectId: string; object: string }[], id: string): string => diffs.find((d) => d.objectId === id)?.object ?? "This object";
