// Archive's journal: what the learner has measured, what they claim, and what the readings say about the claim.
// Both views use it. It is about the crisis; Mirror is about the learner.
import { causesFor, flowsOf, objectsOf, SETTLEMENT, type Confidence, type Flow, type Judgement, type Known } from "@aftermath/simulation";
import type { Scenario } from "@aftermath/contracts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { causes } from "../content.js";
import { claimFor, interventionById, judgeVersion, latestReadings, type Play, type Reading } from "../game/session.js";
import { useGame } from "../game/store.js";
import { Button, Callout, CheckField, DataTable, Disclosure, SelectField, TextField } from "../ui/kit/index.js";
import "./journal.css";
import { announce } from "./ui.js";

/** A crisis has a journal once its causes can be judged by readings. */
export const hasJournal = (scenario: Scenario): boolean => causes.some((c) => c.kind === scenario.kind && c.test);

const list = (xs: readonly string[]): string => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const quoted = (xs: readonly { label: string }[]): string => list(xs.map((x) => `“${x.label}”`));

/** What the readings say about a claim. It never says whether the claim is right. */
export function claimFeedback(j: Judgement): { head: string; body: string } {
  const finding = j.finding ? `${j.finding} ` : "";
  switch (j.support) {
    case "guess":
      return { head: "A guess", body: "No reading is behind it yet. It is kept as a guess, and you can add readings at any time." };
    case "incomplete":
      return { head: "Not enough to check", body: `These readings cannot test it.${j.missing.length ? ` Still needed: ${list(j.missing)}.` : ""}` };
    case "unsupported":
      return { head: "Not supported", body: `${finding}These readings do not support your claim.` };
    case "ambiguous":
      return { head: "More than one cause fits", body: `${finding}These readings support your claim. They support ${quoted(j.rivals)} just as well, so they cannot tell you which one holds it back.` };
    case "supported":
      return { head: "Supported", body: `${finding}These readings support your claim.${j.open.length ? ` They do not test ${quoted(j.open)}.` : ""}` };
  }
}

