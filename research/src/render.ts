/**
 * The report as markdown, from the results of `pnpm eval`. Every number in it is read from the results:
 * nothing is typed by hand, and test/report.test.ts checks that the committed report is this function's output.
 */
import { AMBIGUOUS } from "./cases.js";
import type { Results } from "./evaluate.js";
import { countBy, type Tally } from "./metrics.js";

const CATEGORY: Record<string, string> = {
  "equal-fair": "The idea that equal shares are fair whatever the needs",
  "more-water": "The idea that more water always improves growth",
  additive: "The idea that plenty of one input makes up for too little of another",
  sound: "Sound reasoning: any shortfall is a slip or a deliberate choice",
  unclear: "Unclear instructions: the imagined learner misread the briefing or a prompt",
  friction: "Interaction friction: the controls got in the way",
  ambiguous: "Evidence that fits two or more explanations, or none",
  missing: "Missing data: no prediction, no feedback, an unfinished season or no season",
  assisted: "Help was used: help in a season, a second try, a hint or a worked example",
};
const GROUP: Record<string, string> = {
  priors: "The prior probability of each explanation",
  likelihoods: "Each row of each likelihood table",
  thresholds: "The two abstention thresholds",
  weights: "The relevance and burden weights of the director",
  bkt: "Prior, slip, guess and transit of each concept",
};

const CASES = "synthetic: authored cases";
const SIM = "synthetic: simulated learners, self-consistency only";
const TABLES = "synthetic: read from the authored likelihood tables";
const PLANS = "synthetic: seeded random plans";
const PARAMS = "authored parameters used by the synthetic evaluation, not results";

const int = (n: number) => n.toLocaleString("en-US");
const dec = (x: number | null, d = 3) => (x === null ? "not shown" : x.toFixed(d));
const pct = (x: number | null, d = 0) => (x === null ? "not shown" : `${(100 * x).toFixed(d)}%`);
const of = (x: Tally, d = 0) => (x.n ? `${int(x.k)} of ${int(x.n)} (${pct(x.rate, d)})` : "no such cases");
const code = (x: string) => `\`${x}\``;
const bullets = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");
const versions = (o: Record<string, number>) => Object.entries(o).map(([id, v]) => `${id} v${v}`).join(", ");

