// Echo: go back to a decision, branch from it, and compare the two outcomes side by side.
// A branch is a what-if. It can show you what would have happened; it is never evidence about you.
import type { Scenario } from "@aftermath/contracts";
import { checkpoints, diffStates, evaluateObjectives, moduleFor, type Branch, type Checkpoint } from "@aftermath/simulation";
import { useState } from "react";
import { scenarioById } from "../content.js";
import { activeAttempt, branchState, decisions, echoCheckpoints, mainBranch } from "../game/session.js";
import { useGame } from "../game/store.js";
import { EchoView } from "./EchoView.js";
import { Button, Disclosure, EmptyState, Section, SelectField, StatusTag, Timeline, Toolbar, VisuallyHidden, type TimelineBranch, type TimelineEntry } from "../ui/kit/index.js";
import { actionWords, inTerms, metricWords } from "./words.js";
import "./echo.css";

const two = (n: number): string => String(n).padStart(2, "0");
const signed = (n: number): string => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;

/** What was done at a checkpoint. A season played to its end reads the same whether it was run at once or stepped. */
const wordsFor = (scenario: Scenario, branch: Branch, p: Checkpoint): string => (p.index === 0 ? "The start, before any decision" : actionWords(p.status === "complete" ? { type: "run" } : branch.actions[p.index - 1], scenario));

/** The steps of one line that changed something, in words, numbered from 1. */
function stepsOf(scenario: Scenario, branch: Branch): TimelineEntry[] {
  return decisions(checkpoints(moduleFor(scenario), scenario, branch.actions), scenario.kind === "nexus")
    .slice(1)
    .map((p) => ({ label: wordsFor(scenario, branch, p) }));
}

