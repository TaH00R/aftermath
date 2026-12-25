import { useId } from "react";
import "../../styles/index.js";
import "./sequence.css";
import { Icon } from "./icons.js";
import { Heading, VisuallyHidden } from "./layout.js";

export interface StepsProps {
  /** Names the sequence for assistive technology: "Stages of the crisis". */
  label: string;
  steps: string[];
  /** Index of the step the learner is on. The ones before it are done. */
  current: number;
}

const STEP_WORDS = { done: "done", current: "current step", todo: "not started" } as const;

/**
 * Where the learner is in a fixed sequence. It shows position only; it is not navigation.
 * Done is a tick, the current step is a filled marker, a step not reached is dashed.
 * <Steps label="Stages of the crisis" steps={["Inspect", "Predict", "Decide", "Observe", "Explain"]} current={2} />
 */
export function Steps({ label, steps, current }: StepsProps) {
  return (
    <div className="k-steps-wrap">
      <ol className="k-steps" aria-label={label}>
        {steps.map((step, i) => {
          const state = i < current ? "done" : i === current ? "current" : "todo";
          return (
            <li key={step} className="k-step" data-state={state} aria-current={state === "current" ? "step" : undefined}>
              <span className="k-step__mark" aria-hidden="true">
                {state === "done" ? <Icon name="check" /> : i + 1}
              </span>
              <span className="k-step__label">
                {step}
                <VisuallyHidden>, {STEP_WORDS[state]}</VisuallyHidden>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export interface TimelineEntry {
  /** What happened or was decided: "Gave Terrace A 333 L". */
  label: string;
  /** When, or anything else worth one quiet line: "Before the season". */
  detail?: string;
}

export interface TimelineBranch {
  /** "First run", "Second run". */
  name: string;
  /** What this run did after the two runs parted. */
  entries: TimelineEntry[];
  /** How the run ended, in the engine's own words and numbers. */
  outcome: string;
}

export interface TimelineProps {
  /** Names the comparison for assistive technology: "Two runs of the season". */
  label: string;
  /** The steps both runs share, up to the decision where they part. */
  shared: TimelineEntry[];
  /** Exactly two: a comparison of more than two runs is a table. */
  branches: [TimelineBranch, TimelineBranch];
}

function Entries({ entries }: { entries: TimelineEntry[] }) {
  return (
    <ol className="k-timeline__entries">
      {entries.map((entry) => (
        <li key={entry.label} className="k-timeline__entry">
          {entry.label}
          {entry.detail && <span className="k-timeline__detail">{entry.detail}</span>}
        </li>
      ))}
    </ol>
  );
}

/**
 * Two runs that share a beginning and then differ: one line that forks into two, each ending in
 * its outcome. For Echo, where the learner changes one decision and compares what follows.
 * <Timeline label="Two runs of the season" shared={shared} branches={[first, second]} />
 */
export function Timeline({ label, shared, branches }: TimelineProps) {
  const id = useId();
  return (
    <div className="k-timeline" role="group" aria-label={label}>
      <div className="k-timeline__run">
        <Entries entries={shared} />
        <p className="k-timeline__fork">The two runs differ from here.</p>
      </div>
      <div className="k-timeline__branches">
        {branches.map((branch, i) => (
          <section key={branch.name} className="k-timeline__run" aria-labelledby={`${id}-${i}`}>
            <Heading id={`${id}-${i}`} className="k-timeline__name">
              {branch.name}
            </Heading>
            <Entries entries={branch.entries} />
            <p className="k-timeline__outcome">
              <span className="k-timeline__detail">Outcome</span>
              {branch.outcome}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
