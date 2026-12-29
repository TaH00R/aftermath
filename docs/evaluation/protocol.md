# Evaluation protocol

Status on 25 December 2026, in plain words:

- No participants have been recruited.
- No person has taken part. There are no human results.
- No accessibility audit has been performed.
- No ethics committee has reviewed this plan.

This document is a plan. It was written before any data were collected. Nothing in it is a result.

If recruitment never happens, this protocol and the synthetic engineering results in [synthetic.md](synthetic.md) are the whole evaluation. That outcome is acceptable. No participant will be invented to fill the gap.

## 1. What exists today

- [synthetic.md](synthetic.md) is an engineering evaluation. Its input is synthetic: authored cases, simulated learners and seeded random plans. No person took part in it.
- [model-card.md](model-card.md) describes the learner model. The parameters of the model are authored. Nobody fitted them to data.
- The build log `PROGRESS.md` records automated checks that the developers ran, such as a scripted keyboard walk with an automated accessibility scan. Those checks are not an audit, and they are not human results.

## 2. Questions fixed in advance

The three questions come from `EVALUATION.md`. They are written here before any data exist.

1. Does adaptive experience improve conceptual/transfer performance?
2. Does equivalent presentation preserve learning opportunities?
3. Does inference prioritize plausible hypotheses and abstain appropriately?

The commit that adds this file to the repository is the dated record of these questions. The plan is not filed with an outside registry. The person responsible should file it with a public registry before the first session.

| Question | What the pilot measures | What a pilot of this size can say | What it cannot say |
| --- | --- | --- | --- |
| 1. Adaptive experience | Primary: the transfer score. Secondary: the change from the baseline items to the post items. | What happened to these participants, as raw counts with rough intervals. | That the adaptive version causes better learning. Anything about learners in general. |
| 2. Equivalent presentation | For each participant: the view used for each task, and whether every task could be finished in that view. Engineering: equal state hashes for equal commands in both views. | Whether any participant met a task that the structured view could not do. | That the two views give equal learning. Participants choose their own view, so the groups are not comparable. |
| 3. Inference | Agreement between the explanation that the model names and the explanation that a person codes from the participant's own words. How often the model abstains. | A table of counts for these participants. | That the model is correct for learners in general. The coded explanation is a judgement, not a fact. |

Question 3 already has an engineering answer on synthetic input in [synthetic.md](synthetic.md). That answer says nothing about people.

## 3. Pilot design

### 3.1 Participants

- Target: 8 to 20 consenting adults, if that is feasible.
- An adult is a person aged 18 or over, or the age of majority where they live if that is higher.
- The content is in English only. A participant needs to read English.
- Nobody is asked about disability, health or assistive technology. Disabled adults are welcome and are never required to say that they are disabled. The pilot does not recruit by disability.
- People who work on the project do not take part. People who depend on the project owner, such as an employee or a student of theirs, are not asked.
- Decision: participation is unpaid.
- Decision: recruitment is by open invitation from the person responsible to adults they can reach. The invitation contains the consent text in section 4.

### 3.2 Design and assignment

The design depends on the number of people who have agreed to take part on the day before the first session. It is fixed on that day and it does not change afterwards.

- Decision: with 12 or more participants, the pilot has two groups of equal size. Each participant is assigned at random to the adaptive version or to the static version. Twelve is the threshold because each group then has at least six people.
- Decision: with 8 to 11 participants, the pilot has one group. Every participant uses the adaptive version. The analysis is a within-person comparison of baseline and post items, and it is descriptive.
- With fewer than 8 participants, recruitment has failed. See section 3.14.

Random assignment uses a list that is made before the first session. The list holds the two labels in shuffled blocks of four. A seeded generator makes it, and the seed and the list are stored with the data. Participants take the next label in the order in which they start.

The participant is told that two versions exist. The participant is told which version they used at the end of the session. Scoring is done by fixed rules in code, so the scorer cannot be influenced by the group.

### 3.3 The two versions

