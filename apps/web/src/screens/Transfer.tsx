// Transfer: the same ideas in settings that are not the crisis. No hints unless asked for.
import { assessmentById, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Panel, Readout } from "../ui/kit/index.js";
import { Item } from "./Item.js";
import "./lab.css";

export function Transfer() {
  const district = useGame((g) => g.session.district);
  const answers = useGame((g) => g.session.answers);
  const goTo = useGame((g) => g.goTo);
  const plan = district ? planFor(district) : null;
  if (!plan) {
    return (
      <div className="screen transfer">
        <h1 className="screen__title" tabIndex={-1}>
          No transfer problems are open
        </h1>
        <div className="transfer__foot">
          <Button variant="primary" onClick={() => goTo("world")}>
            Go to the city
          </Button>
        </div>
      </div>
    );
  }
  const transfer = plan.main.transferAssessmentIds;
  const closing = plan.main.assessmentIds.filter((id) => assessmentById(id)?.role === "post");
  const answered = transfer.filter((id) => answers[id]).length;
  return (
    <div className="screen transfer">
      <header className="screen__head transfer__head">
        <p className="transfer__kicker">Transfer</p>
        <h1 className="screen__title" tabIndex={-1}>
          The same ideas, somewhere else
        </h1>
        <p className="screen__lede">
          {transfer.length === 2 ? "Two problems" : `${transfer.length} problems`} that are not about this district. There are no hints unless you ask for one, and an answer after a hint counts as assisted.
        </p>
        <div className="transfer__tally">
          <Readout label="Answered" value={`${answered} of ${transfer.length}`} />
        </div>
      </header>
      <div className="transfer__problems">
        {transfer.map((id, n) => (
          <Panel key={id} title={`Problem ${n + 1} of ${transfer.length}`} className="transfer__problem">
            <Item id={id} />
          </Panel>
        ))}
      </div>
      {closing.length > 0 && (
        <Panel title="Closing questions" className="transfer__closing">
          <p className="transfer__note">These are optional. They are close to the questions at the start, with different numbers.</p>
          <div className="transfer__closing-list">
            {closing.map((id) => (
              <Item key={id} id={id} />
            ))}
          </div>
        </Panel>
      )}
      <div className="transfer__foot">
        <Button variant="primary" onClick={() => goTo("restored")}>
          See the district
        </Button>
      </div>
    </div>
  );
}
