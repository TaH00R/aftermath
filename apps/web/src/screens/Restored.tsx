// The district after the work: what was done, what is still open, and nothing about how clever anyone is.
import { DISTRICTS, MILESTONE_WORDS, RECOVERY_WORDS } from "./places.js";
import { milestones, planFor, recoveryOf, type MilestoneId } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Done, Tag } from "./ui.js";

export function Restored() {
  const session = useGame((g) => g.session);
  const goTo = useGame((g) => g.goTo);
  const open = useGame((g) => g.open);
  const startRetry = useGame((g) => g.startRetry);
  const startAttempt = useGame((g) => g.startAttempt);
  const district = session.district;
  const plan = district ? planFor(district) : null;
  if (!district || !plan) {
    return (
      <>
        <h1 tabIndex={-1}>No district is open</h1>
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Go to the city
        </button>
      </>
    );
  }
  const name = DISTRICTS.find((d) => d.id === district)?.name ?? district;
  const recovery = recoveryOf(session, district);
  const todo: Record<MilestoneId, { label: string; go(): void }> = {
    solved: { label: "Run the first season again", go: () => startAttempt(plan.main.id) },
    retry: { label: "Go to the drought season", go: startRetry },
    transfer: { label: "Go to the transfer problems", go: () => goTo("transfer") },
  };
  return (
    <>
      <h1 tabIndex={-1}>{recovery === "restored" ? `${name} is restored` : `${name} is recovering`}</h1>
      <p className="lede">
        <Tag tone={RECOVERY_WORDS[recovery].tone}>{RECOVERY_WORDS[recovery].text}</Tag>{" "}
        {recovery === "restored" ? "The district is working again. This is what you did to get here:" : "Some of the district is working again. Here is what is done and what is still open:"}
      </p>
      <ul className="objectives">
        {milestones(session, district).map((m) => (
          <li key={m.id}>
            <Done done={m.done} /> {MILESTONE_WORDS[m.id]}{" "}
            {!m.done && (
              <button type="button" className="quiet" onClick={todo[m.id].go}>
                {todo[m.id].label}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="note">These are things that happened in the game. They are not a score, and nobody else sees them.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Back to the city
        </button>
        <button type="button" onClick={() => open("mirror")}>
          Open Mirror
        </button>
      </div>
    </>
  );
}