- Adaptive: after the crisis, the director recommends the next activity from the evidence.
- Static: the same activities are offered in their fixed authored order, whatever the evidence says. This is the engine function `fixedBaseline`.

Both versions have the same crisis, the same learning objectives, the same items and the same scoring. Both versions offer the same largest number of activities. Decision: that number is three. A participant can skip any activity in both versions.

Neither version has a forced timer. A participant can take as long as they need and can pause at any time.

### 3.4 Session

A session is remote, on the participant's own device, with the participant's own settings and tools. The facilitator can be reached by message. No audio call or video call is required. Nothing is recorded as audio, video or screen capture.

1. The participant reads the consent text and agrees, or leaves.
2. The participant receives a random code and is asked to keep it.
3. The participant chooses access settings. Any combination is allowed, and the settings can be changed at any time.
4. Baseline items.
5. The Harvest crisis: a plan, an optional prediction, the season, and an optional question about what made it hard.
6. Up to three activities: recommended by the director, or in the fixed order.
7. One optional typed question: "In one or two sentences, how did you decide how much water each terrace got?"
8. The independent retry of the crisis.
9. Transfer items in two new contexts.
10. Post items.
11. Optional feedback on usability, and optional confidence ratings.
12. A short written explanation of the purpose of the pilot and of the version the participant used.

The plan expects a session of 30 to 45 minutes. That figure is for planning only. It is not a limit.

### 3.5 Parallel forms and practice effects

The baseline items and the post items are parallel forms. Each pair tests the same concept with a different context and different numbers.

- The two ratio items have the same structure. A participant can answer the second one from memory of the first. A change from baseline to post therefore includes practice, and the report says so wherever that change appears.
- The baseline items offer a hint. The post items do not. An answer that follows a hint is marked as assisted and is reported apart from unassisted answers.
- Decision: the order of the two forms is swapped for half of the participants, at random, if the build supports the swap by the first session. If it does not, the forms are not counterbalanced and the report states that as a limitation.
- The transfer items use contexts that do not appear earlier in the session. They carry more weight than the baseline to post change.

### 3.6 What is recorded

| Recorded | Why |
| --- | --- |
| The random code | To find a record when a participant asks for deletion |
| The version used and the form order | To describe the design |
| The view used for each task: 3D or structured | Question 2 needs it. It is never used as evidence about the participant. |
| Each answer to a baseline, post or transfer item, its score and whether a hint was used | Questions 1 and 2 |
| The actions in the crisis and in the retry, and the evidence the engine derived from them | To recompute every model output from the log |
| The model outputs at each decision: the explanation estimate, whether it abstained, and what was recommended | Question 3 |
| Which activities were offered, done or skipped | Questions 1 and 3 |
| The optional typed answer about how the participant decided | Question 3 |
| Optional feedback and optional confidence ratings | Usability, described in the participant's words |
| The date of the session | To apply the retention rule |
| The length of the whole session, rounded to five minutes | Only to check that the two versions gave a comparable time opportunity |

Not recorded:

- Name, e-mail address, postal address or any account identifier.
- IP address, device identifier or browser fingerprint.
- Age, gender, location, education or occupation.
- Disability, health or the use of assistive technology.
- Access settings other than the view used for each task.
- Response time for an item, typing speed, number of clicks or pointer movement.
- Audio, video or screen capture.

The session length is the only time measure. It is never treated as a measure of ability, and it is never given to the learner model.

### 3.7 Scoring rubric

The rubric is the authored answer rule of each item in `content/assessments/fields.json`. The engine function `checkAnswer` applies it. The same code scores every participant in both versions. No person grades an answer, and no AI system grades an answer.

| Items | Answer type | Rule for a correct answer | Score |
| --- | --- | --- | --- |
| Baseline ratio, post ratio | One number | Within the authored tolerance of the authored target | 0 or 1 |
| Baseline limiting factor, post limiting factor | One choice | The authored correct option | 0 or 1 |
| Transfer, power | Three numbers | Each number within the authored tolerance of its target, and the sum within the stated supply | 0 or 1 |
| Transfer, bakery | One number | Equal to the authored target | 0 or 1 |

