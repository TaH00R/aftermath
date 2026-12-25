import { runHarvestDemo } from "@aftermath/showcase";
import type { MountInstruments } from "../contracts.js";

// Placeholder: proves the page runs the real engine through the aliases. Replaced by the variation's author.
export const mountInstruments: MountInstruments = () => {
  const r = runHarvestDemo({ water: [200, 300, 500], compost: [0, 15, 0], prediction: null });
  const p = document.createElement("p");
  p.id = "engine-check";
  p.textContent = `Engine check: ${r.totalYield} kg of ${r.target} kg, state ${r.hash}`;
  document.querySelector("#main")?.append(p);
};
