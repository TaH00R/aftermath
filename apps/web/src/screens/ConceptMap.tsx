// The ideas of the game and how they build on each other, drawn from the authored prerequisites. A picture with a
// pointer shortcut: the list of ideas under it has every state in words and is what the keyboard uses.
import type { Concept } from "@aftermath/contracts";
import { content } from "../content.js";
import { conceptState, type ConceptState, type Session } from "../game/session.js";
import { DISTRICTS } from "./places.js";

const WORDS: Record<ConceptState, string> = { none: "Nothing yet", some: "Some evidence", shown: "Evidence that you can use it", transfer: "Used in a new problem" };
const [W, ROW, STEP, R] = [760, 132, 122, 17];

/** How many ideas stand under one: its column on the map. */
const depth = (c: Concept): number => (c.prerequisites.length === 0 ? 0 : 1 + Math.max(...c.prerequisites.map((id) => depth(content.concepts.find((x) => x.id === id)!))));

function Sign({ state, x, y }: { state: ConceptState; x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={R} />
      {state === "some" && <circle cx={x} cy={y} r={R / 3} />}
      {state === "transfer" && <path d={`M${x} ${y - 10}l2.9 6 6.6.9-4.8 4.6 1.2 6.500L${x} ${y + 5}l-5.9 3 1.2-6.5-4.8-4.6 6.6-.9z`} />}
    </>
  );
}

export function ConceptMap({ session }: { session: Session }) {
  const rows = DISTRICTS.map((d) => ({ d, own: content.concepts.filter((c) => c.district === d.id).sort((a, b) => depth(a) - depth(b)) })).filter((r) => r.own.length > 0);
  const at = new Map(rows.flatMap(({ own }, r) => own.map((c, i) => [c.id, { x: 70 + i * STEP, y: 62 + r * ROW }] as const)));
  const links = content.concepts.flatMap((c) => c.prerequisites.map((p) => ({ key: `${p}/${c.id}`, from: at.get(p)!, to: at.get(c.id)! })));
  return (
    <>
      <svg className="concept-map" viewBox={`0 0 ${W} ${rows.length * ROW}`} aria-hidden="true" focusable="false">
        {links.map(({ key, from, to }) => (
          <path key={key} className="concept-map__link" d={`M${from.x} ${from.y}Q${(from.x + to.x) / 2} ${from.y - (to.x - from.x) / 6} ${to.x} ${to.y}`} />
        ))}
        {rows.map(({ d, own }, r) => (
          <g key={d.id}>
            <text className="concept-map__district" x={8} y={22 + r * ROW}>
              {d.name}
            </text>
            {own.map((c) => {
              const { x, y } = at.get(c.id)!;
              const state = conceptState(session, c.id);
              const words = c.title.split(" ");
              const cut = Math.ceil(words.length / 2);
              return (
                <g key={c.id} className="concept-map__node" data-state={state} onClick={() => document.getElementById(`idea-${c.id}`)?.scrollIntoView({ block: "start" })}>
                  <title>{`${c.title}: ${WORDS[state]}`}</title>
                  <Sign state={state} x={x} y={y} />
                  <text x={x} y={y + 34}>
                    {words.slice(0, cut).join(" ")}
                    <tspan x={x} dy={15}>
                      {words.slice(cut).join(" ")}
                    </tspan>
                  </text>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <ul className="concept-map__key" aria-hidden="true">
        {(Object.keys(WORDS) as ConceptState[]).map((state) => (
          <li key={state}>
            <svg width="22" height="22" viewBox="-20 -20 40 40" className="concept-map__node" data-state={state}>
              <Sign state={state} x={0} y={0} />
            </svg>{" "}
            {WORDS[state]}
          </li>
        ))}
      </ul>
    </>
  );
}
