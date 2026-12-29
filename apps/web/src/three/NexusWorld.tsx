// The finale in 3D: the city scene, with each district as far back as the run has brought it.
import { nexus, type NexusState } from "@aftermath/simulation";
import type { DistrictId } from "@aftermath/contracts";
import type { Inner } from "./CrisisScene.js";
import { linksOf, NEXUS_PLACES, stateOfPlace } from "./nexusModel.js";
import WorldScene from "./WorldScene.js";

export function City({ scenario, state, selected, onSelect, reducedMotion, insets, wheel, description }: Inner<NexusState>) {
  const entities = nexus.entities(state, scenario);
  const districts = NEXUS_PLACES.map((id) => {
    const e = entities.find((x) => x.id === id)!;
    return { id, label: e.label, available: true, recovery: stateOfPlace(state, id), mark: e.status };
  });
  return <WorldScene districts={districts} selected={selected as DistrictId | null} onSelect={onSelect} onEnter={onSelect} reducedMotion={reducedMotion} insets={insets} wheel={wheel} description={description} flows={linksOf(state)} />;
}
