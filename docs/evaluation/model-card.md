# Model card: the AFTERMATH learner model

Status on 25 December 2026: the parameters of this model are authored. Nobody has fitted them to data. No data from learners exist. The only evaluation is the synthetic engineering evaluation in [synthetic.md](synthetic.md), which says nothing about people.

## What the model is

The learner model is a small set of probability rules in plain code. It is not a neural network and it is not a language model. It learns nothing from one learner about another, and the model code makes no network call.

It has three parts.

1. **A mastery estimate for each concept.** This is Bayesian knowledge tracing. Each concept has four authored numbers: the prior, slip, guess and transit. An answer moves the estimate up or down by Bayes' rule, and then the transit step is applied. An answer given after help is weaker evidence: for that answer the guess value is raised halfway to 1.
2. **An explanation estimate for the Harvest crisis.** The model holds a probability for each authored explanation of what the learner did: sound reasoning, three misconceptions, unclear instructions, interaction friction, and "something else". Each piece of evidence has an authored table that gives the probability of each outcome under each explanation. The model applies Bayes' rule. Missing evidence changes nothing.
3. **A director.** It gives each authored intervention a score: the expected information gain, plus a weight times the relevance, minus a weight times the burden. It recommends the eligible intervention with the highest score, or nothing. An intervention is not eligible in four situations: the learner has completed it or skipped it; it has no form for the chosen view; a prerequisite concept has evidence of weak mastery; or the cap on probes is reached.

The model abstains when the evidence is thin. It names an explanation only when the leading one passes an authored probability threshold and leads the second by an authored margin. It also needs more than one piece of evidence, and it never names "something else".

The code is in `packages/simulation/src/intelligence/`. The same functions run in the game and in the evaluation.

## Inputs

The model reads evidence items and nothing else. Each item is produced by the engine's own evidence functions.

| Evidence | Where it comes from | What it moves |
| --- | --- | --- |
| The pattern of the water plan and where the compost went | The committed plan of a finished season, classified by fixed rules | Explanation estimate. For some outcomes, mastery as well. |
| Whether the prediction was accurate, too high or too low | A prediction, if the learner made one | Explanation estimate and mastery |
| The answer to "what made it hard", if given | An optional question after the season | Explanation estimate only |
| An answer to a question | Checked against the authored rubric by fixed rules | Mastery. For a probe, the explanation estimate as well. |
| The option chosen in a lab, before the lab shows its result | A lab | Mastery and the explanation estimate |
| Whether help was used before an answer or during a season | Flags on the evidence item | Mastery only |
| Which interventions the learner has completed or skipped | The session | What the director can offer |

The director also reads one access setting, the chosen view. It uses it for one purpose: it does not offer an intervention that has no form for that view. The setting never changes a mastery estimate or an explanation estimate. The synthetic evaluation checks that the ranking is the same in both views for every authored case.

## Outputs

- For each concept: a mastery probability, the number of answers, how many were independent and how many were assisted, and the history of changes.
- For the crisis: a probability for each explanation, the leading one and the second, whether the model abstains, and the reason in plain words.
- For each intervention: the score and its three parts, whether it is eligible, and the reason when it is not.
- One recommendation, or none.

Every output is an estimate. The design requires the game to show the evidence, the other explanations and the uncertainty with it, and to let the learner disagree or skip.

## Parameters

All parameters are authored design choices. None is an estimate from data.

| Parameter | Where it is |
| --- | --- |
| Prior, slip, guess and transit of each concept | `content/concepts/fields.json` |
| The explanations, their priors, the two abstention thresholds and the cap on probes | `content/scenarios/harvest.json` |
| The likelihood tables of the crisis signals, and which outcomes count as correct for a concept | `content/scenarios/harvest.json` |
| The likelihood table, the burden and the addressed explanations of each intervention | `content/interventions/fields.json` |
| The answer rule of each question | `content/assessments/fields.json` |
| The relevance weight, the burden weight and the prerequisite threshold of the director | Constants in `director.ts` |
| The guess boost for assisted answers and the bounds of a mastery estimate | Constants in `bkt.ts` |
| The rule that more than one piece of evidence is needed | A constant in `hypotheses.ts` |
| The tolerances that classify a plan as equal, proportional, above demand or below the total | Constants in `packages/simulation/src/harvest.ts` |

The values in force at the last run of the evaluation are printed in [synthetic.md](synthetic.md), in the section "The model under test". The sensitivity section of that report shows how the synthetic results move when the values move.

## Intended use

- Inside the Harvest crisis of AFTERMATH, for one learner at a time.
- To choose the next activity to offer. The design lets the learner skip it or choose another.
- To show the learner a cautious explanation of why a step may have been hard, with the evidence and with the other explanations.
- To show the learner what they have demonstrated so far.

## Uses that are out of scope

Do not use the model, or any number it produces, for these purposes:

- To grade a learner, or to rank or compare learners.
- To decide about placement, admission, employment, access to a service or access to an accommodation.
- To detect or suggest a disability, a learning difficulty or a health condition.
- To report on a learner to a teacher, an employer or any third party without the learner's consent and without a real evaluation.
- As a measurement of knowledge. A mastery probability here is the output of authored numbers on a few answers.
- For another scenario, subject or language. Each one needs its own authored tables and its own evaluation.
- To support a claim that the game improves learning.

## Evidence the model never uses

The model never uses any of the following, as evidence of mastery or as evidence for an explanation:

- Disability, health or any diagnosis.
- Speed: the time to answer, the time on a task or the length of a session.
- Clicks, key presses, pointer movement or the number of actions.
- Assistive technology.
- Access settings: view, contrast, motion, focus, patient mode, text size, spacing, font, captions or read aloud.
- Language preference.
- Age, gender, location, device or network.