- There is no partial credit.
- The baseline score, the post score and the transfer score are each the number of correct unassisted answers, from 0 to 2.
- An assisted answer is not counted in those scores. It is reported in its own column.
- An item with no answer is missing. It is not scored as zero.
- The typed answer to the question in step 7 is not scored. For question 3, one project member codes it into one of the explanations of the model, or into "cannot tell". That person does not see the model output for the participant. A second coder repeats the work if one is available, and the report gives the number of agreements. The coder does not use the answer to the question in step 5, because the model already uses that answer as evidence.

### 3.8 Analysis and uncertainty

The analysis is descriptive. These rules are fixed now.

- No significance test is run and no p-value is reported.
- Every number is shown with the count of participants behind it.
- The report shows the individual scores in a table, without codes and in shuffled order.
- For one group: the baseline score, the post score, the transfer score, and the change from baseline to post for each participant, with the median and the range.
- For two groups: the same figures for each group, and the difference between the groups in mean transfer score.
- Uncertainty for a share: a 95% Wilson interval. Uncertainty for a difference in means: a 95% bootstrap percentile interval from 10,000 resamples with a recorded seed. The report calls these intervals rough and states that they are wide at this sample size.
- For question 3: a table of counts. The rows are what the model did: named an explanation, or abstained. The columns are what the coder found: the same explanation, another explanation, or "cannot tell".
- A result for a subgroup is shown only when the subgroup has at least five participants. Otherwise the report states only that the subgroup existed.
- The report lists every difference between this protocol and what was done.

The report will not make any of these claims from this pilot:

- The adaptive version causes learning.
- A result holds for learners in general.
- The model is correct.
- The game conforms to an accessibility standard.
- The game works for disabled learners.

### 3.9 Missing data

- The report gives the number of people at each stage: agreed, started, finished the baseline, finished the crisis, finished the transfer items, finished the post items.
- The report gives the number of missing answers for each item, and the reason when it is known: withdrew, stopped, or a technical fault.
- Missing answers are not filled in. Each figure uses the answers that exist and states how many there are.
- A record is left out for two reasons only: the participant withdrew, or a technical fault stopped the session before the baseline was complete. The report counts both.
- Nobody is left out because of a score, a session length or a skipped activity.

### 3.10 Withdrawal

- A participant can stop at any time and does not need to give a reason.
- A participant who stops can choose to have the partial record deleted, or to leave it in.
- After the session, a participant can ask for deletion by sending the code. The record is deleted within seven days.
- Deletion of a record from the published figures is possible until the day the figures are fixed. The consent text gives that date. After that date the raw record is still deleted on request, but a published total cannot be changed.
- Without the code the record cannot be found, because no list links codes to people.

### 3.11 Pseudonyms, storage, retention and deletion

- The code is random. It is not made from a name, a date of birth or anything else about the person.
- The facilitator knows who was invited. The stored data do not say who is who. No list links a code to a person.
- Decision: in the pilot the game sends nothing to a server. At the end, the participant exports one file and sends it to the facilitator. The facilitator stores the file under its code and deletes the message that carried it.
- The files are kept in one encrypted folder on one machine that the person responsible controls. They are not put in the repository, on a shared team system or in a third-party analytics service.
- Decision: the raw files are deleted 90 days after the report is published, or 12 months after the session, whichever comes first. The published tables of totals are kept.
- A quotation from feedback is used only with the permission given in the consent text, and only in paraphrase with identifying details removed.
- The person responsible must check which data protection rules apply where the pilot runs, before it starts. This document is not legal advice.

### 3.12 Risks

The risks are low. A participant can find the crisis frustrating or tiring. The participant can pause or stop at any time. The pilot uses no deception. The game shows an estimate of why a step was hard. The estimate can be wrong, and the game says so. There is no promised benefit to a participant.

