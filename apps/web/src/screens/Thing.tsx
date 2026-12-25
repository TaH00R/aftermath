// One object of a crisis: its name, its state as a symbol and a word, its numbers, and a full description on request.
import type { BaseState, Entity } from "@aftermath/simulation";
import type { ReactNode } from "react";
import { announce, Tag } from "./ui.js";

/** Send a command to the simulation. Returns the engine's reason when it is refused, or null when it was taken. */
export type Act = (action: unknown) => string | null;

function Facts({ entity }: { entity: Entity }) {
  return (
    <dl className="facts">
      {entity.facts.map((f) => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Children go between the numbers and the description: a board puts an object's own controls there. */
export function Thing({ entity, state, act, children }: { entity: Entity; state: BaseState; act: Act; children?: ReactNode }) {
  const described = state.inspected.includes(entity.id);
  return (
    <section className="thing" aria-labelledby={`thing-${entity.id}`}>
      <h3 id={`thing-${entity.id}`}>
        {entity.label} <Tag tone={entity.status}>{entity.statusText}</Tag>
      </h3>
      <Facts entity={entity} />
      {children}
      {described && <p className="summary">{entity.summary}</p>}
      <button
        type="button"
        className="quiet"
        onClick={() => {
          if (!described) act({ type: "inspect", target: entity.id });
          announce(entity.summary);
        }}
      >
        {described ? `Read the description of ${entity.label} again` : `Describe ${entity.label}`}
      </button>
    </section>
  );
}
