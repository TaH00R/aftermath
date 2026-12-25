# Research and evaluation protocol
Pre-register practical questions before collecting data: does adaptive experience improve conceptual/transfer performance? Does equivalent presentation preserve learning opportunities? Does inference prioritize plausible hypotheses and abstain appropriately? Separate engineering synthetic tests from human results.

## Engineering
Create held-out authored cases for each misconception, ambiguous evidence, missing data, interaction friction, correct reasoning, assisted responses. Compare director to fixed intervention baseline. Report case count, top-k hypothesis accuracy where ground truth authored, abstention, Brier/log loss on defined synthetic probabilities, intervention relevance and sensitivity to parameters. Test deterministic replay, conservation, invalid actions, API isolation and renderer parity. Report hardware, commands, versions, latency and FPS measurement methodology.

## Pilot
Target 8–20 consenting adults if feasible; no requirement to disclose disability. Randomly assign adaptive vs matched static/non-adaptive lesson if sample permits; otherwise descriptive within-person pre/post with parallel forms, note practice effects. Same objectives and comparable time opportunity; no forced timers. Record baseline, post, novel transfer, optional confidence and usability feedback. Score with authored rubric, report n, missingness, raw aggregate changes and uncertainty; no causal or population-wide claims from tiny sample. Allow withdrawal, pseudonyms, minimal retention and deletion. No fabricated participants. If recruitment fails, publish protocol and engineering results only. Accessibility audit: keyboard, screen reader, contrast, reflow, motion, parity; disclose untested assistive technologies and lack of disabled participant validation if applicable.

## Submission
Explain problem, inspiration, solution, creation process, challenges and future plans. Publish actual results, limitations, AI assistance disclosure, source/asset attribution, public prototype and 2–3 minute captioned demo. Show two contrasting learner paths using clearly labeled scripted demo sessions if needed; never present them as study data.