### 3.13 What must be built or decided first

The state of each on 29 December 2026.

| Needed | State today |
| --- | --- |
| A static version of the app that offers activities in the fixed order | Built (29 December): `?pilot=static` in the address, and `?pilot=adaptive` for the other version |
| The same cap of three activities in both versions | Built: `forPilot` in `apps/web/src/game/export.ts`. The cap is on what is recommended; a participant can still open other steps |
| An export of one session as a file, with the code and with none of the items in the "not recorded" list | Partly built: Settings, "Save my session as a file". It has no date, no session length and no feedback, so the facilitator records those. The view is the one in use at the end, not for each task |
| The optional typed question in step 7 | Not built |
| The swap of form order | Not built |
| A decision on whether an ethics review is required, by the person responsible | Not made. No review has been asked for. |
| The name and contact address of the person responsible, in the consent text | Not filled in |
| A check of the consent text by a person | Not done |
| One trial session with a project member, whose record is then deleted | Not done |

### 3.14 If recruitment fails

- Decision: the recruitment window is four weeks from the day the consent text is final.
- The window can end with fewer than 8 finished sessions. The report then states how many people took part and gives no outcome figures. Their records are deleted under the retention rule.
- In that situation the published evaluation is this protocol and the synthetic engineering results. The report says so in its first paragraph.

## 4. Consent text

The text below is ready for review. The parts in square brackets must be filled in by the person responsible before it is used.

> **Invitation to a small pilot of a learning game**
>
> **What this is.** AFTERMATH is a learning game about sharing limited resources. We are running a small pilot with 8 to 20 adults to see how the game works for the people who try it. It is not a test of you. The pilot is too small to prove anything about people in general.
>
> **Who is responsible.** [Name of the person responsible], [contact address].
>
> **What you will do.** You will play one part of the game in a web browser on your own device. You will answer a few questions before and after. Most people will need 30 to 45 minutes. There is no time limit and no timer. You can pause, and you can stop at any time.
>
> **Your settings.** You can choose how the game is shown: for example a text and table view, high contrast, larger text or reduced motion. You can change these at any time. You do not need to tell us why. We will not ask about disability or health.
>
> **Two versions.** [Use this paragraph only if the pilot has two groups.] There are two versions of the game. They have the same goals and the same questions. A random draw decides which one you get. We will tell you which one at the end.
>
> **What we record.** A random code in place of your name. Your answers and whether you used a hint. What you did in the game. What the game's model estimated and suggested. Whether you used the 3D view or the text and table view. Your comments, if you choose to give any. The date, and the length of the whole session rounded to five minutes.
>
> **What we do not record.** Your name or e-mail address. Your IP address or anything that identifies your device. Your age, gender or location. Anything about disability, health or assistive technology. How fast you answered any question, or how many times you clicked. No audio, video or screen recording.
>
> **About the model in the game.** The game estimates why a step may have been hard and suggests what to try next. The estimate uses only what you did in the game and what you chose to tell it. It can be wrong, and you can ignore it. Fixed rules check your answers. No person and no AI system grades you.
>
> **Risks and benefits.** You may find parts of the game frustrating or tiring. We know of no other risk. There is no payment and no promised benefit.
>
> **Your choice.** Taking part is voluntary. You can stop at any time without giving a reason. If you stop, you can ask us to delete what was recorded.
>
> **Deleting your record later.** Keep the code that the game shows you. Send it to the contact address and we will delete your record within seven days. Without the code we cannot find your record, because we keep no list of who has which code. Until [date on which the figures are fixed] your record can also be removed from the results. After that date we still delete the record, but a published total cannot be changed.
>
> **How long we keep it.** We delete all individual records 90 days after the report is published, or 12 months after your session, whichever comes first. We keep only tables of totals.
>
> **What we publish.** Totals and short tables with no names and no codes. If you agree below, we may describe your comments in our own words.
>
> **How this was made.** Parts of the game and of this study plan were written with the help of an AI system. People are responsible for the pilot.
>
> **Your agreement.**
>
> - [ ] I am an adult.
> - [ ] I have read this text and I have had the chance to ask questions.
> - [ ] I agree to take part, and I know that I can stop at any time.
> - [ ] Optional: my comments may be described in a report, in the authors' own words and without details that identify me.

