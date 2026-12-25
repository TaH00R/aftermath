// Echo: go back to a decision, branch from it, and compare the two outcomes side by side.
// A branch is a what-if. It can show you what would have happened; it is never evidence about you.
import { diffStates, evaluateObjectives, moduleFor } from "@aftermath/simulation";
import { useState } from "react";
import { scenarioById } from "../content.js";
import { activeAttempt, branchState, echoCheckpoints, mainBranch } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Done, Scroll } from "./ui.js";
import { actionWords, metricWords } from "./words.js";

export function Echo() {
  const session = useGame((g) => g.session);
  const forkAt = useGame((g) => g.forkAt);
  const selectBranch = useGame((g) => g.selectBranch);
  const closeEcho = useGame((g) => g.closeEcho);
  const goTo = useGame((g) => g.goTo);
  const [aId, setA] = useState<string | null>(null);
  const [bId, setB] = useState<string | null>(null);
  const attempt = activeAttempt(session);
  if (!attempt) {
    return (
      <>
        <h1 tabIndex={-1}>Nothing to go back to yet</h1>
        <p>Echo opens after a season has run.</p>
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Go to the city
        </button>
      </>
    );
  }
  const scenario = scenarioById(attempt.scenarioId);
  const mod = moduleFor(scenario);
  const main = mainBranch(attempt);
  const points = echoCheckpoints(attempt);
  const lastPlan = [...points].reverse().find((p) => p.status === "planning");
  const name = (id: string, label: string): string => (id === main.id ? "Your season" : label);
  const lines = attempt.branches.map((b) => {
    const state = branchState(scenario, b);
    return { id: b.id, label: name(b.id, b.label), state, objectives: evaluateObjectives(mod, scenario, state) };
  });
  const finished = lines.filter((l) => l.state.status === "complete");
  const left = finished.find((l) => l.id === aId) ?? finished[0];
  const right = finished.find((l) => l.id === bId && l.id !== left?.id) ?? [...finished].reverse().find((l) => l.id !== left?.id);
  const changes = left && right ? diffStates(mod, scenario, left.state, right.state) : [];
  const primary = scenario.predictionTargets[0];
  const headline = (l: (typeof lines)[number]): string => {
    const met = l.objectives.filter((o) => o.met).length;
    const value = primary ? `${primary.label} ${mod.metrics(l.state)[primary.metric] ?? 0} ${primary.unit}. ` : "";
    return `${value}${met} of ${l.objectives.length} goals met.`;
  };

  return (
    <>
      <h1 tabIndex={-1}>Echo</h1>
      <p className="lede">Go back to a decision, change it, and see what would have happened. What you try here is never counted as evidence about you.</p>

      <section aria-labelledby="steps-h">
        <h2 id="steps-h">Your season, step by step</h2>
        <ol className="plain">
          {points.map((p) => {
            const words = p.index === 0 ? "The start, before any decision" : actionWords(main.actions[p.index - 1], scenario);
            return (
              <li key={p.index}>
                {words}
                {p === lastPlan && p.index > 0 ? " (your finished plan)" : ""}.{" "}
                {p.status === "planning" && (
                  <button type="button" className={p === lastPlan ? undefined : "quiet"} aria-label={`Branch from here: ${words}`} onClick={() => forkAt(p.index, `What-if ${attempt.branches.length}, from: ${words}`)}>
                    Branch from here
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="lines-h">
        <h2 id="lines-h">Timelines</h2>
        <ul className="plain">
          {lines.map((l) => (
            <li key={l.id}>
              <strong>{l.label}.</strong> {l.state.status === "complete" ? headline(l) : "Not run to the end yet."}{" "}
              {l.id !== main.id && l.state.status !== "complete" && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => {
                    selectBranch(l.id);
                    goTo("crisis");
                  }}
                >
                  Continue this what-if
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="compare-h">
        <h2 id="compare-h">Compare two timelines</h2>
        {!left || !right ? (
          <p>Run a what-if to the end and it appears here beside your season.</p>
        ) : (
          <>
            <div className="actions">
              <label className="inline">
                First
                <select value={left.id} onChange={(e) => setA(e.target.value)}>
                  {finished.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline">
                Second
                <select value={right.id} onChange={(e) => setB(e.target.value)}>
                  {finished
                    .filter((l) => l.id !== left.id)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <Scroll label="Goals in each timeline">
            <table>
              <caption data-walk="compare">Goals in each timeline</caption>
              <thead>
                <tr>
                  <th scope="col">Goal</th>
                  <th scope="col">{left.label}</th>
                  <th scope="col">{right.label}</th>
                </tr>
              </thead>
              <tbody>
                {left.objectives.map((o, i) => (
                  <tr key={o.id}>
                    <th scope="row">{o.description}</th>
                    <td>
                      <Done done={o.met} yes="Met" no="Not met" /> {o.actual}
                    </td>
                    <td>
                      <Done done={right.objectives[i]?.met ?? false} yes="Met" no="Not met" /> {right.objectives[i]?.actual}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </Scroll>
            <h3>What changed</h3>
            <ul>
              {changes
                .filter((d) => d.delta !== null)
                .map((d) => {
                  const label = metricWords(d.label, scenario);
                  return label && d.delta !== null ? (
                    <li key={d.label}>
                      {label}: {d.a} in the first, {d.b} in the second ({d.delta > 0 ? "+" : "−"}
                      {Math.abs(d.delta)}).
                    </li>
                  ) : null;
                })}
            </ul>
            <details>
              <summary>Every difference, object by object</summary>
              <ul>
                {changes
                  .filter((d) => d.delta === null)
                  .map((d) => (
                    <li key={d.label}>
                      {d.label}: {d.a} in the first, {d.b} in the second.
                    </li>
                  ))}
              </ul>
            </details>
          </>
        )}
      </section>

      <div className="actions">
        <button type="button" className="primary" onClick={closeEcho}>
          Return to your own season
        </button>
      </div>
    </>
  );
}
