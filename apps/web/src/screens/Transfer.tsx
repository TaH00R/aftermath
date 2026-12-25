// Transfer: the same ideas in settings that are not the crisis. No hints unless asked for.
import { assessmentById, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Item } from "./Item.js";

export function Transfer() {
  const district = useGame((g) => g.session.district);
  const goTo = useGame((g) => g.goTo);
  const plan = district ? planFor(district) : null;
  if (!plan) {
    return (
      <>
        <h1 tabIndex={-1}>No transfer problems are open</h1>
        <button type="button" className="primary" onClick={() => goTo("world")}>
          Go to the city
        </button>
      </>
    );
  }
  const transfer = plan.main.transferAssessmentIds;
  const closing = plan.main.assessmentIds.filter((id) => assessmentById(id)?.role === "post");
  return (
    <>
      <h1 tabIndex={-1}>The same ideas, somewhere else</h1>
      <p className="lede">
        {transfer.length === 2 ? "Two problems" : `${transfer.length} problems`} that are not about this district. There are no hints unless you ask for one, and an answer after a hint counts as assisted.
      </p>
      {transfer.map((id, n) => (
        <section key={id} aria-labelledby={`transfer-${n}`}>
          <h2 id={`transfer-${n}`}>
            Problem {n + 1} of {transfer.length}
          </h2>
          <Item id={id} />
        </section>
      ))}
      {closing.length > 0 && (
        <section aria-labelledby="closing-h">
          <h2 id="closing-h">Closing questions</h2>
          <p>These are optional. They are close to the questions at the start, with different numbers.</p>
          {closing.map((id) => (
            <Item key={id} id={id} />
          ))}
        </section>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={() => goTo("restored")}>
          See the district
        </button>
      </div>
    </>
  );
}
