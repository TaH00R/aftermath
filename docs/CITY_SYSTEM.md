# The city as one system

The finale, in the Nexus. It opens when the crises of Fields, Foundry and Exchange have been solved. The code is `packages/simulation/src/nexus.ts`; its tests are `test/nexus.test.ts`.

Six weeks, whole numbers, no chance. The player shares power between the pump and the market, and sets how many lines to repair. The settings can be changed every week.

## The loop

| From | To | Rule | When |
| --- | --- | --- | --- |
| Foundry (power, kW) | Fields (water, L) | 1 kW on the pump lifts 10 L a week, at most 50 kW | Same week |
| Fields (water, L) | Nexus (food, kg) | 1 L grows 2 kg of food, as in the Harvest crisis | One week later |
| Fields (food, kg) | Exchange (credits) | After people eat, spare food sells at 2 kg for 1 credit, up to 10 kg for each kW the market has, at most 40 kW | Same week |
| Exchange (credits) | Foundry (power, kW) | 100 credits repair a line, which adds 10 kW. At most 2 lines a week | One week later |

More power gives more food, more credits and more power, so the loop feeds itself. The lags are why spending everything now is not always best.

One week runs in this order: last week's water arrives as food, people eat 400 kg, the market sells, the pump runs, lines are repaired. The clinic always takes 10 kW first.

## Goals

- Nobody goes without food in any week.
- The grid gives at least 80 kW at the end.
- At least 400 kg of food is in store at the end.
- At least 400 L of the 2,000 L is left in the reservoir.

## What the city starts with

Each amount comes from the player's own solved crisis, and stays inside bounds.

| Amount | From | Bounds |
| --- | --- | --- |
| Food | Half the harvest | 600 to 1,000 kg, in steps of 50 |
| Power | The mean power delivered in the Foundry, less 20 kW that the yards keep | 40 to 50 kW, in steps of 5 |
| Credits | A tenth of the Exchange's profit | 50 to 150, in steps of 10 |

A test solves the finale from every corner of these bounds, so no earlier result makes it impossible. A practice run starts from the lowest amounts.

## What it leaves out

- Only water limits the crops. The Harvest crisis has nutrients too.
- Prices and what people eat never change. In the Exchange, prices move demand.
- Every repaired line adds the same power and nothing breaks. The Foundry has a network.
- The mapping from three small models to one city is a design choice for teaching, not a measurement.

The finale records no evidence about the player. The Python port does not cover it.

## Practice crises

`packages/simulation/src/variants.ts` makes other numbers for each district from a seed. The same seed always gives the same crisis. The generator solves a crisis first and sets its goals from what that plan reached, with some slack. The game offers 24 seeds for each district; a test solves all 72. Practice is never evidence and never a milestone, and the second try uses its own authored numbers, not a practice seed.
