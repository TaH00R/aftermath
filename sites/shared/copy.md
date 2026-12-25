# Copy deck

The words every site variation starts from. Change length and line breaks to suit your format.
Do not add claims, numbers, names or features that are not in this file or in `status.ts`.
If your format needs a line this deck does not have, write it in the same voice and list it in your
README so it can be checked.

Every number below was produced by the engine in `packages/simulation`. If you need another number,
get it from `@aftermath/showcase` at run time. Never type a result in by hand.

## Voice

Write the way a person explains their own project to a friend who is clever and busy.

- Second person, present tense, sentence case. Plain verbs.
- Say what a thing does, give the number, stop.
- Use the engine's quantities with their units: litres, units of compost, kg.
- "Aftermath" in running text. The logo may set it in capitals.
- Say "the game", "the model" or "the engine". The learner model is statistics, so describe what it
  does in plain words before using a term like "Bayesian".
- Accommodations are choices a person makes. Never describe them as fixes for a deficit.
- No exclamation marks. No em dashes. No rhetorical questions as headings.
- No sentence built as "it is not X, it is Y". No lists of three adjectives.
- Words to leave out: revolutionary, seamless, powerful, unlock, empower, journey, cutting-edge,
  AI-powered, next-generation, game-changing, reimagine, elevate, supercharge, immersive, intuitive.
- Do not compare Aftermath with other products. Nothing here has measured that.

## Opening

Name: Aftermath

Lines from the plan (use either, or neither):

- Rebuild the world. Rediscover your potential.
- One world. Different minds. Equal opportunities to learn.

Premise, short:

> A learning game about a city that has stopped working. You bring it back one crisis at a time, and
> when you get something wrong the game tries to find out why.

Premise, longer:

> The reservoir is low, the grid is dark and the market has run out of stock. Each crisis is a
> problem with real quantities in it: litres, kilowatts, prices. You look at what is there, say what
> you think will happen, decide, and watch the result. The city recovers as you show that you
> understand it.

Status line, shown near the top of every variation:

> Work in progress. The first crisis runs today. The rest is designed and not yet built.

Primary action: `Try the Harvest model` (moves to the instrument on the page).

There is no "Play" action. The playable game is not deployed, so no control may promise it.

## Harvest: the crisis you can try

Heading: Share 1,000 litres between three terraces

> Terrace A grows beans and needs 200 litres. Terrace B grows maize and needs 300. Lowland C grows
> rice and needs 500. The reservoir holds exactly 1,000.
>
> Terrace B is also short of nutrients. It has 15 units and needs 30, and there are 15 units of
> compost in the store.
>
> The settlement needs 1,800 kg to get through the season, and no crop may fail: every terrace has to
> reach at least 75% of its potential.

Prompt: Set the water and the compost, guess the harvest, then run the season.

Controls: `Run the season`, `Reset`.

After a run, show the engine's own sentences (`result.explanation`) and its own error message when
it rejects a plan (`result.error`). Do not rewrite them.

Three plans worth offering as one-tap examples. These are real results:

| Plan | Water (A, B, C) | Compost (A, B, C) | Harvest | What happens |
| --- | --- | --- | --- | --- |
| Equal shares | 333, 333, 334 | 0, 15, 0 | 1,668 kg | Two terraces get more than they can use, 166 litres run off and the rice goes short. |
| By need, no compost | 200, 300, 500 | 0, 0, 0 | 1,700 kg | Every field has its water. Terrace B has half the nutrients it needs, so it grows half its maize. |
| By need, compost on B | 200, 300, 500 | 0, 15, 0 | 2,000 kg | Every field reaches its potential. Nothing runs off. |

Model note. This must sit next to the instrument, in full:

> This is a teaching model. A field's harvest is its potential multiplied by whichever is scarcer,
> water or nutrients. Water above what a field needs runs off. Rain, evaporation and soil are left
> out. A crop below 75% of its potential counts as failed, which is a rule of the game and not agronomy.
> It is not a forecast for a real farm.

Fingerprint line:

> Every run is deterministic. The code under the result is a fingerprint of the whole state. The same
> plan always gives the same one.

