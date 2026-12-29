# Visual bible

The rules for every 3D scene. `DESIGN.md` sets the art direction; this file says how the scenes carry it out. Paths are under `apps/web/src/three/`.

## Look

- Abandoned concrete, moss, weathered instruments, and green infrastructure coming back. A handmade model seen from above, not control software.
- Faceted, matte shapes. Water is the only surface that catches light (`materials.ts`).
- One low, warm sun in the west with long shadows, and cool light from the sky. Faces in shadow stay readable (`stage.tsx`).
- A narrow lens, close to isometric.

## Scenery models

Homes, town buildings, vehicles, food and props are KayKit models (CC0, Kay Lousberg), placed by `places.ts` and drawn by `models.tsx` with one shared material. They are scenery: none shows a value, and a scene without them is complete. The parts that carry state (terraces, stalls, lines, yards) stay our own.

## Colour

Every scene colour is a `DESIGN.md` colour or a named mix of two, defined in `palette.ts`. Do not write a new hex value in a scene.

| Name | Hex | Use |
| --- | --- | --- |
| Obsidian | `#101719` | Recesses, deep shadow |
| Ruins | `#25322F` | Base of concrete, rock and soil |
| Moss | `#607C6B` | Old growth |
| Recovery | `#A8D5BA` | Healthy crops, restored parts |
| Warning | `#D8A65D` | Dry soil, lamps, caution |
| Critical | `#CB6262` | Rust, failure |
| Scientific | `#739FBD` | Water |
| Text | `#E0ECE7` | Survey marks, light concrete |

## Meaning

1. A visual that could be read as information must come from the state. Scenery must not look like a reading.
2. While planning, a scene shows what is given and what was chosen, never the result.
3. Status is a shape first: disc for fine, diamond for caution, triangle for failing, ring for waiting. Colour repeats it.
4. Everything the scene shows is also in its text description and in the panels.
5. Selection is marked by brackets on the ground and by the name plate, not by colour alone.

## Harvest: what each visual stands for

The numbers come from `harvestView` in `crisisModel.ts`.

| Visual | State value |
| --- | --- |
| Water height in the reservoir | Volume over capacity |
| Length of a terrace | Its water need, on one litre scale for all terraces |
| Flagged line across a terrace | Litres assigned |
| Water in the furrows and darker, damp soil along a terrace | Litres used so far |
| Water past the end of a terrace | Runoff so far, drawn to scale up to the apron |
| Pale soil | Share of the soil still short of nutrients |
| Heaps on a terrace or in the store | Compost units placed or left |
| Number of plants | Harvest grown so far over full harvest |
| Height and colour of the crop | Final harvest of this plan over full harvest: short and dry when it falls short. Only after planning |
| Crates on the dock | Total harvest so far, one crate for every 100 kg |
| Flagged post on the dock | The harvest goal |
| Water in the channel | Share of the reservoir on its way to the terraces |
| Ripples in the channel | The season is playing |
| Drop or heap on a name plate | What limits the terrace, shown only after planning |

Basin draws lines over the scene while its panel is open. A full line is a flow the learner has measured, a dashed line one that follows from what was measured, a dotted line one that is not known. The pattern carries the meaning, not a colour, and the same flows are a table in both views.

Scenery, which stands for nothing: the settlement and its lit windows, the road, the water tower, the reeds, the ruins and the soil probes. The probes mark where a reading is taken and show no value.

`node apps/web/e2e/contact.mjs` draws equal shares and shares by need at the start, middle and end in one picture. `crisisModel.test.ts` checks that every difference is a number from the state, and that a plan shows no outcome before it runs.

## Foundry: what each visual stands for

The numbers come from `gridView` in `foundryModel.ts`. The layout is worked out from the scenario's network in `foundrySite.ts`, so both nights use the same code.

| Visual | State value |
| --- | --- |
| Width of a duct | What the line is built for, or what a load asks for: one scale for all |
| Lit band in a duct, and its width | Power carried now |
| Marks moving along a band | The night is playing, and which way the power goes |
| Broken duct with rubble | The line has failed |
| White arm across a duct, or standing up | The line's switch: closed, or open |
| Wooden track beside a duct | The spare link, placed there. Unused, it lies rolled up on the ground |
| White bar on a generator's gauge | Dispatch; a tooth for every 10 kW |
| Lit column in the gauge | Output now |
| Fill of the open frame by a generator | Energy left in its store |
| Lamp on a yard | The yard is live |
| Flag up or down at a building | The load is switched on or off |
| Lit windows | The load has power now |
| Lit cells on the rack, and the white frame | Energy delivered so far, and the goal |

The scene has less light than Harvest, so lamp light is what stands out. In Foundry lamp light always means power; nothing in the scenery is lit. Rocks, rubble in the open and dead trees are scenery.

On a small canvas only generators, loads and failing objects carry a name; the Objects list has them all. `foundryModel.test.ts` checks that 200 random plans show no outcome before they run, and that the drawn numbers are the state's own afterwards.

## Exchange: what each visual stands for

The numbers come from `shopView` in `exchangeModel.ts`. One crate is 5 items and one cell of the rack is 100 credits, for every good.

| Visual | State value |
| --- | --- |
| Red column on a price post | What one item costs to make |
| White notch on the post | List price |
| Lit column and white flag on the post | The price today. Before the market opens, the opening price; the later price is not shown until it is charged |
| Crates on a shelf | Items on the shelf |
| Crates on the road behind a stall | Items ordered; one slab of road is one day of waiting |
| Green crates on the light tray | Items sold so far |
| Empty frames on the dark tray | Items buyers wanted and did not get |
| Lit cells on the rack | Credits in the cash box |
| Posts on the rack | The reserve, the starting budget, and the flagged one: cash at which the profit goal is met |

`exchangeModel.test.ts` checks both seasons: 200 random plans show no outcome, and a chosen price change shows nowhere before the market opens.

## City: what each visual stands for

The city shows milestones, not measurements. `citySite.ts` builds each district for one of four states.

| State | What is built |
| --- | --- |
| Dormant (no crisis in this version) | Bare ruin under mist |
| Damaged | Broken parts and rubble, no light, no water, gaps in the road |
| Stabilizing (some milestones done) | Part of it works: one planted terrace, one turbine, two stalls. First trees, a few lights |
| Restored (all milestones done) | Everything works, trees all round, a whole and lit road |

The research station has one lit room from the start: that is where the story begins. The opening uses the same city: each caption has its own camera position, nothing moves on by itself, and with reduced motion the camera cuts.

Pressing a district selects it; pressing it again, or its button in the list, goes there. The camera travels for 0.7 seconds first, or not at all with reduced motion.

## Motion

- A change of state eases once and stops. Frames are drawn only when something changes.
- With reduced motion, the new state appears at once and the camera cuts.
- No flashing, no camera shake, and no motion that must be watched to continue.

## Camera and panels

- The scene fills the window. Panels cover it; the camera frames the part that stays clear (`insets.ts`).
- The view can turn 40 degrees either way and close in to 2.5 times, towards the selected object. Selecting alone does not move the camera, except above a sheet on a phone, where there is room for one object only.
- Name plates other than the selected one are left out when that clear part is short.
- Light quality drops shadows and smooth edges. It never drops a visual that stands for a state value.

## Geometry and assets

- Geometry is made in code. Static parts are merged into one mesh; repeated parts are instanced.
- Any outside asset needs its source, licence and author recorded before it is used.
- Dispose of geometry when a scene closes.