This is a property of the code. The evidence item (`Observation` in `packages/contracts/src/learner.ts`) has no field for any of these. Mastery and the explanation estimate are computed from evidence items only. A skipped question, a skipped prediction, a skipped activity and an unfinished season produce no evidence item, so they are never counted as a failure. Known limits lists one exception: a season that was run with no compost.

One access setting reaches the director, as the Inputs section says. It filters what can be offered. It is not evidence.

## Known limits

The first group comes from how the model is built.

- **Authored, not fitted.** The numbers are informed guesses by the authors of the content. They can be wrong about real learners in ways that no synthetic test can show.
- **One explanation, fixed for the crisis.** The model assumes that exactly one explanation is true and that it does not change. A learner can hold two ideas at once, can change their mind, or can have a reason that is not on the list.
- **"Something else" is a remainder.** The model never names it. A learner whose reason is not on the list gets an abstention at best, and at worst the name of another explanation.
- **One crisis.** This card and the synthetic evaluation cover the Harvest crisis only. A crisis that is added later needs its own tables, its own authored cases and its own evaluation. The content is in English only.
- **Plans are classified by fixed tolerances.** For example, a plan in very small amounts counts as an equal split, because the tolerance for "equal" has a floor in litres.
- **An omission can count against a concept.** A season with no compost counts as incorrect evidence for the limiting factor concept. The model cannot tell "did not know" from "could not do it with the controls" in that evidence item.
- **A second attempt is treated as more evidence about the same fixed explanation.** The model has no notion that the learner changed between two attempts.
- **Evidence from the retry scenario is kept apart.** It does not change the explanation estimate of the crisis.

The second group was seen in the synthetic evaluation. The figures are in [synthetic.md](synthetic.md). They describe authored cases and simulated learners, not people.

- **Help does not reach the explanation estimate.** The assisted flag changes mastery only. A sound plan that was entered after help reads as sound reasoning with the same confidence as a plan made alone.
- **A wrong answer after a hint lowers mastery less than a wrong answer without a hint.** This follows from raising the guess value for every assisted answer, correct or not.
- **One answer moves mastery a long way.** With the authored numbers, the first answer changes the estimate by a large step. Do not read the estimate as a stable measurement.
- **Unclear instructions and interaction friction rest on the optional question.** The best single signal for these two explanations is that optional answer. Without it, the model has little to separate them from the other explanations. In the authored cases about unclear instructions the model mostly abstained.
- **The claims signals are optional and authored.** `harvest.claim` and `blackout.claim` record how well the readings a learner cited support the claims they made before the season or night. Several claims count as the weakest of them. Making no claim is not evidence, and the signal never moves mastery. The simulated study gives every simulated learner a claim, so its figures assume more evidence than a learner who skips the journal provides. Exchange has no such signal yet.
- **Some tables cannot separate some explanations.** Several signals have identical rows for a pair of explanations. "More water always helps" and "inputs add up" share rows in several tables.
- **Abstention depends on the thresholds.** In the sensitivity analysis, a change to the two thresholds changed the abstention decision more often than an equal change to any other parameter group.
- **With no evidence at all, the director still offers an intervention.** It acts as a first probe.

## How the model would be fitted and checked with consented data

None of this has been done. It needs data from people who agreed to that use, under a protocol such as [protocol.md](protocol.md). A pilot of 8 to 20 people is far too small for any of it.

1. **Data.** Evidence logs from consenting learners, stored under codes, with the limits on what is recorded that the protocol sets. Learners are split into a fitting group and a held-out group. The split is by learner, so that no learner is in both groups.
2. **Mastery parameters.** Fit the four numbers of each concept on the fitting group, by maximum likelihood or with a prior centred on the authored values. Keep guess plus slip below 1. On the held-out group, predict each next answer and report log loss and Brier score. Compare with simple baselines: the overall share of correct answers, the share of correct answers for each question, and the authored parameters. Report calibration by confidence bucket where the counts allow.
3. **Explanation tables.** This part needs a reference label for each learner. A person codes the learner's own words into one explanation or into "cannot tell", without seeing the model output. Two coders work on the same records and the agreement between them is reported. Estimate each likelihood row on the fitting group with smoothing towards the authored row. On the held-out group, report how often the coded explanation is ranked first and in the first two, the Brier score, the log loss and the abstention figures. Compare with the authored tables and with the priors alone.
4. **The list of explanations.** If coders often choose "cannot tell" or a reason that is not on the list, change the list before the tables.
5. **Thresholds.** Choose the two abstention thresholds on a part of the fitting group, for a stated limit on how often a wrong explanation may be named. Do not use the held-out group to choose them.
6. **The director.** Logs cannot show that a recommendation helps. That needs an experiment with random assignment to the adaptive version or to the fixed order, as in the protocol, with enough participants.
7. **Groups of learners.** Compare results across groups only where the sample allows, and only on attributes that learners chose to give. Never infer group membership.
8. **This card.** Until steps 1 to 3 are done and reported, this card continues to say that the parameters are authored.

## Provenance

- The model code and the content are in this repository. The content versions and fingerprints at the last run of the evaluation are in [synthetic.md](synthetic.md), in the section "How it was run".
- To repeat the evaluation, run `pnpm eval` and then `pnpm report` in `research/`.
- The mastery update follows Bayesian knowledge tracing (Corbett and Anderson, 1995), with the authored change for assisted answers described above.
- An AI coding assistant wrote this card from the source code and from the synthetic evaluation. The same assistant wrote the authored cases of that evaluation. A person should review the card before it is relied on.
