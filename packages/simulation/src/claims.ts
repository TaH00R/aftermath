// What a learner's readings say about a claim, and what they say about the flows of a crisis. Both look only at
// readings that were taken. Neither says what the season will do, or whether a claim is right.
import type { Cause, CauseTest, Scenario } from "@aftermath/contracts";
import { checkGrid, gridFlows } from "./grid.js";
import { objectsOf } from "./objects.js";
import { checkShop, isShopTest, shopFlows } from "./shop.js";
import type { BaseState } from "./types.js";

/** A measurement as it was written down: the engine's words, with the unit. */
export interface Measured {
  objectId: string;
  label: string;
  value: string;
}

export type Support = "guess" | "incomplete" | "unsupported" | "ambiguous" | "supported";

export interface Judgement {
  support: Support;
  /** The comparison the readings make, in words. Null until there is enough to compare. */
  finding: string | null;
  /** Measurements still needed before the claim can be checked. */
  missing: string[];
  /** Other causes that the same readings support just as well. */
  rivals: Cause[];
  /** Other causes that these readings neither support nor exclude. */
  open: Cause[];
}

export const numbers = (value: string): number[] => (value.replace(/,(?=\d{3})/g, "").match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

export interface CheckResult {
  holds: boolean | null;
  finding: string | null;
  missing: string[];
}

/** Try one cause against the readings. `holds` is null when a needed reading was not cited. */
function check(test: CauseTest, objectId: string, cited: readonly Measured[], scenario?: Scenario): CheckResult {
  const own = (label: string): Measured | undefined => [...cited].reverse().find((r) => r.objectId === objectId && r.label === label);
  const need = (...labels: string[]): string[] => labels.filter((l) => !own(l));
  const words = (r: Measured): string => `${r.label} is ${r.value}`;
  if (test.type === "compare") {
    const missing = need(test.left, test.right);
    if (missing.length) return { holds: null, finding: null, missing };
    const [l, r] = [own(test.left)!, own(test.right)!];
    const [a, b] = [numbers(l.value)[0], numbers(r.value)[0]];
    if (a === undefined || b === undefined) return { holds: null, finding: null, missing: [] };
    return { holds: test.op === "<" ? a < b : a > b, finding: `${words(l)} and ${words(r)}, so the first is ${a < b ? "smaller" : a > b ? "larger" : "the same"}.`, missing };
  }
  if (test.type === "parts") {
    const missing = need(test.label);
    if (missing.length) return { holds: null, finding: null, missing };
    const r = own(test.label)!;
    const [have, want] = numbers(r.value);
    if (have === undefined || want === undefined) return { holds: null, finding: null, missing: [] };
    return { holds: have < want, finding: `${words(r)}, so it has ${have < want ? "less than it needs" : "all it needs"}.`, missing };
  }
  if (test.type !== "lowest") return !scenario ? { holds: null, finding: null, missing: [] } : isShopTest(test.type) ? checkShop(test.type, objectId, cited, scenario) : checkGrid(test.type, objectId, cited, scenario);
  const others = [...new Map(cited.filter((r) => r.objectId !== objectId && r.label === test.label).map((r) => [r.objectId, r])).values()];
  const missing = [...need(test.label), ...(others.length ? [] : [`${test.label} of the others`])];
  if (missing.length) return { holds: null, finding: null, missing };
  const mine = own(test.label)!;
  const lowest = others.every((r) => numbers(mine.value)[0]! < numbers(r.value)[0]!);
  return { holds: lowest, finding: `${words(mine)}; the others you read have ${others.map((r) => r.value).join(" and ")}, so it does ${lowest ? "" : "not "}get the smallest share.`, missing };
}

/**
 * Judge a claim about one object by the readings cited for it. `causes` are all the causes that can be claimed for
 * that object, and `scenario` gives the givens that some tests need, such as a network or the days of a season. When the readings fit another cause just as well the answer is "ambiguous": they cannot decide.
 */
export function judgeClaim(causes: readonly Cause[], causeId: string, objectId: string, cited: readonly Measured[], scenario?: Scenario): Judgement {
  const none: Judgement = { support: "guess", finding: null, missing: [], rivals: [], open: [] };
  const cause = causes.find((c) => c.id === causeId);
  if (!cause?.test) return none;
  const own = check(cause.test, objectId, cited, scenario);
  const rest = causes.filter((c) => c.id !== causeId && c.test).map((c) => ({ c, holds: check(c.test!, objectId, cited, scenario).holds }));
  const rivals = rest.filter((x) => x.holds === true).map((x) => x.c);
  const open = rest.filter((x) => x.holds === null).map((x) => x.c);
  const support: Support = cited.length === 0 ? "guess" : own.holds === null ? "incomplete" : !own.holds ? "unsupported" : rivals.length ? "ambiguous" : "supported";
  return { support, finding: own.finding, missing: own.missing, rivals: support === "ambiguous" ? rivals : [], open: support === "supported" ? open : [] };
}

/** Outcomes of the claims signal, weakest first: several claims about one plan count as the weakest of them. */
export const CLAIM_OUTCOMES = ["guess", "unsupported", "ambiguous", "supported"] as const;
export type ClaimOutcome = (typeof CLAIM_OUTCOMES)[number];
export const claimSignalId = (scenario: Pick<Scenario, "kind">): string => `${scenario.kind}.claim`;

export function claimOutcome(supports: readonly Support[]): ClaimOutcome | null {
  const as = supports.map((s): ClaimOutcome => (s === "incomplete" ? "guess" : s));
  return CLAIM_OUTCOMES.find((o) => as.includes(o)) ?? null;
}

// ---------------------------------------------------------------- Basin: what flows where, and how it is known

export type Known = "observed" | "inferred" | "uncertain";
export interface Flow {
  id: string;
  what: string;
  from: string;
  to: string;
  known: Known;
  /** The amount in words, only as far as the readings give it. */
  amount: string | null;
  /** Why it is known, or what would make it known. */
  basis: string;
}

/** Where the harvest goes. Not an object of the engine: it has no measurements of its own. */
export const SETTLEMENT = "settlement";

/**
 * The flows of a crisis as the learner has established them. A reading counts only while it still matches the
 * object: change the plan and the flow is uncertain again until it is measured.
 */
export function flowsOf(scenario: Scenario, state: BaseState, readings: readonly Measured[]): Flow[] {
  const objects = objectsOf(scenario, state);
  const known = (objectId: string, label: string): string | null => {
    const now = objects.find((o) => o.id === objectId)?.facts.find((f) => f.label === label)?.value;
    return now !== undefined && readings.some((r) => r.objectId === objectId && r.label === label && r.value === now) ? now : null;
  };
  if (scenario.kind === "blackout") return gridFlows(scenario, state.status === "planning", known);
  if (scenario.kind === "exchange") return shopFlows(scenario, state.status === "planning", known);
  if (scenario.kind !== "harvest") return [];
  const fields = objects.filter((o) => o.kind === "field");
  const total = known("reservoir", "Allocated");
  return fields.flatMap((f): Flow[] => {
    const own = known(f.id, "Water allocated");
    const rest = fields.filter((x) => x.id !== f.id).map((x) => known(x.id, "Water allocated"));
    const byDifference = own === null && total !== null && rest.every((v) => v !== null);
    const nutrients = known(f.id, "Nutrients");
    const harvest = known(f.id, "Harvest");
    return [
      {
        id: `water/${f.id}`, what: "Water", from: "reservoir", to: f.id,
        known: own !== null ? "observed" : byDifference ? "inferred" : "uncertain",
        amount: own ?? (byDifference ? `${numbers(total)[0]! - rest.reduce((a, v) => a + numbers(v!)[0]!, 0)} L` : null),
        basis: own !== null ? `Read at ${f.label}.` : byDifference ? "Worked out: the reservoir's total less what the other terraces get." : `Read ${f.label} to know.`,
      },
      {
        id: `compost/${f.id}`, what: "Compost", from: "compost", to: f.id,
        known: nutrients !== null ? "inferred" : "uncertain", amount: null,
        basis: nutrients !== null ? `Compost counts towards its nutrients, which read ${nutrients}. How much of that is compost is not measured.` : `Read ${f.label} to know its nutrients.`,
      },
      {
        id: `harvest/${f.id}`, what: "Harvest", from: f.id, to: SETTLEMENT,
        known: harvest !== null ? "observed" : "uncertain", amount: harvest,
        basis: harvest !== null ? `Read at ${f.label}.` : state.status === "planning" ? "Nothing has grown yet." : `Read ${f.label} to know.`,
      },
    ];
  });
}