type Sure = "" | Confidence;
const SURE: { value: Sure; label: string }[] = [
  { value: "", label: "Not saying" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

/** One object's page: take readings, and for an object that can struggle, claim what holds it back. */
export function ObjectJournal({ play, id }: { play: Play; id: string }) {
  const session = useGame((g) => g.session);
  const takeReadings = useGame((g) => g.takeReadings);
  const objects = objectsOf(play.scenario, play.state);
  const object = objects.find((o) => o.id === id);
  if (!object) return null;
  const latest = latestReadings(session);
  const own = latest.filter((r) => r.objectId === id);
  const now = (r: Reading): string | undefined => objects.find((o) => o.id === r.objectId)?.facts.find((f) => f.label === r.label)?.value;
  const stale = own.filter((r) => now(r) !== r.value);
  const can = causesFor(causes, play.scenario, object.kind);
  return (
    <section className="journal" aria-label={`Journal for ${object.label}`}>
      <Button
        onClick={() => {
          const before = own.length;
          takeReadings(id);
          const count = latestReadings(useGame.getState().session).filter((r) => r.objectId === id).length;
          announce(before === 0 ? `${count} readings from ${object.label} are in the journal.` : `The readings from ${object.label} are up to date.`);
        }}
      >
        Take readings from {object.label}
      </Button>
      {own.length === 0 ? (
        <p className="journal__none">No readings from it in the journal yet.</p>
      ) : (
        <dl className="journal__readings">
          {own.map((r) => (
            <div key={r.id}>
              <dt>{r.label}</dt>
              <dd>
                {r.value}
                {now(r) !== r.value && <span className="journal__old"> (has changed since)</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {stale.length > 0 && <p className="journal__none">Take the readings again to bring them up to date.</p>}
      {can.length > 0 && (
        <Disclosure key={`${id}/${own.length > 0}`} summary={`Work out what holds ${object.label} back (optional)`} defaultOpen={own.length > 0}>
          <ClaimForm key={id} play={play} id={id} name={object.label} latest={latest} nameOf={(x) => objects.find((o) => o.id === x)?.label ?? x} />
        </Disclosure>
      )}
    </section>
  );
}

function ClaimForm({ play, id, name, latest, nameOf }: { play: Play; id: string; name: string; latest: Reading[]; nameOf: (id: string) => string }) {
  const session = useGame((g) => g.session);
  const record = useGame((g) => g.claim);
  const kind = objectsOf(play.scenario, play.state).find((o) => o.id === id)!.kind;
  const options = causesFor(causes, play.scenario, kind);
  const claim = claimFor(session, id);
  const current = claim?.versions[claim.versions.length - 1];
  const [cause, setCause] = useState(current?.causeId ?? "");
  const [cited, setCited] = useState<readonly string[]>(current?.readingIds ?? []);
  const [sure, setSure] = useState<Sure>(current?.confidence ?? "");
  const [problem, setProblem] = useState<string>();
  const own = latest.filter((r) => r.objectId === id);
  const others = latest.filter((r) => r.objectId !== id);
  const pick = (r: Reading, label: string) => <CheckField key={r.id} label={label} checked={cited.includes(r.id)} onChange={(on) => setCited((c) => (on ? [...c, r.id] : c.filter((x) => x !== r.id)))} />;
  const causeLabel = (causeId: string): string => causes.find((c) => c.id === causeId)?.label ?? causeId;
  const feedback = current ? claimFeedback(judgeVersion(session, id, current)) : null;

  // The verdict stands under the button, which can be below the edge of a panel.
  const verdict = useRef<HTMLDivElement>(null);
  const versions = claim?.versions.length ?? 0;
  const seen = useRef(versions);
  useEffect(() => {
    if (versions > seen.current) verdict.current?.scrollIntoView({ block: "nearest" });
    seen.current = versions;
  }, [versions]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (cause === "") return setProblem("Choose what you think holds it back.");
    setProblem(undefined);
    record(id, { causeId: cause, readingIds: cited.filter((x) => latest.some((r) => r.id === x)), confidence: sure === "" ? null : sure });
    const s = useGame.getState().session;
    const v = claimFor(s, id)?.versions.at(-1);
    if (!v) return;
    const said = claimFeedback(judgeVersion(s, id, v));
    announce(`Claim recorded. ${said.head}. ${said.body}`);
  };

  return (
    <form className="journal__claim" onSubmit={submit} noValidate>
      <SelectField label={`What holds ${name} back?`} options={[{ value: "", label: "No claim yet" }, ...options.map((c) => ({ value: c.id, label: c.label }))]} value={cause} onChange={setCause} error={problem} />
      {latest.length === 0 ? (
        <p className="journal__none">Take readings first, to have something to back a claim with.</p>
      ) : (
        <fieldset className="journal__cite">
          <legend>Readings that show it</legend>
          {own.length > 0 ? own.map((r) => pick(r, `${r.label}: ${r.value}`)) : <p className="journal__none">None from {name} yet.</p>}
          {others.length > 0 && <Disclosure summary="Readings from other objects">{others.map((r) => pick(r, `${nameOf(r.objectId)}, ${r.label}: ${r.value}`))}</Disclosure>}
        </fieldset>
      )}
      <SelectField label="How sure are you of this claim?" options={SURE} value={sure} onChange={setSure} />
      <Button type="submit">{current ? "Record the change" : "Record claim"}</Button>
      {current && feedback && (
        <Callout tone="model" className="journal__feedback" ref={verdict}>
          <p data-walk="claim">
            <strong>{feedback.head}.</strong> Your claim: {causeLabel(current.causeId)}. {feedback.body}
          </p>
        </Callout>
      )}
      {claim && claim.versions.length > 1 && (
        <Disclosure summary={`Earlier claims about ${name} (${claim.versions.length - 1})`}>
          <ol className="journal__history">
            {claim.versions.slice(0, -1).map((v, i) => (
              <li key={i}>
                {causeLabel(v.causeId)}. {claimFeedback(judgeVersion(session, id, v)).head}.
              </li>
            ))}
          </ol>
        </Disclosure>
      )}
    </form>
  );
}

const KNOWN: Record<Known, string> = { observed: "Observed", inferred: "Inferred", uncertain: "Uncertain" };

export const useFlows = (play: Play): Flow[] => {
  const session = useGame((g) => g.session);
  return flowsOf(play.scenario, play.state, latestReadings(session));
};

/** What flows where, and how the learner knows it. The scene draws the same flows as lines. */
export function BasinTable({ play }: { play: Play }) {
  const flows = useFlows(play);
  const objects = objectsOf(play.scenario, play.state);
  const nameOf = (id: string): string => (id === SETTLEMENT ? "Settlement" : (objects.find((o) => o.id === id)?.label ?? id));
  return (
    <DataTable
      caption="Observed: you measured it. Inferred: it follows from what you measured. Uncertain: nobody has measured it yet."
      rowHeader="Flow"
      columns={[
        { key: "amount", header: "Amount" },
        { key: "known", header: "How it is known" },
        { key: "basis", header: "Why" },
      ]}
      rows={flows.map((f) => ({ key: f.id, header: `${f.what}: ${nameOf(f.from)} to ${nameOf(f.to)}`, cells: { amount: f.amount ?? "Not known", known: KNOWN[f.known], basis: f.basis } }))}
    />
  );
}

const KEEP = { all: "All readings", current: "Still true", old: "Changed since", cited: "Used in a claim" } as const;
/** Every reading of this attempt, with a search box and a filter. Choosing an object opens it. */
export function Readings({ play, onPick }: { play: Play; onPick?: (id: string) => void }) {
  const session = useGame((g) => g.session);
  const [words, setWords] = useState("");
  const [keep, setKeep] = useState<keyof typeof KEEP>("all");
  const latest = latestReadings(session);
  if (latest.length === 0) return <p className="journal__none">No readings yet. Open something under Plan and take its readings, and they are listed here.</p>;
  const objects = objectsOf(play.scenario, play.state);
  const cited = new Set(session.claims.filter((c) => c.attemptId === session.activeAttemptId).flatMap((c) => c.versions.at(-1)?.readingIds ?? []));
  const rows = latest.map((r) => {
    const object = objects.find((o) => o.id === r.objectId);
    return { r, name: object?.label ?? r.objectId, current: object?.facts.find((f) => f.label === r.label)?.value === r.value };
  });
  const wanted = words.trim().toLowerCase();
  const shown = rows.filter(({ r, name, current }) => (keep === "all" || (keep === "cited" ? cited.has(r.id) : (keep === "current") === current)) && `${name} ${r.label} ${r.value}`.toLowerCase().includes(wanted));
  return (
    <div className="journal__find">
      <div className="journal__find-by">
        <TextField label="Find a reading" value={words} onChange={(e) => setWords(e.target.value)} hint="An object, a measure or a number." />
        <SelectField label="Show" options={(Object.keys(KEEP) as (keyof typeof KEEP)[]).map((k) => ({ value: k, label: KEEP[k] }))} value={keep} onChange={setKeep} />
      </div>
      <p className="journal__none" role="status">
        {shown.length} of {rows.length} readings
      </p>
      {shown.length > 0 && (
        <ul className="journal__found">
          {shown.map(({ r, name, current }) => (
            <li key={r.id}>
              <span>
                <strong>{name}</strong>, {r.label}: {r.value}
                {!current && <span className="journal__old"> (has changed since)</span>}
              </span>
              {onPick && (
                <Button aria-label={`Open ${name}, for its ${r.label}`} onClick={() => onPick(r.objectId)}>
                  Open
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The labs that belong to the crisis. They open after the season, so that the plan itself is the learner's own. */
export const labsOf = (scenario: Scenario) => scenario.interventionIds.map(interventionById).filter((i) => i?.lab !== undefined).map((i) => i!);
export function Labs({ scenario }: { scenario: Scenario }) {
  const open = useGame((g) => g.openIntervention);
  return (
    <ul className="journal__labs">
      {labsOf(scenario).map((i) => (
        <li key={i.id}>
          <h3>{i.title}</h3>
          <p>{i.summary}</p>
          <Button aria-label={`Open the lab: ${i.title}`} onClick={() => open(i.id)}>
            Open the lab
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** The journal as a section of the Notebook page. */
export function JournalSection({ play }: { play: Play }) {
  const selected = useGame((g) => g.session.selectedId);
  const select = useGame((g) => g.select);
  const objects = objectsOf(play.scenario, play.state);
  return (
    <section className="crisis__predict journal-section" aria-labelledby="journal-h">
      <div className="crisis__step-head">
        <h2 id="journal-h" className="crisis__label">
          Investigate
        </h2>
        <p className="crisis__note">Take readings, then say what you think holds {{ blackout: "a load", exchange: "a good" }[play.scenario.kind as string] ?? "a terrace"} back and which readings show it. This is optional. Archive says whether the readings support your claim, not whether it is right.</p>
      </div>
      <SelectField label="Object" options={[{ value: "", label: "Choose an object" }, ...objects.map((o) => ({ value: o.id, label: o.label }))]} value={selected ?? ""} onChange={(id) => select(id === "" ? null : id)} />
      {selected && <ObjectJournal play={play} id={selected} />}
      <Disclosure summary="All readings">
        <Readings play={play} />
      </Disclosure>
      <Disclosure summary="Flow map: what flows where">
        <BasinTable play={play} />
      </Disclosure>
    </section>
  );
}
