// The city: a drawn plan of the four districts and, beside it, the same districts as a list that does
// everything. Each district gives its state in a symbol and a word, what is done there and what is open.
// In 3D on a wide window the picture fills the screen, and the title and the list float over it (city.css).
import { MILESTONE_SHORT, RECOVERY_WORDS, DISTRICTS } from "./places.js";
import { beforeFinale, cityRecovery, finaleSolved, milestones, planFor } from "../game/session.js";
import { useControls } from "../game/controls.js";
import { useGame } from "../game/store.js";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { DistrictId } from "@aftermath/contracts";
import { Button, Icon, StatusTag, VisuallyHidden } from "../ui/kit/index.js";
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
  const startFinale = useGame((g) => g.startFinale);
  const startPractice = useGame((g) => g.startPractice);
  const in3d = useCity3d();
  const [selected, setSelected] = useState<DistrictId | null>(null);
  const [going, setGoing] = useState<DistrictId | null>(null);
  const map = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLUListElement>(null);
  const insets = useCover(map, top, side);
  const arrive = useCallback((id: DistrictId): void => (id === "nexus" ? startFinale() : enterDistrict(id)), [enterDistrict, startFinale]);
  // In the scene the camera travels to the district first. With reduced motion, or without the scene, it opens at once.
  const enter = (id: DistrictId): void => (in3d && !session.prefs.reducedMotion ? setGoing(id) : arrive(id));
  useEffect(() => {
    if (!going) return;
    const id = window.setTimeout(() => arrive(going), TRAVEL);
    return () => window.clearTimeout(id);
  }, [going, arrive]);
  const { restored } = cityRecovery(session);
  const open = DISTRICTS.filter((d) => planFor(d.id));
  const names = (ids: readonly DistrictId[]): string => new Intl.ListFormat("en").format(DISTRICTS.filter((d) => ids.includes(d.id)).map((d) => d.name));
  const support = useControls((c) => c.support);
  const guided = support === "guided";
  const waiting = beforeFinale(session);
  const won = finaleSolved(session);
  const todo = open.find((d) => milestones(session, d.id).some((m) => !m.done));
  const next = !guided ? null : waiting.length === 0 && !won ? "every crisis is solved, so the Nexus is open. Run the whole city as one." : !todo ? "every district here is restored. Play any of them again." : session.attempts.length === 0 ? `click ${todo.name}, then Enter. Any order works, and ${todo.name} is a good first one.` : `go on with ${todo.name}, or try another district.`;
  return (
    <div className="screen city" data-view={in3d ? "3d" : undefined}>
      <div className="city__top" ref={top}>
      <header className="screen__head city__head">
        <h1 className="screen__title" tabIndex={-1}>
          The city
        </h1>
        <p className="city__progress">
          {restored} of {open.length} districts restored
        </p>
        {next && (
          <p className="city__next">
            <strong>Next:</strong> {next}
          </p>
        )}
      </header>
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
              <li key={d.id} className="city__district" data-district={d.id} data-state={d.id === "nexus" ? (won ? "restored" : waiting.length ? "closed" : "stabilizing") : status.state} data-selected={selected === d.id || undefined} data-open={d.id === (selected ?? todo?.id) || undefined}>
                <div className="city__district-head">
                  <h2 className="city__district-name">{d.name}</h2>
                  {d.id === "nexus" ? (
                    <StatusTag status={won ? "ok" : waiting.length ? "inactive" : "warning"}>{won ? "● Restored" : waiting.length ? "○ Locked" : "◆ Open"}</StatusTag>
                  ) : status.state === "closed" ? (
                    <StatusTag status="inactive">Not in this version</StatusTag>
                  ) : (
                    <StatusTag status={TONE[RECOVERY_WORDS[status.state].tone]}>{RECOVERY_WORDS[status.state].text}</StatusTag>
                  )}
                </div>
                <p className="city__district-about">{d.about}</p>
                {plan ? (
                  <>
                    <ul className="city__milestones" aria-label={`Milestones in ${d.name}`}>
                      {milestones(session, d.id).map((m) => (
                        <li key={m.id} className="city__milestone" title={MILESTONE_SHORT[m.id]} data-done={m.done || undefined}>
                          <Icon name={m.done ? "check" : "star"} />
                          <span>
                            {MILESTONE_SHORT[m.id]}
                            <VisuallyHidden>{m.done ? ": done" : ": not yet"}</VisuallyHidden>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="city__go">
                      <Button variant={d.id === (selected ?? todo?.id) ? "primary" : "quiet"} className="city__enter" onClick={() => enter(d.id)}>
                        {started ? `Return to ${d.name}` : `Enter ${d.name}`}
                      </Button>
                      {(milestones(session, d.id)[0]?.done || support === "open") && (
                        <Button className="city__enter" aria-label={`Practise ${d.name} with other numbers`} onClick={() => startPractice(d.id)}>
                          Practise
                        </Button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {waiting.length > 0 && <p className="city__district-closed">Opens when you solve the crisis in {names(waiting)}. You can practise it now.</p>}
                    <div className="city__go">
                      {waiting.length === 0 && (
                        <Button variant={won ? "quiet" : "primary"} className="city__enter" onClick={() => enter("nexus")}>
                          {won ? "Run the city again" : "Enter Nexus"}
                        </Button>
                      )}
                      <Button className="city__enter" onClick={() => startPractice("nexus")}>
                        Practise Nexus
                      </Button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
