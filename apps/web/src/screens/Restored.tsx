// The district after the work: what was done, what is still open, and nothing about how clever anyone is.
import { DISTRICTS, MILESTONE_WORDS, RECOVERY_WORDS, RETRY_NAME } from "./places.js";
import { milestones, planFor, recoveryOf, type MilestoneId } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, EmptyState, Icon, Section, StatusTag, Toolbar, VisuallyHidden } from "../ui/kit/index.js";
import { FieldsView } from "./restoredView.js";
import "./restored.css";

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
      <div className="screen restored">
        <h1 className="screen__title" tabIndex={-1}>
          No district is open
        </h1>
        <EmptyState title="Nothing to show here" next="Choose a district in the city." action={<Button variant="primary" onClick={() => goTo("world")}>Go to the city</Button>} />
      </div>
    );
  }
  const name = DISTRICTS.find((d) => d.id === district)?.name ?? district;
  const recovery = recoveryOf(session, district);
  const marks = milestones(session, district);
  const done = marks.filter((m) => m.done).length;
  const todo: Record<MilestoneId, { label: string; go(): void }> = {
    solved: { label: "Run the first season again", go: () => startAttempt(plan.main.id) },
    retry: { label: `Go to the ${RETRY_NAME[district] ?? "retry season"}`, go: startRetry },
    transfer: { label: "Go to the transfer problems", go: () => goTo("transfer") },
  };
  const whole = recovery === "restored";
  return (
    <div className="screen restored" data-recovery={recovery}>
      <header className="screen__head restored__head">
        <p className="restored__kicker">
          <StatusTag status={RECOVERY_WORDS[recovery].tone}>{RECOVERY_WORDS[recovery].text}</StatusTag>
        </p>
        <h1 className="screen__title" tabIndex={-1}>
          {whole ? `${name} is restored` : recovery === "damaged" ? `${name} is still damaged` : `${name} is recovering`}
        </h1>
        <p className="screen__lede">{whole ? "The district is working again." : recovery === "damaged" ? "Nothing here is working again yet." : "Some of the district is working again."}</p>
      </header>

      <div className="restored__layout">
        {district === "fields" && (
          <figure className="restored__view">
            <FieldsView planted={done} of={marks.length} />
            <figcaption className="restored__caption">
              A drawing of {name}: the reservoir above three terraces. One terrace is planted for each thing done here, {done} of {marks.length}
              {done === 0 ? ", and the ground is dry." : done === marks.length ? ", and water reaches every one." : "."}
            </figcaption>
          </figure>
        )}

        <Section title={whole ? "What you did to get here" : "What is done and what is still open"} className="restored__record">
          <ol className="restored__milestones">
            {marks.map((m, i) => (
              <li key={m.id} className="restored__milestone" data-done={m.done || undefined}>
                <span className="restored__index" aria-hidden="true">
                  {m.done ? <Icon name="check" /> : String(i + 1).padStart(2, "0")}
                </span>
                <p className="restored__words">
                  <VisuallyHidden>{m.done ? "Done: " : "Not yet: "}</VisuallyHidden>
                  {MILESTONE_WORDS[m.id]}
                </p>
                {!m.done && (
                  <Button className="restored__go" onClick={todo[m.id].go}>
                    {todo[m.id].label}
                  </Button>
                )}
              </li>
            ))}
          </ol>
          <p className="restored__note">These are things that happened in the game. They are not a score, and nobody else sees them.</p>
        </Section>
      </div>

      <Toolbar label="Next" className="restored__actions">
        <Button variant="primary" onClick={() => goTo("world")}>
          Back to the city
        </Button>
        <Button onClick={() => open("mirror")}>See my progress</Button>
      </Toolbar>
    </div>
  );
}