## 5. Accessibility audit plan

The target is WCAG 2.2 level AA where it applies. The project does not claim conformance. No audit has been performed. This section is a plan.

Scope: the Harvest path of the web app, from the landing screen to the transfer items, in the 3D view and in the structured view.

Each test is done by hand unless the table says otherwise. An automated scan supports the manual tests. It does not replace them.

| Area | What will be tested | With what | Status |
| --- | --- | --- | --- |
| Keyboard | The whole Harvest path with a keyboard only. Every control can be reached and used. The tab order follows the reading order. Focus is always visible and is never hidden behind other content. Focus moves to new content and returns after a dialog closes. There is no keyboard trap. Each shortcut has another way to do the same thing. | A hardware keyboard in current Chromium, Firefox and Safari on a desktop computer. The scripted walk `apps/web/e2e/play.mjs` as a supplement. | Not audited |
| Screen reader | The structured view from start to finish. Each control has a name, a role and a value. Headings and landmarks give the structure. A change of state is announced once and does not flood the user. Descriptions give the objects, the amounts, the relations and the consequences. Dialogs are announced and can be left. | NVDA with Firefox on Windows. VoiceOver with Safari on macOS and on iOS. TalkBack with Chrome on Android. | Not audited. No screen reader has been run. |
| Contrast | Text contrast of at least 4.5 to 1, and 3 to 1 for large text and for the parts of controls, in the standard theme and in the high contrast theme. No information is given by colour alone. | A contrast checker on the design tokens and on the rendered screens. The automated scan as a supplement. | Not audited |
| Reflow | A window 320 CSS pixels wide with no scrolling in two directions, except inside a data table. Text at 200% zoom. Wider text spacing set by the user. Portrait and landscape. | Browser responsive mode on a desktop computer, and one real phone. | Not audited |
| Motion | The system setting for reduced motion and the setting in the game both stop motion that is not needed. Nothing flashes more than three times in one second. Moving content can be paused. The 3D view never needs camera movement. | The reduced motion setting of the operating system on Windows and on macOS. Observation, and a screen capture when flashing is in doubt. | Not audited |
| Parity | The 3D view and the structured view have the same state, the same actions, the same learning objectives and the same rubric. Equal commands give equal canonical state hashes and equal evidence. The director gives the same recommendation in both views. | The scripted walk, which compares the state hashes of both views. The engine tests. The parity row of the engineering checks in [synthetic.md](synthetic.md). | Not audited |
| Pointer and time | No action needs a drag or a precise movement. Targets are at least 24 by 24 CSS pixels. No task has a time limit. | A mouse, a touch screen and observation. | Not audited |
| Automated scan | The axe rule set on every screen of the path, as a supplement. | `apps/web/e2e/play.mjs` and `tools/shot.mjs`. | Not part of an audit yet |

For each test the audit record gives:

- the date and the tester;
- the browser and its version, and the operating system;
- the assistive technology and its version;
- the result, which is one of three: pass, fail or not tested;
- the list of problems found.

The audit report will state these limits in plain words:

- The tester is a project member and not a certified auditor.
- These are not planned and will be listed as untested: JAWS, switch access, voice control, braille displays, screen magnifier software and languages other than English.
- No disabled person has checked the game, unless disabled participants volunteer in the pilot and agree to give feedback.
- Nobody will simulate a disability and present the result as evidence of real use.

## 6. Status and disclosure

- Recruitment: not started. Participants: none.
- Human results: none.
- Accessibility audit: not performed.
- Ethics review: not asked for.
- The items in section 3.13: not built and not decided.

An AI coding assistant drafted this protocol from the project's planning documents. The person responsible must review it and approve it before any use.
