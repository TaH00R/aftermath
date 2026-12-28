// The city: a drawn plan of the four districts and, beside it, the same districts as a list that does
// everything. Each district gives its state in a symbol and a word, what is done there and what is open.
// In 3D on a wide window the picture fills the screen, and the title and the list float over it (city.css).
import { MILESTONE_WORDS, RECOVERY_WORDS, DISTRICTS } from "./places.js";
import { cityRecovery, milestones, planFor } from "../game/session.js";
import { useGame } from "../game/store.js";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DistrictId } from "@aftermath/contracts";
import { Button, Readout, StatusTag } from "../ui/kit/index.js";
import { CityScene, useCity3d } from "./CityScene.js";
import { CityMap, districtStatus } from "./cityMap.js";
import { NO_INSETS, type Insets } from "../three/insets.js";
import "./entry.css";

/** How long the camera travels before the district opens. */
const TRAVEL = 700;

const TONE = { ok: "ok", warning: "warning", critical: "critical" } as const;

const over = (a: DOMRect, b: DOMRect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** How much of the picture the title and the list cover where they float over it, so the camera frames the rest. */
function useCover(map: RefObject<HTMLElement | null>, top: RefObject<HTMLElement | null>, side: RefObject<HTMLElement | null>): Insets {
  const [insets, setInsets] = useState<Insets>(NO_INSETS);
  useLayoutEffect(() => {
    const measure = (): void => {
      const m = map.current?.getBoundingClientRect();
      if (!m) return;
      const t = top.current?.getBoundingClientRect();
      const s = side.current?.getBoundingClientRect();
      const next: Insets = { top: t && over(t, m) ? Math.round(t.bottom - m.top) : 0, right: s && over(s, m) ? Math.round(m.right - s.left) : 0, bottom: 0, left: 0 };
      setInsets((was) => (was.top === next.top && was.right === next.right ? was : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    for (const el of [map.current, top.current, side.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [map, top, side]);
  return insets;
}

export function World() {
  const session = useGame((g) => g.session);
  const enterDistrict = useGame((g) => g.enterDistrict);
  const in3d = useCity3d();
  const [selected, setSelected] = useState<DistrictId | null>(null);
  const [going, setGoing] = useState<DistrictId | null>(null);
  const map = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLUListElement>(null);
  const insets = useCover(map, top, side);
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
    <div className="screen city" data-view={in3d ? "3d" : undefined}>
      <div className="city__top" ref={top}>
      <header className="screen__head city__head">
        <p className="entry__kicker">Survey of the city</p>
        <h1 className="screen__title" tabIndex={-1}>
          The city
        </h1>
        <p className="screen__lede">The city stopped working. Each district comes back when you understand what went wrong in it.</p>
        {in3d && <p className="city__hint">Select a district in the picture to look closer, and select it again to enter. The list gives each district's state in words.</p>}
      </header>
      <div className="city__readouts">
        <Readout label="Districts restored" value={`${restored} of ${open.length}`} />
        <Readout label="Milestones done" value={`${marks.filter((m) => m.done).length} of ${marks.length}`} />
      </div>
      </div>
      <div className="city__body">
        <figure className="city__map" data-view={in3d ? "3d" : undefined} ref={map}>
          {in3d ? (
            <CityScene selected={going ?? selected} onSelect={setSelected} onEnter={enter} near={going ? [going] : undefined} insets={insets} fallback={<CityMap session={session} />} />
          ) : (
            <>
              <CityMap session={session} />
              <figcaption className="city__caption">Plan of the city: the reservoir, the four districts and the conduits that meet at the Nexus. The list gives each district's state in words.</figcaption>
            </>
          )}
        </figure>
        <ul className="city__districts" aria-label="Districts" ref={side}>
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
