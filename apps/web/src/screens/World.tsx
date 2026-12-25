// The city: a drawn plan of the four districts and, beside it, the same districts as a list that does
// everything. Each district gives its state in a symbol and a word, what is done there and what is open.
import { MILESTONE_WORDS, RECOVERY_WORDS, DISTRICTS } from "./places.js";
import { cityRecovery, milestones, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { useEffect, useState } from "react";
import type { DistrictId } from "@aftermath/contracts";
import { Button, Readout, StatusTag } from "../ui/kit/index.js";
import { CityScene, useCity3d } from "./CityScene.js";
import { CityMap, districtStatus } from "./cityMap.js";
import "./entry.css";

/** How long the camera travels before the district opens. */
const TRAVEL = 700;

const TONE = { ok: "ok", warning: "warning", critical: "critical" } as const;

export function World() {
  const session = useGame((g) => g.session);
  const enterDistrict = useGame((g) => g.enterDistrict);
  const in3d = useCity3d();
  const [selected, setSelected] = useState<DistrictId | null>(null);
  const [going, setGoing] = useState<DistrictId | null>(null);
  // In the scene the camera travels to the district first. With reduced motion, or without the scene, it opens at once.
  const enter = (id: DistrictId): void => (in3d && !session.prefs.reducedMotion ? setGoing(id) : enterDistrict(id));
  useEffect(() => {
    if (!going) return;
    const id = window.setTimeout(() => enterDistrict(going), TRAVEL);
    return () => window.clearTimeout(id);
  }, [going, enterDistrict]);
  const { restored } = cityRecovery(session);
  const open = DISTRICTS.filter((d) => planFor(d.id));
  const playable = new Intl.ListFormat("en").format(open.map((d) => d.name));
  const marks = open.flatMap((d) => milestones(session, d.id));
  return (
    <div className="screen city">
      <div className="city__top">
      <header className="screen__head city__head">
        <p className="entry__kicker">Survey of the city</p>
        <h1 className="screen__title" tabIndex={-1}>
          The city
        </h1>
        <p className="screen__lede">The city stopped working. Each district comes back when you understand what went wrong in it.</p>
      </header>
      <div className="city__readouts">
        <Readout label="Districts restored" value={`${restored} of ${open.length}`} />
        <Readout label="Milestones done" value={`${marks.filter((m) => m.done).length} of ${marks.length}`} />
      </div>
      </div>
      <div className="city__body">
        <figure className="city__map" data-view={in3d ? "3d" : undefined}>
          {in3d ? <CityScene selected={going ?? selected} onSelect={setSelected} onEnter={enter} near={going ? [going] : undefined} fallback={<CityMap session={session} />} /> : <CityMap session={session} />}
          <figcaption className="city__caption">
            {in3d ? "The city as it stands: the station and the four districts. Select a district to look closer, and select it again to enter." : "Plan of the city: the reservoir, the four districts and the conduits that meet at the Nexus."} The list gives each district's state in words.
          </figcaption>
        </figure>
        <ul className="city__districts" aria-label="Districts">
          {DISTRICTS.map((d) => {
            const plan = planFor(d.id);
            const status = districtStatus(session, d.id);
            const started = session.attempts.some((a) => a.scenarioId === plan?.main.id || a.scenarioId === plan?.retry?.id);
            return (
              <li key={d.id} className="city__district" data-district={d.id} data-state={status.state} data-selected={selected === d.id || undefined}>
                <div className="city__district-head">
                  <h2 className="city__district-name">{d.name}</h2>
                  {status.state === "closed" ? (
                    <StatusTag status="inactive">Not in this version</StatusTag>
                  ) : (
                    <StatusTag status={TONE[RECOVERY_WORDS[status.state].tone]}>{RECOVERY_WORDS[status.state].text}</StatusTag>
                  )}
                </div>
                <p className="city__district-about">{d.about}</p>
                {plan ? (
                  <>
                    <p className="city__district-crisis">
                      <span className="city__district-label">Crisis</span> {plan.main.title}
                    </p>
                    {status.state === "restored" && <p className="city__district-restored">Restored. Every milestone here is done, and it stays open to play again.</p>}
                    <ul className="city__milestones" aria-label={`Milestones in ${d.name}`}>
                      {milestones(session, d.id).map((m) => (
                        <li key={m.id} className="city__milestone" data-done={m.done || undefined}>
                          <StatusTag status={m.done ? "ok" : "inactive"}>{m.done ? "Done" : "Not yet"}</StatusTag>
                          <span>{MILESTONE_WORDS[m.id]}</span>
                        </li>
                      ))}
                    </ul>
                    <Button variant={status.state === "restored" ? "quiet" : "primary"} className="city__enter" onClick={() => enter(d.id)}>
                      {started ? `Return to ${d.name}` : `Enter ${d.name}`}
                    </Button>
                  </>
                ) : (
                  <p className="city__district-closed">There is no crisis to play here, and it does not count towards the city's recovery. {playable} can be played, in any order.</p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