## Why: more than one explanation

Heading: A wrong answer has more than one possible cause

> Suppose someone shares the water equally and the rice fails. Maybe they think equal shares are the
> fair ones. Maybe they think more water always helps. Maybe the briefing was unclear, or the
> controls were hard to use, or they were unsure and picked something.
>
> Marking the answer wrong would treat all of those the same. Aftermath keeps each explanation open
> and weighs it against what it has seen.

> It starts out not knowing. After one observation it still holds back. It names a likely cause only
> when one explanation is clearly ahead, and it says so when none is.

The seven explanations. Use the labels and the plain sentences from the scenario
(`diagnoseDemo().hypotheses`): Sound reasoning, Equal shares seem fair, More water always helps,
Inputs add up, Unclear instructions, Interaction friction, Something else.

Boundary line. Keep it close to the instrument:

> It reasons about this task only. It does not rate anyone's ability, and it never infers a
> disability.

## Next step

Heading: Then it picks the step that would tell it the most

> There are seven things it can offer after Harvest: three short labs, a one-question check, two
> clearer ways to read or enter the same problem, and a worked example.
>
> It scores each by how much the result would narrow down the explanations, how much it bears on
> what you have not shown yet, and how much effort it asks of you. If your reasoning looks sound, it
> offers nothing and lets you carry on.

## What you have shown

Heading: What you have shown, one idea at a time

> Six ideas sit under Harvest: ratios, sharing by need, equal and need-based fairness, limiting
> factors, capped response, and stocks and flows.
>
> For each one the game keeps a running estimate that moves with every answer. A correct answer with
> help counts for less than one without. The estimate is shown as a coarse band because it is not
> precise enough for more.

Honesty line. Required wherever the estimate is shown:

> The numbers behind the estimate were written by hand. They have not been fitted to real learners,
> because no learners have used this yet.

Band names come from the code: No evidence yet, Still forming, Developing, Demonstrated.

## More than one way in

Heading: The same crisis, more than one way in

> Harvest is being built twice: as a 3D scene, and as structured text you can work through with a
> keyboard or a screen reader. Both send the same commands to the same engine, so the rules, the
> goal and the result are the same.
>
> You choose how you want to work before anything starts. You never have to say why.

Modes named in the design: standard, high contrast, focus, reduced motion, structured text, patient.
They combine. This part is in progress, and the copy must say so.

Controls on the site itself: `Show as text`, `Show the scene`, `Reduce motion`, `Skip to content`.

## The city

- Fields: Harvest. Water, nutrients and land. The engine is built. The playable version is in
  progress.
- Foundry: Blackout. A power grid of generators, substations and loads. Designed, not built.
- Exchange: a market with a budget, stock and prices. Designed, not built.
- Nexus: the last problem. Water, energy and budget are decided together, and there is more than one
  good answer. Designed, not built.

## Four tools

- Echo: go back to a decision, change it and compare what follows. The engine can already replay
  and fork a run. The screen for it is not built.
- Mirror: a private summary of what you have shown, tied to the evidence. No public score. Planned.
- Archive: the research companion. It explains why something was suggested, gives you choices and
  says when it is unsure. It is not a chatbot, and the game does not need one. Planned.
- Nexus: a new problem with different numbers in a different setting, to see whether an idea
  travels. Planned.

## What is built

Render `STATUS` from `status.ts` as written, with `STATE_LABEL` and `STATE_SYMBOL`. Do not reword
it, reorder it to flatter the project, or hide the planned items.

## What this is not

- No learner has used Aftermath yet. Nothing here shows that it helps anyone learn.
- The simulations are teaching models with stated simplifications.
- The learning model's parameters were authored, not measured.
- The accessibility target is WCAG 2.2 AA. There has been no audit and no test with assistive
  technology, so no conformance is claimed.

## Footer

- Made for ConstructEd 2026.
- Built with substantial help from AI coding tools.
- The core game runs without any paid service or language model.
- A link to the variation's credits and licences.

Leave out: author names, contact details, a repository link, social links, partner or sponsor
logos, testimonials, user counts, awards. None of these exist yet. The integrator adds the real ones.
