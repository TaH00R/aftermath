// The city as a list: every district, its state in a symbol and a word, what is done there and what is open.
// The 3D view shows the same districts; this list is always here and does everything the scene does.
import { DISTRICTS, MILESTONE_WORDS, RECOVERY_WORDS } from "./places.js";
import { milestones, planFor, recoveryOf } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Done, Tag } from "./ui.js";

export function World() {
  const session = useGame((g) => g.session);
  const enterDistrict = useGame((g) => g.enterDistrict);
  return (
    <>
      <h1 tabIndex={-1}>The city</h1>
      <p className="lede">Four districts stopped working. Each one comes back when you understand what went wrong in it.</p>
      <div className="things">
        {DISTRICTS.map((d) => {
          const plan = planFor(d.id);
          const recovery = RECOVERY_WORDS[recoveryOf(session, d.id)];
          const started = session.attempts.some((a) => a.scenarioId === plan?.main.id || a.scenarioId === plan?.retry?.id);
          return (
            <section className="thing" key={d.id} aria-labelledby={`district-${d.id}`}>
              <h2 id={`district-${d.id}`}>
                {d.name} {plan ? <Tag tone={recovery.tone}>{recovery.text}</Tag> : <Tag tone="inactive">○ Not built yet</Tag>}
              </h2>
              <p>{d.about}</p>
              {plan ? (
                <>
                  <p>{plan.main.title}</p>
                  <ul className="objectives">
                    {milestones(session, d.id).map((m) => (
                      <li key={m.id}>
                        <Done done={m.done} /> {MILESTONE_WORDS[m.id]}
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="primary" onClick={() => enterDistrict(d.id)}>
                    {started ? `Return to ${d.name}` : `Enter ${d.name}`}
                  </button>
                </>
              ) : (
                <p className="note">This district is not part of this version. Nothing here is hidden behind progress.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
