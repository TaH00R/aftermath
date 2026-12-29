// Where the packed models stand: houses, shops and props around the parts of each scene that show the simulation.
// Scenery only. A district fills with buildings as it comes back, which is a picture of milestones, not of numbers.
import type { DistrictId } from "@aftermath/contracts";
import { PLACES } from "./citySite.js";
import type { V3 } from "./frame.js";
import type { Put } from "./models.js";
import { LEVEL, type Shown } from "./worldModel.js";

/** [model, x, z, size, turn in degrees, level from which it stands, level at which it has gone] */
type Row = readonly [string, number, number, number, number, number?, number?];
const CITY: Record<DistrictId | "station", readonly Row[]> = {
  fields: [
    ["ruin", -6.4, 3.4, 1.5, 20, 0, 1], ["ruin", -3.4, 5.6, 1.3, 80, 0, 1], ["scaffold", 0.4, 6, 1.2, 0, 1, 2],
    ["home_a", -6.6, 3.2, 1.9, 40, 1], ["home_b", -4.4, 5.4, 1.8, 15, 1], ["well", -2.6, 6.6, 1.5, 0, 1],
    ["home_c", -1.8, 5.2, 1.9, -5, 2], ["home_d", 0.4, 6, 1.8, 10, 2], ["windmill", -7, -1.2, 2.3, 50, 2], ["lumbermill", -7.4, 6.6, 1.5, 30, 2],
    ["wheelbarrow", 1.8, 4.6, 1.6, 70, 1], ["barrel", 2.4, 5.2, 2, 0, 1], ["barrel", 2.8, 4.9, 2, 40, 2], ["sack", 2.2, 4.4, 2.6, 0, 2], ["crate_long", 1.2, 4.4, 1.8, 20, 2],
    ["grain", 7.2, -2.2, 1.5, 15, 2], ["grain", 7.4, 1, 1.4, 40, 2], ["fence", 5.6, -3.4, 1.6, 0, 2], ["fence", 5.6, -1.4, 1.6, 0, 1], ["fence", 5.6, 0.6, 1.6, 0, 1],
  ],
  foundry: [
    ["dumpster", -2.6, 3.2, 1.3, 20], ["ruin", 4.6, 4.6, 1.6, 140, 0, 1], ["ruin", -4.6, 0.4, 1.4, 0, 0, 1],
    ["scaffold", 5.2, 4.2, 1.3, 90, 1, 2], ["block_b", -4.8, 0.2, 1.5, 0, 1], ["wagon", 0.6, 3.6, 1.4, 90, 1], ["watertower", 5.8, -1.6, 3.4, 0, 1],
    ["block_h", 5.8, 3.4, 1.4, 0, 2], ["block_c", 3, -4, 1.5, 0, 2], ["block_e", 0, -4.8, 1.5, 0, 2], ["car", 3, 3.7, 1.4, 90, 2], ["streetlight", -2.4, 5.4, 1.8, 0, 1], ["streetlight", 4, 6, 1.8, 0, 2], ["carton", -3, 2.2, 2, 10, 1], ["carton", -3.4, 2.4, 2, 50, 1],
  ],
  exchange: [
    ["ruin", -5.2, 2.6, 1.5, 30, 0, 1], ["ruin", 5, -3.8, 1.6, 100, 0, 1], ["scaffold", 5.4, 1, 1.2, 0, 1, 2],
    ["market", -5.4, 1.4, 1.8, 20, 1], ["tavern", -5.6, -3, 1.8, 40, 1], ["crate_open", -3.8, 4.6, 2.4, 10, 1], ["barrel", -4.4, 4.4, 2.2, 0, 1],
    ["market", 5.4, 1.6, 1.8, -20, 2], ["hall", 5.6, -3, 2.2, -30, 2], ["smithy", 0.4, -5, 1.8, 0, 2], ["bread_crate", 3.7, 4.7, 0.42, 20, 2], ["tomato_crate", 2.8, 4.9, 0.42, -10, 2], ["lettuce_crate", 1.9, 4.8, 0.42, 5, 2], ["carrot_crate", -0.4, 4.8, 0.42, -15, 1], ["bench", -1.8, 4.9, 2, 0, 1],
  ],
  nexus: [
    ["scaffold", -5, -4.4, 1.2, 30, 0, 2], ["tent", -4.6, 4, 1.8, 20, 0, 2],
    ["block_g", -5, -5.2, 1.4, 25, 2], ["block_d", 4.6, -5.4, 1.4, -20, 2], ["block_a", 0, -6.4, 1.5, 0, 2], ["streetlight", -2.4, 4.6, 1.8, 0, 1], ["streetlight", 2.4, 4.6, 1.8, 0, 1], ["bench", 0, 4.9, 2, 0, 1], ["flag", -1, 4.8, 3.4, 0, 1], ["flag", 1, 4.8, 3.4, 0, 1],
  ],
  station: [["watertower", 4, -2.2, 3, 0], ["tent", -3.9, 1.6, 2, 30], ["car", 3.6, 1.8, 1.4, 60], ["crate_big", -3, 2.7, 2.2, 15], ["crate", -2.6, 2.9, 2.4, 40], ["barrel", -3.4, 3.1, 2, 0], ["streetlight", 1.8, 2.6, 1.6, 0]],
};
const RAD = Math.PI / 180;

/** The models of one place in the state it is shown in. */
export function cityModels(id: DistrictId | "station", shown: Shown): Put[] {
  const level = id === "station" ? 2 : shown === "dormant" ? 0 : LEVEL[shown];
  const p = PLACES[id];
  return CITY[id].filter(([, , , , , from = 0, gone = 9]) => level >= from && level < gone).map(([m, x, z, size, turn]) => ({ m, x: p.x + x, y: -0.06, z: p.z + z, size, turn: turn * RAD }));
}

/** Rows placed on ground of any height. */
export const placed = (rows: readonly Row[], height: (x: number, z: number) => number, [ox, , oz]: V3 = [0, 0, 0]): Put[] =>
  rows.map(([m, x, z, size, turn]) => ({ m, x: ox + x, y: height(ox + x, oz + z), z: oz + z, size, turn: turn * RAD }));