/** How many steps two lines share from the start. */
function sharedCount(a: TimelineEntry[], b: TimelineEntry[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n]!.label === b[n]!.label) n++;
  return n;
}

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
      <div className="screen echo">
        <h1 className="screen__title" tabIndex={-1}>
          Nothing to go back to yet
        </h1>
        <EmptyState title="No season has run" next="Rewind opens after a season has run." action={<Button variant="primary" onClick={() => goTo("world")}>Go to the city</Button>} />
      </div>
    );
  }
  const scenario = scenarioById(attempt.scenarioId);
  const mod = moduleFor(scenario);
  const main = mainBranch(attempt);
  const points = decisions(echoCheckpoints(attempt), scenario.kind === "nexus");
  const lastPlan = [...points].reverse().find((p) => p.status === "planning");
  const primary = scenario.predictionTargets[0];

  const lines = attempt.branches.map((b, i) => {
    const state = branchState(scenario, b);
    const objectives = evaluateObjectives(mod, scenario, state);
    const met = objectives.filter((o) => o.met).length;
    const figure = primary ? `${primary.label} ${mod.metrics(state)[primary.metric] ?? 0} ${primary.unit}. ` : "";
    return {
      id: b.id,
      branch: b,
      name: i === 0 ? inTerms(scenario, "Your season") : `What-if ${i}`,
      state,
      objectives,
      done: state.status === "complete",
      headline: `${figure}${met} of ${objectives.length} goals met.`,
    };
  });
  type Line = (typeof lines)[number];
  const own = lines[0]!;
  const whatIfs = lines.slice(1);
  const finished = lines.filter((l) => l.done);
  const left = finished.find((l) => l.id === aId) ?? finished[0];
  const right = finished.find((l) => l.id === bId && l.id !== left?.id) ?? [...finished].reverse().find((l) => l.id !== left?.id);
  const changes = left && right ? diffStates(mod, scenario, left.state, right.state) : [];
  const metricChanges = changes.flatMap((d) => {
    const label = d.delta === null ? null : metricWords(d.label, scenario);
    return label && d.delta !== null ? [{ ...d, label, delta: d.delta }] : [];
  });
  const objectChanges = changes.filter((d) => d.delta === null);

  const fork = (l: Line, r: Line) => {
    const a = stepsOf(scenario, l.branch);
    const b = stepsOf(scenario, r.branch);
    const n = sharedCount(a, b);
    const shared: TimelineEntry[] =
      n === 0
        ? [{ label: "The start, before any decision" }]
        : [...(n > 1 ? [{ label: `Steps 1 to ${n - 1} are the same in both` }] : []), { label: a[n - 1]!.label, detail: `Step ${n}, the last one both share` }];
    const rest = (steps: TimelineEntry[]) => (steps.length ? steps.map((s, i) => ({ ...s, detail: `Step ${n + i + 1}` })) : [{ label: "No further steps" }]);
    return { shared, branches: [{ name: l.name, entries: rest(a.slice(n)), outcome: l.headline }, { name: r.name, entries: rest(b.slice(n)), outcome: r.headline }] as [TimelineBranch, TimelineBranch] };
  };

  const branchButton = (index: number, words: string, main: boolean) => (
    <Button variant={main ? "primary" : "quiet"} className="echo-station__branch" aria-label={`Branch from here: ${words}`} onClick={() => forkAt(index, `What-if ${attempt.branches.length}, from: ${words}`)}>
      Branch from here
    </Button>
  );
  // Before anything has been compared, branching is the main action here; after, going back is.
  const branchIsMain = finished.length < 2;

  return (
    <div className="screen echo">
      <header className="screen__head echo__head">
        <h1 className="screen__title" tabIndex={-1}>
          Rewind
        </h1>
        <p className="screen__lede">Go back to a decision, change it, and see what would have happened. What you try here is never counted as evidence about you.</p>
      </header>

      <div className="echo__layout">
        <Section title={inTerms(scenario, "Your season, step by step")} className="echo__season">
          <p className="echo__hint">The solid line is what you did. A dashed line is a what-if that leaves it at that step.</p>
          <ol className="echo-rail">
            {points.map((p, i) => {
              const words = wordsFor(scenario, main, p);
              const forks = whatIfs.filter((l) => l.branch.forkIndex === p.index);
              return (
                <li key={p.index} className="echo-station" data-kind={p.index === 0 ? "start" : p.status === "planning" ? "plan" : "run"} data-current={p === lastPlan || undefined}>
                  <span className="echo-station__mark" aria-hidden="true">
                    {two(i)}
                  </span>
                  <p className="echo-station__words">
                    <VisuallyHidden>Step {i}: </VisuallyHidden>
                    {words}.{p === lastPlan && p.index > 0 && <span className="echo-station__tag"> Your finished plan</span>}
                  </p>
                  {(p.status === "planning" || (scenario.kind === "nexus" && p.status === "running")) && branchButton(p.index, words, branchIsMain && p === lastPlan)}
                  {forks.length > 0 && (
                    <ul className="echo-forks" aria-label={`What-ifs that branch from step ${i}`}>
                      {forks.map((l) => (
                        <li key={l.id} className="echo-fork" data-done={l.done || undefined}>
                          <p className="echo-fork__name">
                            {l.name} <span className="echo-fork__note">not evidence</span>
                          </p>
                          <p className="echo-fork__outcome">{l.done ? l.headline : "Not run to the end yet."}</p>
                          {!l.done && (
                            <Button
                              onClick={() => {
                                selectBranch(l.id);
                                goTo("crisis");
                              }}
                            >
                              Continue this what-if
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="echo-rail__end">
            <span className="echo-rail__end-label">{inTerms(scenario, own.done ? "How your season ended" : "Your season so far")}</span>
            {own.done ? own.headline : "It has not run to the end yet."}
          </p>
        </Section>

        <Section title="Compare two timelines" className="echo__compare">
          {!left || !right ? (
            <EmptyState title="Nothing to compare yet" next={inTerms(scenario, "Branch from a step, run the what-if to the end, and it appears here beside your season.")} />
          ) : (
            <>
              {finished.length > 2 && (
                <Toolbar label="Timelines to compare" className="echo__pick">
                  <SelectField label="First" value={left.id} onChange={setA} options={finished.map((l) => ({ value: l.id, label: l.name }))} />
                  <SelectField label="Second" value={right.id} onChange={setB} options={finished.filter((l) => l.id !== left.id).map((l) => ({ value: l.id, label: l.name }))} />
                </Toolbar>
              )}
              <Timeline label={`${left.name} and ${right.name}, from where they part`} {...fork(left, right)} />

              <EchoView key={`${left.id}/${right.id}`} scenario={scenario} left={left} right={right} />

              <div className="k-table-wrap echo-goals">
                <table className="k-table" role="table">
                  <caption data-walk="compare">Goals in each timeline</caption>
                  <thead role="rowgroup">
                    <tr role="row">
                      <th role="columnheader" scope="col">
                        Goal
                      </th>
                      <th role="columnheader" scope="col">
                        {left.name}
                      </th>
                      <th role="columnheader" scope="col">
                        {right.name}
                      </th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {left.objectives.map((o, i) => (
                      <tr key={o.id} role="row">
                        <th role="rowheader" scope="row">
                          {o.description}
                        </th>
                        {[o, right.objectives[i]].map((x, j) => (
                          <td key={j} role="cell" data-label={j === 0 ? left.name : right.name} className="echo-goal" data-met={x?.met || undefined}>
                            <span className="echo-goal__value">
                              <StatusTag status={x?.met ? "ok" : "inactive"}>{x?.met ? "Met" : "Not met"}</StatusTag>
                              <span className="echo-figure">{x?.actual}</span>
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Section title="What changed" className="echo-diff">
                {metricChanges.length === 0 ? (
                  <p className="echo-diff__none">No measure is different between the two.</p>
                ) : (
                  <ul className="echo-diff__lines">
                    {metricChanges.map((d) => (
                      <li key={d.label} className="echo-change">
                        <span className="echo-change__label">{d.label}:</span>{" "}
                        <span className="echo-change__values">
                          <span className="echo-figure">{d.a}</span> in {left.name}, <span className="echo-figure">{d.b}</span> in {right.name}
                        </span>{" "}
                        <span className="echo-change__delta" data-sign={d.delta > 0 ? "up" : "down"}>
                          <VisuallyHidden>(</VisuallyHidden>
                          {signed(d.delta)}
                          <VisuallyHidden>).</VisuallyHidden>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              {objectChanges.length > 0 && (
                <Disclosure summary="Every difference, object by object" className="echo-objects">
                  <ul className="echo-diff__lines">
                    {objectChanges.map((d) => (
                      <li key={d.label} className="echo-change">
                        <span className="echo-change__label">{d.label}:</span>{" "}
                        <span className="echo-change__values">
                          <span className="echo-figure">{d.a}</span> in {left.name}, <span className="echo-figure">{d.b}</span> in {right.name}.
                        </span>
                      </li>
                    ))}
                  </ul>
                </Disclosure>
              )}
            </>
          )}
        </Section>
      </div>

      <Toolbar label="Leave Rewind" className="echo__actions">
        <Button variant={branchIsMain ? "quiet" : "primary"} onClick={closeEcho}>
          {inTerms(scenario, "Return to your own season")}
        </Button>
      </Toolbar>
    </div>
  );
}
