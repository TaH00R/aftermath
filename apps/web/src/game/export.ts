// One session as a file, for the player or for the pilot (docs/evaluation/protocol.md, 3.6). Everything in it is listed
// here by name, so nothing else can slip in: no session id, no access setting but the view, no times.
import type { Scenario } from "@aftermath/contracts";
import { evaluateObjectives, moduleFor, replay, type DirectorResult } from "@aftermath/simulation";
import { content, scenarioById } from "../content.js";
import { directorFor, learnerOf, mainBranch, type Session } from "./session.js";

/** adaptive: the director recommends. static: the authored order, whatever the evidence. null: not a pilot session. */
export type PilotVersion = "adaptive" | "static" | null;
/** `?pilot=adaptive` or `?pilot=static` in the address, for the facilitator's link. */
export const pilotVersion = (search = typeof location === "undefined" ? "" : location.search): PilotVersion => {
  const asked = new URLSearchParams(search).get("pilot");
  return asked === "adaptive" || asked === "static" ? asked : null;
};

/** Both versions of the pilot offer at most this many activities for a crisis. */
const PILOT_CAP = 3;
/** What the review recommends in a pilot session: the director's choice or the authored order, and in both nothing past the cap. */
export function forPilot(d: DirectorResult, s: Session, scenario: Scenario, version: "adaptive" | "static"): DirectorResult {
  const seen = learnerOf(s).exposures;
  const used = (id: string): boolean => (seen[id] ?? 0) > 0 || s.skipped.includes(id);
  if (scenario.interventionIds.filter(used).length >= PILOT_CAP) return { ...d, recommended: null, proceed: false };
  return version === "adaptive" ? d : { ...d, proceed: false, recommended: scenario.interventionIds.find((id) => !used(id)) ?? null };
}

export function exportSession(s: Session, code: string, pilot: PilotVersion): object {
  const learner = learnerOf(s);
  return {
    format: "aftermath-session",
    formatVersion: 1,
    code,
    version: pilot ?? "adaptive",
    view: s.prefs.renderer,
    researchConsent: s.consent === true,
    attempts: s.attempts.map((a) => {
      const scenario = scenarioById(a.scenarioId);
      const { actions } = mainBranch(a);
      const { state } = replay(moduleFor(scenario), scenario, actions);
      return { scenarioId: a.scenarioId, n: a.n, assisted: a.hinted || a.n > 1, status: state.status, actions, objectives: evaluateObjectives(moduleFor(scenario), scenario, state).map((o) => ({ id: o.id, met: o.met, actual: o.actual })) };
    }),
    answers: Object.values(s.answers).map(({ assessmentId, answer, correct, assisted }) => ({ assessmentId, answer, correct, assisted })),
    activities: { done: Object.keys(learner.exposures), skipped: s.skipped },
    evidence: s.observations,
    estimates: content.scenarios
      .filter((x) => !x.variantOf && (learner.hypotheses[x.id]?.evidence.length ?? 0) > 0)
      .map((x) => {
        const d = directorFor(s, x);
        return { scenarioId: x.id, abstained: d.diagnosis.abstain, explanations: d.diagnosis.ranked, recommended: d.recommended };
      }),
  };
}

/** A random code, made from nothing about the person. */
export function newCode(): string {
  const letters = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => letters[b % letters.length]).join("");
}

export function download(name: string, data: object): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
