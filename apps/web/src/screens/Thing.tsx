// One object of a crisis: its name, its state as a symbol and a word, its numbers, and a full description on request.
// The crisis screen shows these for a district that has no board of its own yet.
import type { BaseState, Entity } from "@aftermath/simulation";
import type { ReactNode } from "react";
import { Button, StatusTag } from "../ui/kit/index.js";
import { announce } from "./ui.js";

/** Send a command to the simulation. Returns the engine's reason when it is refused, or null when it was taken. */
export type Act = (action: unknown) => string | null;

/** Children go between the numbers and the description: a board puts an object's own controls there. */
export function Thing({ entity, state, act, children }: { entity: Entity; state: BaseState; act: Act; children?: ReactNode }) {
  const described = state.inspected.includes(entity.id);
  return (
    <section className="thing" aria-labelledby={`thing-${entity.id}`}>
      <header className="thing__head">
        <h3 id={`thing-${entity.id}`} className="thing__name">
          {entity.label}
        </h3>
        <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
      </header>
      <dl className="thing__facts">
        {entity.facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      {children}
      {described && <p className="thing__summary">{entity.summary}</p>}
      <Button
        onClick={() => {
          if (!described) act({ type: "inspect", target: entity.id });
          announce(entity.summary);
        }}
      >
        {described ? `Read the description of ${entity.label} again` : `Describe ${entity.label}`}
      </Button>
    </section>
  );
}
