// One bench per lab type: the manipulable part of an experiment. A new district adds its own file and
// spreads its benches into BENCHES; the intervention screen does not change.
import type { LabSpec, LabType } from "@aftermath/contracts";
import type { ComponentType } from "react";
import { exchangeBenches } from "./exchange.js";
import { fieldsBenches } from "./fields.js";
import { foundryBenches } from "./foundry.js";

export type Bench = ComponentType<{ params: LabSpec["params"] }>;

export const BENCHES: Partial<Record<LabType, Bench>> = {
  ...fieldsBenches,
  ...exchangeBenches,
  ...foundryBenches,
};