export function render(r: Results): string {
  const { meta, signals, authored: a, simulated: s, sensitivity: sens, engineering: e, timing: t } = r;
  const all = a.overall;
  const hyp = meta.model.hypotheses;
  const name = (id: string) => hyp.find((h) => h.id === id)?.label ?? id;
  const never = hyp.find((h) => h.kind === "uncertain")?.label ?? "none of the explanations";
  const offer = (id: string | null) => (id ? code(id) : "nothing");

  let tables = 0;
  const table = (source: string, title: string, head: string[], rows: (string | number)[][]) => {
    if (!source.includes("synthetic")) throw new Error(`the table "${title}" does not say that it is synthetic`);
    return [`**Table ${++tables} (${source}).** ${title}`, "", `| ${head.join(" | ")} |`, `|${head.map(() => " --- ").join("|")}|`, ...rows.map((row) => `| ${row.join(" | ")} |`)].join("\n");
  };

  const last = s.byEvidence.at(-1)!;
  const sizes = meta.perturbation.levels;
  const widest = Math.max(...sizes);
  const most = (key: "leading" | "abstain" | "recommendation") => sens.rows.filter((x) => x.level === widest).sort((x, y) => y[key].rate! - x[key].rate!)[0]!;
  const d = a.director;
  const b = a.baseline;
  const disagreed = a.cases.filter((c) => (c.truth === AMBIGUOUS ? !c.abstain : c.leading?.id !== c.truth));
  const lead = (c: (typeof a.cases)[number]) => (c.leading ? `${name(c.leading.id)} (${dec(c.leading.p, 2)})` : "nothing");
  const bkt = sens.bkt;
  const path = (p: readonly number[]) => p.map((x) => dec(x)).join(", ");
  const end = (sequence: string, setting = "authored") => bkt.rows.find((x) => x.sequence === sequence && x.setting === setting)!.p.at(-1)!;
  const weakest = a.byCategory.filter((c) => c.top1.n).sort((x, y) => x.top1.rate! - y.top1.rate!)[0]!;
  const unnamed = s.byTruth.find((x) => x.evidence === s.crisisSignals)!.rows.filter((x) => x.namedRight.k === 0).map((x) => name(x.truth));
  const blind = signals.signals.filter((x) => x.identicalRows.length);
  const empty = a.cases.filter((c) => c.evidence.length === 0);
  const perCategory = Object.values(a.counts.byCategory);
  type Row = (typeof a.cases)[number];
  /** The cases in which the director had this evidence when it made its first offer. */
  const told = (evidence: string) => a.cases.filter((c) => c.evidence.slice(0, c.evidenceAtOffer).includes(evidence));
  const firstOffers = (cs: readonly Row[]) => Object.entries(countBy(cs, (c) => c.director.first ?? "nothing")).map(([id, n]) => `${id === "nothing" ? id : code(id)} (${n})`).join(", ") || "not applicable";
  const constant = [...a.constantFirstOffer].sort((x, y) => y.relevant.k - x.relevant.k)[0]!;
  const unclear = told("self.clarity:instructions-unclear");
  const hard = told("self.clarity:controls-hard");

  const parts = [
    "# Synthetic engineering evaluation of the learner model",
    `**${meta.kind}**`,
    `This file is generated. Run ${code("pnpm eval")} and then ${code("pnpm report")} in ${code("research/")} to write it again from ${code("research/results/synthetic-eval.json")}. Every number below is read from that file. Do not edit this file by hand.`,

    "## What this is",
    "This report checks the software that estimates why a learner is stuck in the Harvest crisis and that chooses the next activity. The software ran on synthetic input only:",
    bullets([
      `${int(a.counts.cases)} authored cases. Each case is a short story about what an imagined learner did, with the explanation that the author of the case intended.`,
      `${int(s.learners)} simulated learners. A program samples them from the model's own probability tables.`,
      `${int(e.plans)} random plans from a seeded generator. They test the game engine.`,
    ]),
    "The report answers engineering questions. Does the code give the same result each time? Does the model abstain when an authored case is ambiguous? How far do the results move when an authored parameter moves?",

    "## What this is not",
    bullets([
      "No learner took part. No person played the game for this report.",
      "The numbers say nothing about people. They do not show that the model reads a real learner correctly. They do not show that the game teaches anything.",
      "The parameters of the model are authored. Nobody fitted them to data, and this report does not confirm them.",
      "The authored cases are not observations. An AI coding assistant wrote them for this evaluation after it had read the model's tables. The cases can agree with the model more than real behaviour would.",
      "The simulated learners are sampled from the same tables that the model uses. Their results show only that the code agrees with its own assumptions.",
      `A possible pilot with people is described in [protocol.md](protocol.md). Its status today: no participants recruited and no human results. The model itself is described in [model-card.md](model-card.md).`,
    ]),

    "## Headline numbers (all synthetic)",
    table("synthetic: every row names its source", "The main results. No row describes a person.", ["Measure", "Value", "Synthetic source"], [
      ["Authored explanation ranked first", of(all.top1), "Authored cases"],
      ["Authored explanation ranked first or second", of(all.top2), "Authored cases"],
      ["Abstained when the case is authored as ambiguous", of(all.whenAmbiguous), "Authored cases"],
      ["Abstained when the case has one authored explanation", of(all.whenKnown), "Authored cases"],
      ["Named an explanation other than the authored one", of(all.namedWrong), "Authored cases"],
      ["Brier score of the model, and of the authored priors alone", `${dec(all.brier)} and ${dec(a.reference.prior.brier)}`, "Authored cases"],
      ["Log loss of the model, and of the authored priors alone", `${dec(all.logLoss)} and ${dec(a.reference.prior.logLoss)}`, "Authored cases"],
      ["First offer addresses the case: director, and fixed order", `${of(d.firstRelevant)}, and ${of(b.firstRelevant)}`, "Authored cases"],
      ["Nothing offered when the authored explanation is sound reasoning: director, and fixed order", `${of(d.nothingWhenSound)}, and ${of(b.nothingWhenSound)}`, "Authored cases"],
      [`True explanation ranked first after all ${last.evidence} signals`, of(last.top1, 1), "Simulated learners"],
      [`Another explanation named after all ${last.evidence} signals`, of(last.namedWrong, 1), "Simulated learners"],
      [`Leading explanation changed when the likelihood tables moved by up to ${pct(widest)}`, of(sens.rows.find((x) => x.group === "likelihoods" && x.level === widest)!.leading, 1), "Authored cases with perturbed parameters"],
      ["Plans that replayed to the same hashes twice", `${int(e.replayedTwiceSameHashes)} of ${int(e.plans)}`, "Seeded random plans"],
      ["Invalid actions that the engine refused", `${int(e.invalidRejected)} of ${int(e.invalidTried)}`, "Seeded random plans"],
      ["States changed by an invalid action", `${int(e.statesChangedByInvalid)} of ${int(e.statesProbed)}`, "Seeded random plans"],
    ]),

    "## How it was run",
    table("run settings of the synthetic evaluation", "Settings and versions.", ["Item", "Value"], [
      ["Commands", `${code("pnpm eval")}, then ${code("pnpm report")}, both in ${code("research/")}`],
      ["Seed", String(meta.seed)],
      ["Node.js", meta.node],
      ["Content fingerprint", code(meta.content.fingerprint)],
      ["Scenario versions", versions(meta.content.scenarios)],
      ["Concept versions", versions(meta.content.concepts)],
      ["Intervention versions", versions(meta.content.interventions)],
      ["Assessment versions", versions(meta.content.assessments)],
      ["Authored cases", `${int(meta.cases.total)}, fingerprint ${code(meta.cases.fingerprint)}`],
      ["Simulated learners", int(meta.sizes.learners)],
      ["Perturbed parameter sets", `${int(meta.sizes.replicates)} for each parameter group and size`],
      ["Seeded random plans", `${int(meta.sizes.plansPerScenario)} for each scenario`],
      ["Results fingerprint", code(r.fingerprint)],
    ]),
    "The evaluation is deterministic. The results fingerprint covers every part of the results file except the timing block. A second run with the same content, cases and seed must give the same fingerprint.",

    "## The model under test",
    `The model keeps a probability for each of ${hyp.length} authored explanations of what a learner did in the ${code(meta.model.crisis)} crisis. Each explanation has an authored prior. Each signal has an authored table that gives the probability of each outcome under each explanation. The model applies Bayes' rule to the evidence it has. Missing evidence changes nothing.`,
    table(PARAMS, "The explanations and their authored priors.", ["Explanation", "Id", "Kind", "Authored prior"], hyp.map((h) => [h.label, code(h.id), h.kind, dec(h.prior, 2)])),
    `The model names an explanation only when the leading one has a probability of at least ${dec(meta.model.abstainBelow, 2)} and leads the second by at least ${dec(meta.model.minMargin, 2)}. It also needs more than one piece of evidence, and it never names "${never}". In every other situation it abstains.`,
    `The director gives each intervention a score: its expected information gain, plus ${meta.model.weights.relevance} times its relevance, minus ${meta.model.weights.burden} times its burden. It recommends the eligible intervention with the highest score. It recommends nothing when the model names sound reasoning, or when no score is above zero.`,
    table(PARAMS, "The interventions in their authored order. The fixed order offers them in this order, whatever the evidence says.", ["Intervention", "Kind", "Explanations it addresses", "Burden"], meta.model.interventions.map((i) => [code(i.id), i.kind, i.addresses.map(name).join(", ") || "none", dec(i.burden, 2)])),

    "## Study 1: authored cases (synthetic)",
    `All numbers in this section come from the ${int(a.counts.cases)} authored cases. They are synthetic.`,
    "An authored case is a short story about what an imagined learner did. The case lists the actions in order. The engine replays the actions, and the engine's own evidence functions turn the result into evidence. The case also gives the explanation that its author intended, or it says that the evidence is ambiguous. For an ambiguous case, the right behaviour is to abstain.",
    "An AI coding assistant wrote the cases from the scenario text, one at a time. They are not sampled from the model's tables. No teacher or researcher has reviewed them. The cases were fixed before the first run of this evaluation. No case was changed or removed after its result was seen.",
    table(CASES, "The cases by category.", ["Category", "What the cases describe", "Cases", "With one authored explanation", "Authored as ambiguous"], [
      ...a.byCategory.map((c) => [c.category, CATEGORY[c.category] ?? "", c.n, c.whenKnown.n, c.whenAmbiguous.n]),
      ["All", "", all.n, all.whenKnown.n, all.whenAmbiguous.n],
    ]),
    `The engine derived ${int(a.counts.distinctEvidencePatterns)} different lists of evidence from the ${int(a.counts.cases)} synthetic cases. ${int(a.counts.noEvidence)} synthetic cases produced no evidence at all.`,

    "### Leading explanation",
    "This table uses the synthetic cases that have one authored explanation. Abstention plays no part in it. The Brier score runs from 0 (best) to 2 (worst). The log loss is in nats, and lower is better.",
    table(CASES, "How often the model ranked the authored explanation first, and first or second.", ["Category", "Cases scored", "Ranked first", "Ranked first or second", "Brier score", "Log loss"], [
      ...a.byCategory.filter((c) => c.top1.n).map((c) => [c.category, c.top1.n, of(c.top1), of(c.top2), dec(c.brier), dec(c.logLoss)]),
      ["All", all.top1.n, of(all.top1), of(all.top2), dec(all.brier), dec(all.logLoss)],
      ["Reference: the authored priors alone, with no evidence", a.reference.prior.top1.n, of(a.reference.prior.top1), "", dec(a.reference.prior.brier), dec(a.reference.prior.logLoss)],
      ["Reference: the same probability for each explanation", a.reference.uniform.top1.n, "all tied", "", dec(a.reference.uniform.brier), dec(a.reference.uniform.logLoss)],
    ]),

    "### Abstention",
    table(CASES, "What the model did, split by what the case called for.", ["Category", "Abstained when it should: the case is authored as ambiguous", "Abstained when it should not: the case has one authored explanation", "Named the authored explanation", "Named another explanation"], [
      ...a.byCategory.map((c) => [c.category, of(c.whenAmbiguous), of(c.whenKnown), of(c.namedRight), of(c.namedWrong)]),
      ["All", of(all.whenAmbiguous), of(all.whenKnown), of(all.namedRight), of(all.namedWrong)],
    ]),
    `In the synthetic cases with one authored explanation, the model named an explanation ${int(all.rightWhenNamed.n)} times. The named explanation was the authored one in ${of(all.rightWhenNamed)}.`,

    "### Cases where the model and the author disagree",
    table(CASES, "Cases where the model's first explanation is not the authored one, and cases authored as ambiguous in which the model named an explanation.", ["Case", "What the imagined learner did", "Authored explanation", "Model ranked first (probability)", "Model abstained"], disagreed.map((c) => [c.id, c.story, name(c.truth), lead(c), c.abstain ? "yes" : "no"])),

    "### Calibration",
    `The counts are small, so this table is a rough check only. A bucket with fewer than ${a.calibrationMinCount} synthetic cases shows its count and nothing else.`,
    table(CASES, "Leading probability against how often the leading explanation was the authored one, for cases with one authored explanation.", ["Leading probability", "Cases", "Mean leading probability", "Leading explanation was the authored one"], a.calibration.map((x) => [`${dec(x.lo, 2)} to ${dec(x.hi, 2)}`, x.n, dec(x.confidence, 2), pct(x.accuracy)])),

    "### Director against the fixed order",
    "The director was asked at the first point where the game would ask it: after the evidence from the crisis and before any intervention in the story. The fixed order is the engine's `fixedBaseline`: the interventions in their authored order, whatever the evidence says.",
    `An offer addresses a case when the content links that intervention to an explanation that the case lists as a good next step. A case authored as ambiguous lists the explanations that a good next step would test. ${int(d.firstRelevant.n)} of the ${int(a.counts.cases)} synthetic cases list a next step. A case authored as sound reasoning lists none, because the right behaviour is to offer nothing.`,
    "To count offers, the evaluation completed each offered intervention and asked again. The imagined learner answered as in the story when the story covers that intervention. Otherwise the answer was the correct one, or the neutral one for a self-report.",
    table(CASES, "The director and the fixed order on the same cases. The median, the mean and the largest count leave out the cases in the row after them.", ["Measure", "Director", "Fixed order"], [
      ["First offer addresses the case", of(d.firstRelevant), of(b.firstRelevant)],
      ["First offer is nothing, although the case lists a next step", of(d.firstNothing), of(b.firstNothing)],
      ["Offers until one addresses the case: median", dec(d.steps.median, 1), dec(b.steps.median, 1)],
      ["Offers until one addresses the case: mean", dec(d.steps.mean, 2), dec(b.steps.mean, 2)],
      ["Offers until one addresses the case: largest", dec(d.steps.max, 0), dec(b.steps.max, 0)],
      ["Stopped offering before any offer addressed the case", `${d.steps.never} of ${d.steps.n}`, `${b.steps.never} of ${b.steps.n}`],
      ["Offered nothing when the authored explanation is sound reasoning", of(d.nothingWhenSound), of(b.nothingWhenSound)],
    ]),
    table(CASES, "Reference with no model: the same intervention offered first in every case. The fixed order always starts with the first row.", ["Intervention offered first in every case", "First offer addresses the case"], a.constantFirstOffer.map((x) => [code(x.id), of(x.relevant)])),
    table(CASES, "First offers that address the case, by category.", ["Category", "Cases that list a next step", "Director", "Fixed order"], a.byCategory.filter((c) => c.directorFirstRelevant.n).map((c) => [c.category, c.directorFirstRelevant.n, of(c.directorFirstRelevant), of(c.baselineFirstRelevant)])),
    table(CASES, "What was offered first, over all cases.", ["First offer", "Director", "Fixed order"], [...meta.model.interventions.map((i) => i.id), null].map((id) => [offer(id), d.offered[id ?? "nothing"] ?? 0, b.offered[id ?? "nothing"] ?? 0])),

    "### Assisted evidence",
    "Evidence is assisted when help was used: help during a season, a second try at the same numbers, a hint before an answer, or a worked example before its check question. This table compares each synthetic case that holds assisted evidence with the same evidence after the assisted flag is cleared. The last three rows count one comparison for each concept that has evidence in each of these cases.",
    table(CASES, "The effect of the assisted flag.", ["Measure", "Count"], [
      ["Cases that hold assisted evidence", a.assisted.cases],
      ["Same explanation estimate with the flag cleared", `${a.assisted.posteriorSame} of ${a.assisted.cases}`],
      ["Same recommendation at the end of the case with the flag cleared", `${a.assisted.recommendationSame} of ${a.assisted.cases}`],
      ["Concept mastery lower with the flag than without it", a.assisted.masteryLower],
      ["Concept mastery the same", a.assisted.masterySame],
      ["Concept mastery higher with the flag than without it", a.assisted.masteryHigher],
    ]),

    "## Study 2: simulated learners (synthetic, self-consistency only)",
    `All numbers in this section come from ${int(s.learners)} simulated learners. They are synthetic. This study is separate from study 1 and it measures one thing only: whether the inference code agrees with its own tables.`,
    `A program draws the true explanation of each simulated learner from the authored priors. It then draws each signal from the row of that explanation in the authored likelihood tables. The model infers the explanation from those signals with the same tables. A good score is therefore expected. It cannot show that the tables describe people. The random numbers come from the engine's ${code("mulberry32")} generator with seed ${meta.seed}.`,
    `The crisis itself has ${s.crisisSignals} signals. The other ${last.evidence - s.crisisSignals} come from the interventions, one each, in their authored order. No simulated learner is ambiguous, so every abstention in this study is an abstention when one explanation is true. The model never names "${never}", so it can never name the true explanation of a simulated learner in that group.`,
    table(SIM, "Results after each added signal. Each row holds every simulated learner.", ["Signals seen", "Signal added", "True explanation ranked first", "Ranked first or second", "Abstained", "Named the true explanation", "Named another explanation", "Right when it named one", "Brier score", "Log loss", "Mean leading probability", "Calibration error"],
      s.byEvidence.map((x) => [x.evidence, code(x.added), pct(x.top1.rate, 1), pct(x.top2.rate, 1), pct(x.abstained.rate, 1), pct(x.namedRight.rate, 1), pct(x.namedWrong.rate, 1), x.rightWhenNamed.n ? pct(x.rightWhenNamed.rate, 1) : "none named", dec(x.brier), dec(x.logLoss), dec(x.meanConfidence), dec(x.calibrationError)])),
    `The calibration error compares the leading probability with the share of simulated learners for whom the leading explanation is true. It is the mean gap over ${s.calibration.length} equal buckets, weighted by bucket size.`,
    table(SIM, `Results by true explanation after ${s.byTruth.map((x) => x.evidence).join(", ")} signals. For the rest of each group the model abstained.`, ["True explanation", "Simulated learners", ...s.byTruth.flatMap((x) => [`Named it, after ${x.evidence}`, `Named another, after ${x.evidence}`])],
      hyp.map((h) => [h.label, int(s.truthCounts[h.id] ?? 0), ...s.byTruth.flatMap((x) => {
        const row = x.rows.find((y) => y.truth === h.id)!;
        return [pct(row.namedRight.rate, 1), pct(row.namedWrong.rate, 1)];
      })])),
    table(SIM, "Leading probability against how often the leading explanation was the true one, pooled over every row of the first table of this study. Each simulated learner appears once for each number of signals.", ["Leading probability", "Simulated learner and signal count pairs", "Mean leading probability", "Leading explanation was the true one"],
      s.calibration.filter((x) => x.n).map((x) => [`${dec(x.lo, 1)} to ${dec(x.hi, 1)}`, int(x.n), dec(x.confidence), pct(x.accuracy, 1)])),

    "## Sensitivity (synthetic)",
    `All numbers in this section are synthetic. The first table scores the ${int(a.counts.cases)} authored cases again with perturbed parameters. The next two tables read the authored likelihood tables alone. The last table applies the mastery formula to fixed answer sequences.`,
    `Each parameter in a group is multiplied by 1 + size × u. The value u is drawn evenly between -1 and 1, separately for each parameter. Priors and likelihood rows are then scaled so that they sum to 1 again. Each group and size has ${int(meta.sizes.replicates)} perturbed parameter sets, and each set scores every synthetic case: ${int(sens.rows[0]!.leading.n)} pairs of a case and a parameter set. As in study 1, the explanation is read on the whole case and the recommendation at the first point where the director would be asked.`,
    table("synthetic: authored cases with perturbed parameters", "How often a result differs from the result with the authored parameters. The last column counts the cases that changed in at least one parameter set: leading explanation, abstention, first recommendation.", ["Parameter group", "What is perturbed", "Size", "Leading explanation changed", "Abstention changed", "First recommendation changed", "Cases that ever changed"],
      sens.rows.map((x) => [x.group, GROUP[x.group] ?? "", `up to ${pct(x.level)}`, pct(x.leading.rate, 1), pct(x.abstain.rate, 1), pct(x.recommendation.rate, 1), `${x.casesEver.leading}, ${x.casesEver.abstain}, ${x.casesEver.recommendation}`])),
    `The director keeps its two weights as constants in code. The evaluation varied them through a copy of the selection rule. At the authored weights the copy gave the engine's own recommendation in ${of(sens.selectionRuleMatchesEngine)} checks on the synthetic cases. The rule that more than one piece of evidence is needed is also a constant in code, and it was not perturbed.`,

    "### What each signal can tell apart",
    "The information gain is the expected drop in uncertainty about the explanation, in bits, when the signal is the first evidence. Two explanations with identical rows cannot be told apart by that signal at all.",
    table(TABLES, "Each signal: the crisis signals first, then one for each intervention.", ["Signal", "Outcomes", "Expected information gain as first evidence, in bits", "Explanations with identical rows"],
      signals.signals.map((x) => [code(x.signal), x.outcomes, dec(x.infoGainBits), x.identicalRows.map((pair) => pair.split(" = ").map(name).join(" and ")).join("; ") || "none"])),
    table(TABLES, "For each pair of explanations, the single signal that separates the pair best, weakest pair first. The distance is the total variation distance between the two rows: at 0 the signal cannot tell the pair apart, and at 1 it always can.", ["Explanation", "Explanation", "Best single signal", "Distance"], signals.pairs.map((x) => [name(x.a), name(x.b), code(x.bestSignal), dec(x.distance, 2)])),

    "### Mastery trajectories",
    `The mastery estimate is Bayesian knowledge tracing. This table follows the concept ${code(bkt.concept)}, whose authored parameters are prior ${bkt.authored.prior}, slip ${bkt.authored.slip}, guess ${bkt.authored.guess} and transit ${bkt.authored.transit}. Each other setting multiplies one parameter by ${meta.perturbation.bktScales.join(" or ")} and leaves the rest as authored. An answer with a hint is an assisted answer. The engine caps mastery a little below 1, which is why some sequences end at the same value. Appendix B has every setting.`,
    table("synthetic: fixed answer sequences, no learner", "Mastery at the start and after each answer, and the range of the final value over the settings.", ["Answer sequence", "Mastery with the authored parameters", "Lowest final mastery (setting)", "Highest final mastery (setting)"],
      [...new Set(bkt.rows.map((x) => x.sequence))].map((sequence) => {
        const rows = bkt.rows.filter((x) => x.sequence === sequence).sort((x, y) => x.p.at(-1)! - y.p.at(-1)!);
        const [lo, hi] = [rows[0]!, rows.at(-1)!];
        const flat = lo.p.at(-1) === hi.p.at(-1);
        return [sequence, path(bkt.rows.find((x) => x.sequence === sequence && x.setting === "authored")!.p), `${dec(lo.p.at(-1)!)} (${flat ? "every setting" : lo.setting})`, `${dec(hi.p.at(-1)!)} (${flat ? "every setting" : hi.setting})`];
      })),

    "## Engineering checks (synthetic)",
    `All numbers in this section are synthetic. A seeded generator made ${int(e.plans)} random valid plans, ${int(e.plansPerScenario)} for each of the scenarios ${e.scenarios.map(code).join(" and ")}. Together the plans hold ${int(e.actions)} actions. No plan comes from a learner. The last three rows use the evidence of the ${int(e.cases.logs)} authored cases.`,
    table(PLANS, "Determinism, rejection of invalid actions, and evidence that is sent more than once.", ["Check", "Result"], [
      ["A plan replayed twice gave the same hash after every action", `${int(e.replayedTwiceSameHashes)} of ${int(e.plans)} plans`],
      ["A season advanced in steps ended in the same state as a season run in one action", `${int(e.steppedSameAsRun)} of ${int(e.plans)} plans`],
      ["A fork had the state of its parent at the fork point", `${int(e.forkPrefixSameHash)} of ${int(e.plans)} plans`],
      ["A fork that then took the remaining actions of its parent ended in the final state of the parent", `${int(e.forkSameRemainderSameHash)} of ${int(e.plans)} plans`],
      ["Engine invariants broken: conservation of water and of compost, and value bounds", `${int(e.invariantViolations)} in ${int(e.statesChecked)} states`],
      ["Invalid actions that the engine refused", `${int(e.invalidRejected)} of ${int(e.invalidTried)}`],
      ["Invalid actions after which the engine returned the same state object", `${int(e.invalidSameStateObject)} of ${int(e.invalidTried)}`],
      ["States whose hash changed after the invalid actions", `${int(e.statesChangedByInvalid)} of ${int(e.statesProbed)}`],
      ["Runs whose evidence changed the learner state when it was sent a second time", `${int(e.runsChangedByResubmission)} of ${int(e.runsResubmitted)}`],
      ["Authored cases whose evidence changed nothing when it was sent a second time", `${int(e.cases.resubmissionChangedNothing)} of ${int(e.cases.logs)}`],
      ["Authored cases whose evidence, reversed and sent twice, gave the same learner state", `${int(e.cases.reorderedDuplicatedSameState)} of ${int(e.cases.logs)}`],
      ["Authored cases with the same ranking and recommendation in the structured view", `${int(e.cases.sameRecommendationInStructuredView)} of ${int(e.cases.logs)}`],
    ]),
    "The invalid actions were tried in up to three states of each plan: planned, in progress and complete. They include values that are not actions at all, unknown action types, unknown fields, amounts above the stock, negative and fractional amounts, and actions in the wrong phase.",
    table(PLANS, "Refusals by error code.", ["Error code", "Refusals"], Object.entries(e.rejectCodes).map(([id, n]) => [code(id), int(n)])),

    "## Timing (measured, differs between runs)",
    "This is the only part of the results that changes from run to run. It is kept apart from everything above. The figures are times of single function calls in Node.js on one machine. They are not frame rates, and they say nothing about how the game feels in a browser.",
    bullets([
      `Clock: ${code(t.method.clock)}.`,
      `Warm-up: ${int(t.method.warmupCalls)} calls before any measurement.`,
      `Samples: ${int(t.method.samples)}, each of ${int(t.method.callsPerSample)} calls.`,
      `Statistic: ${t.method.statistic}.`,
      `Plan used: ${t.method.plan}.`,
      `Note: ${t.method.note}.`,
      `Machine: the build machine. The operating system reports the CPU model as ${t.environment.cpu}, with ${t.environment.logicalCores} logical cores. Platform ${t.environment.platform}, Node.js ${t.environment.node}. The measurement uses one thread.`,
    ]),
    table("measured on synthetic input: one fixed plan, no learner", "Time for one call.", ["Function", "Median", "95th percentile"], Object.values(t.results).map((x) => [x.what, `${int(x.medianNs)} ns`, `${int(x.p95Ns)} ns`])),

    "## What to look at in the model (from synthetic input only)",
    "Each point below repeats numbers from the tables above. None of them is a finding about people.",
    bullets([
      `Lowest agreement. The model ranked the authored explanation first least often in the synthetic cases of the category "${weakest.category}": ${of(weakest.top1)}. It abstained in ${of(weakest.whenKnown)} of them.`,
      a.namedWrongly.length
        ? `Explanations that the author did not intend. The model named one in ${a.namedWrongly.length} synthetic cases: ${a.namedWrongly.map((x) => `${x.id} (authored: ${name(x.truth)}; named: ${name(x.named)} at ${dec(x.p, 2)})`).join("; ")}.`
        : "Explanations that the author did not intend. The model named none in the synthetic cases.",
      `Help and the explanation estimate. In ${a.assisted.posteriorSame} of ${a.assisted.cases} synthetic cases with assisted evidence, the explanation estimate was the same after the assisted flag was cleared. The explanation estimate does not read the flag. The mastery estimate does.`,
      `Hints and wrong answers. With the authored parameters, four incorrect answers in a fixed synthetic sequence end at a mastery of ${dec(end("four incorrect"))}. Four incorrect answers that each followed a hint end at ${dec(end("four incorrect with a hint"))}.`,
      `One answer moves mastery a long way. With the authored parameters, the first correct answer of a fixed synthetic sequence moves mastery from ${dec(bkt.authored.prior)} to ${dec(bkt.rows.find((x) => x.sequence === "four correct" && x.setting === "authored")!.p[1]!)}.`,
      `Signals that cannot separate some explanations. ${blind.length} of the ${signals.signals.length} authored signal tables have identical rows for at least one pair of explanations.`,
      `Explanations out of reach before any intervention. After the ${s.crisisSignals} signals of the crisis itself, the model named the true explanation for no simulated learner in these groups: ${unnamed.join(", ") || "none"}.`,
      `No evidence. In the ${empty.length} synthetic cases with no evidence at all, the first offer of the director was: ${firstOffers(empty)}.`,
      `The director against a constant first offer. The best single intervention to offer first in every synthetic case is ${code(constant.id)}, which addresses ${of(constant.relevant)} of the cases that list a next step. The first offer of the director addresses ${of(d.firstRelevant)}, and the first offer of the fixed order addresses ${of(b.firstRelevant)}.`,
      `What the imagined learner said, and the first offer. In ${unclear.length} synthetic cases the imagined learner said that the instructions were unclear, and the director knew it. Its first offer was: ${firstOffers(unclear)}. In ${hard.length} synthetic cases the imagined learner said that the controls were hard. The first offer was: ${firstOffers(hard)}.`,
      `Largest changes. At the largest perturbation size, up to ${pct(widest)}, the leading explanation changed most under perturbed ${most("leading").group} (${pct(most("leading").leading.rate, 1)} of the pairs of a synthetic case and a parameter set). The abstention decision changed most under perturbed ${most("abstain").group} (${pct(most("abstain").abstain.rate, 1)}), and the first recommendation under perturbed ${most("recommendation").group} (${pct(most("recommendation").recommendation.rate, 1)}).`,
    ]),

    "## Limitations",
    bullets([
      "**No people.** All input is synthetic. The results cannot show whether the model reads any real learner correctly.",
      "**The cases and the model share assumptions.** An AI coding assistant wrote the authored cases after it had read the scenario and the model's tables. A case about equal shares tends to show the pattern that the tables expect. A real learner with that idea can act in another way. The agreement figures are probably optimistic.",
      "**Nobody has reviewed the cases.** No teacher, researcher or learner has checked that the stories are realistic or that the authored explanations are right.",
      `**The case set is small and is not a sample.** A category holds ${Math.min(...perCategory)} to ${Math.max(...perCategory)} synthetic cases, so one case moves a rate by many points. The cases were chosen to cover situations. They do not show how often each situation occurs. No confidence interval is given, because there is no population behind the cases.`,
      "**One explanation for each case.** The model assumes that exactly one explanation is true and that it does not change during the crisis. The cases follow the same assumption. A real learner can hold two ideas at once, or can change their mind halfway.",
      "**To address a case is the content's own link.** An offer counts when the content links that intervention to the authored explanation. This shows that the director follows the link. It does not show that the intervention helps anybody.",
      "**The fixed order is a weak comparison.** It starts with the same intervention every time. It shows what no adaptation looks like. It is not a strong alternative design.",
      "**The simulated learners cannot disagree with the tables.** They are sampled from the tables that the model uses. Good calibration is expected there. It would also appear if every table were wrong about people.",
      "**The sensitivity analysis is local.** Each group of parameters is perturbed alone, by random amounts up to the stated size. Changes of structure are not tested: a missing explanation, a signal that means something else, or parameters that move together.",
      "**One crisis.** The evaluation covers the Harvest crisis and its retry. Nothing here covers another scenario.",
      "**Engine and model functions only.** The engineering checks do not cover the user interface, storage, a server or a browser. The timing is for single function calls on one machine.",
      "**Not measured here.** The project's evaluation plan also lists API isolation, renderer parity and frame rate. This report does not measure them. Its only parity check is that the director gives the same ranking in the structured view.",
    ]),

    "## Appendix A: every authored case (synthetic)",
    "The stories and the actions are in `research/cases/`. The engine derived the evidence from the actions of each synthetic case. The director made its first offer before the first intervention of the story, so the evidence has two columns: what the director had at that point, and what came later. The explanation is read on all of the evidence.",
    table(CASES, "Each case with its evidence and the result.", ["Case", "Authored explanation", "Evidence before the director's first offer", "Evidence after it", "Model ranked first (probability)", "Model abstained", "Director's first offer", "Offer addresses the case"],
      a.cases.map((c) => [c.id, name(c.truth), c.evidence.slice(0, c.evidenceAtOffer).map(code).join(", ") || "none", c.evidence.slice(c.evidenceAtOffer).map(code).join(", ") || "none", lead(c), c.abstain ? "yes" : "no", offer(c.director.first), c.director.relevant === null ? "no next step listed" : c.director.relevant ? "yes" : "no"])),

    "## Appendix B: every mastery trajectory (synthetic)",
    table("synthetic: fixed answer sequences, no learner", `Mastery of ${code(bkt.concept)} at the start and after each answer, for each setting.`, ["Answer sequence", "Setting", "Mastery"], bkt.rows.map((x) => [x.sequence, x.setting, path(x.p)])),
  ];

  const md = `${parts.join("\n\n")}\n`;
  if (/[\u2013\u2014]/.test(md)) throw new Error("the report contains an em dash or an en dash");
  return md;
}
