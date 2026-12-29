// The crisis as a place: the 3D scene fills the window. Over it float the mission, a bar of tools, the button that
// runs the season, and one panel at a time. Everything the panel holds is the same component, or the same command, as in the Notebook.
import { objectsOf } from "@aftermath/simulation";
import { lazy, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { coachFor, planned } from "../game/coach.js";
import { gameKey, useControls } from "../game/controls.js";
import { play as sound } from "../game/sound.js";
import { isEvidence, type Play } from "../game/session.js";
import { useGame } from "../game/store.js";
import { NO_INSETS, type Insets } from "../three/insets.js";
import { useQuality } from "../three/quality.js";
import { Button, Callout, Icon, IconButton, StatusTag, Toolbar, VisuallyHidden, type IconName } from "../ui/kit/index.js";
import { BOARDS } from "./boards/index.js";
import { Goals, Help, Outcome, Predicted, Predictions, useOutcomeFocus, useSeason } from "./crisis-parts.js";
import { BasinTable, hasJournal, Labs, labsOf, ObjectJournal, Readings, useFlows } from "./journal.js";
import { announce } from "./ui.js";
import { inTerms } from "./words.js";
import { SceneSlot } from "./SceneSlot.js";
import "./shell.css";

const CrisisScene = lazy(() => import("../three/CrisisScene.js"));

type PanelId = "brief" | "objects" | "predict" | "archive" | "basin" | "labs" | "results";
/** Milliseconds between the steps of a season that is playing. */
const PACE = { normal: 900, fast: 300 } as const;
const TITLE: Record<PanelId, string> = { brief: "Mission", objects: "Plan", predict: "Your prediction", archive: "Hint", basin: "Flow map", labs: "Labs", results: "Results" };

/** The view buttons are one row along the foot of a narrow scene. They may cover the ground in front, not an object. */
const VIEW_ROW = 24;
/** How much of the scene the title and the open panel cover, so that the camera frames what is left. */
function useInsets(host: RefObject<HTMLElement | null>, brief: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, dock: RefObject<HTMLElement | null>, open: boolean): Insets {
  const [insets, setInsets] = useState<Insets>(NO_INSETS);
  useLayoutEffect(() => {
    const measure = (): void => {
      if (!host.current) return;
      const h = host.current.getBoundingClientRect();
      const p = panel.current?.getBoundingClientRect();
      const sheet = p !== undefined && p.width > h.width * 0.7; // on a narrow window the panel is a sheet from below
      const b = brief.current?.getBoundingClientRect();
      const d = dock.current?.getBoundingClientRect();
      const beside = b !== undefined && b.width < h.width * 0.45; // a card in the corner; the scene is framed beside it
      const next: Insets = {
        top: b && !beside ? Math.round(b.bottom - h.top) : 0,
        right: p && !sheet ? Math.round(h.right - p.left) : 0,
        bottom: p && sheet ? Math.round(h.bottom - p.top) : (d ? Math.max(0, Math.round(h.bottom - d.top)) : 0) + (b && !beside ? VIEW_ROW : 0),
        left: b && beside ? Math.round(b.right - h.left) : 0,
      };
      setInsets((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    for (const el of [host.current, brief.current, panel.current, dock.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [host, brief, panel, dock, open]);
  return insets;
}

export function CrisisShell({ play }: { play: Play }) {
  const { scenario, state, attempt, whatIf, objectives } = play;
  const board = BOARDS[scenario.kind]!;
  const Detail = board.Detail!;
  const Drawing = board.Scene;
  const selected = useGame((g) => g.session.selectedId);
  const select = useGame((g) => g.select);
  const reducedMotion = useGame((g) => g.session.prefs.reducedMotion);
  const setPrefs = useGame((g) => g.setPrefs);
  const goTo = useGame((g) => g.goTo);
  const openEcho = useGame((g) => g.openEcho);
  const { quality, fast, setFast } = useQuality();
  const { act, onInvalid, invalid, blocked, setBlocked, season, startOver } = useSeason();
  const planning = state.status === "planning";
  const complete = state.status === "complete";
  const [panel, setPanel] = useState<PanelId | null>(complete ? "results" : "brief");
  const outcome = useOutcomeFocus(state.status);
  const host = useRef<HTMLDivElement>(null);
  const brief = useRef<HTMLElement>(null);
  const panelBox = useRef<HTMLElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const insets = useInsets(host, brief, panelBox, dock, panel !== null);
  const support = useControls((c) => c.support);
  const shortcuts = useControls((c) => c.shortcuts);
  const coach = support === "guided" ? coachFor(scenario, state) : null;
  const ready = !planning || planned(scenario, state);

  // Playing sends one step at a time, so leaving, pausing or skipping on finds the season where it was seen.
  const [wanted, setPlay] = useState(false);
  const playing = wanted && state.status === "running";
  const advance = useRef(season);
  advance.current = season;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => advance.current("step", true), fast ? PACE.fast : PACE.normal);
    return () => window.clearTimeout(id);
  }, [playing, state.tick, fast]);
  const start = (): void => {
    if (reducedMotion) return void season("run");
    if (!season("step", true)) return;
    setPlay(true);
    sound("run");
    if (insets.bottom > 0) setPanel(null); // a sheet from below would cover what is about to happen
    announce(inTerms(scenario, "The season is running."));
  };
  const pause = (): void => {
    setPlay(false);
    announce(`Paused at step ${state.tick} of ${state.maxTicks}.`);
  };

  // The results open when the season ends, before the heading takes focus, and go when it is started over.
  const shown = complete && panel !== null && (panel === "predict" || panel === "archive") ? "results" : !complete && (panel === "results" || panel === "labs") ? "objects" : panel;
  const [over, setOver] = useState(complete);
  if (over !== complete) {
    setOver(complete);
    if (complete) setPanel("results");
  }
  const won = complete && objectives.every((o) => o.met);
  const heard = useRef(state.tick);
  useEffect(() => {
    if (state.tick > heard.current) sound(complete ? (won ? "met" : "missed") : "tick");
    heard.current = state.tick;
  }, [state.tick, complete, won]);
  useEffect(() => {
    if (panelBox.current) panelBox.current.scrollTop = 0;
  }, [shown, selected]);

  /** Leaving a box that holds a refused amount: the box goes, so say that the earlier amount stands. */
  const leave = (): void => setBlocked(invalid.current.size ? "That amount was not accepted, so the earlier one stands." : null);
  const show = (id: PanelId | null): void => {
    leave();
    setPanel(id);
  };
  const pick = (id: string): void => {
    leave();
    select(id);
    setPanel("objects");
  };
  const close = (): void => {
    const from = shown;
    show(null);
    document.getElementById(`tool-${from}`)?.focus();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || shown === null || e.defaultPrevented) return;
    e.preventDefault();
    close();
  };

  const objects = objectsOf(scenario, state);
  const flows = useFlows(play);
  const journal = !whatIf && hasJournal(scenario);
  const canAsk = !whatIf && !attempt.recorded;
  const tools: { id: PanelId; label: string; icon: IconName }[] = [
    ...(complete ? [{ id: "results" as const, label: "Results", icon: "results" as const }] : []),
    { id: "brief", label: "Mission", icon: "goal" },
    { id: "objects", label: "Plan", icon: "build" },
    ...(!complete && (planning || state.predictions.length > 0) ? [{ id: "predict" as const, label: "Predict", icon: "predict" as const }] : []),
    ...(!complete && canAsk ? [{ id: "archive" as const, label: "Hint", icon: "hint" as const }] : []),
    ...(journal ? [{ id: "basin" as const, label: "Flow map", icon: "flow" as const }] : []),
    ...(complete && !whatIf && !scenario.independent && isEvidence(scenario) && labsOf(scenario).length > 0 ? [{ id: "labs" as const, label: "Labs", icon: "lab" as const }] : []),
  ];

  const go = board.weekly ? () => void (season("step") && sound("run")) : playing ? pause : start;
  // The same presses from the keyboard, as in any game. gameKey leaves alone whatever is meant for a field or a button.
  const keys = useRef<(key: string) => boolean>(() => false);
  keys.current = (key) => {
    const tool = tools[Number(key) - 1];
    if (tool) show(shown === tool.id ? null : tool.id);
    else if (key === "space" && !complete) go();
    else if (key === "n") pick(objects[(objects.findIndex((o) => o.id === selected) + 1) % objects.length]!.id);
    else return false;
    return true;
  };
  useEffect(() => {
    const press = (e: globalThis.KeyboardEvent): void => {
      const key = gameKey(e);
      if (key !== null && !e.repeat && keys.current(key)) e.preventDefault();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  return (
    <div className="screen crisis shell" data-status={state.status} data-what-if={whatIf || undefined} data-panel={shown ?? undefined} onKeyDown={onKeyDown}>
      <header className="shell__brief" ref={brief}>
        <div className="shell__title">
          <h1 className="screen__title" tabIndex={-1}>
            {scenario.title}
          </h1>
          {whatIf && <StatusTag status="inactive">What-if, not evidence</StatusTag>}
          <p className="shell__clock">{planning ? "Planning" : complete ? inTerms(scenario, "Season over") : `Step ${state.tick} of ${state.maxTicks}`}</p>
          <ul className="shell__goals" aria-label="Goals">
            {objectives.map((o) => (
              <li key={o.id} data-met={complete ? String(o.met) : undefined}>
                <Icon name={complete ? (o.met ? "check" : "close") : "goal"} />
                <span>
                  {o.description}
                  {complete && <VisuallyHidden>{o.met ? " Met." : " Not met."}</VisuallyHidden>}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {coach && (
          <div className="shell__coach">
            <p>
              <strong>{complete ? "Done." : "Next:"}</strong> {coach.say}
            </p>
            {coach.go && shown !== coach.go.panel && (
              <Button
                onClick={() => {
                  if (coach.go?.select) pick(coach.go.select);
                  else show(coach.go!.panel);
                }}
              >
                {coach.go.label}
              </Button>
            )}
          </div>
        )}
      </header>

      <div className="shell__scene" ref={host}>
        <SceneSlot fallback={Drawing ? <Drawing scenario={scenario} state={state} /> : null}>
          <CrisisScene scenario={scenario} state={state} selected={selected} onSelect={pick} reducedMotion={reducedMotion} insets={insets} quality={quality} playing={playing} flows={shown === "basin" ? flows : undefined} wheel />
        </SceneSlot>
      </div>

      <div className="shell__dock" ref={dock}>
        <Toolbar label="Tools" className="shell__tools">
          {tools.map((t, i) => (
            <Button key={t.id} id={`tool-${t.id}`} icon={t.icon} aria-expanded={shown === t.id} aria-controls={shown === t.id ? "shell-panel" : undefined} aria-keyshortcuts={shortcuts ? String(i + 1) : undefined} data-key={shortcuts ? i + 1 : undefined} onClick={() => show(shown === t.id ? null : t.id)}>
              {t.label}
            </Button>
          ))}
          <Button icon="rewind" onClick={openEcho}>
            Rewind
          </Button>
          <Button icon="book" onClick={() => setPrefs({ renderer: "structured" })}>
            <VisuallyHidden>Open the </VisuallyHidden>Notebook
          </Button>
        </Toolbar>
        {!complete && (
          <Toolbar label={inTerms(scenario, "Season controls")} className="shell__run">
            {/* One button in one place, so focus stays on it as its meaning changes. */}
            <Button key="play" variant={ready ? "primary" : "quiet"} className="shell__go" icon={playing ? "pause" : "run"} onClick={go}>
              {board.weekly ? board.stepLabel?.(state) : planning ? inTerms(scenario, "Run the season") : playing ? "Pause" : "Continue"}
            </Button>
            {board.weekly ? null : playing ? (
              <Button key="pace" aria-pressed={fast} onClick={() => setFast(!fast)}>
                Fast
              </Button>
            ) : (
              <Button key="step" icon="step" onClick={() => season("step")}>
                {board.stepLabel?.(state) ?? (
                  <>
                    Step<VisuallyHidden> one tenth of the season</VisuallyHidden>
                  </>
                )}
              </Button>
            )}
            {!planning && (
              <Button key="end" onClick={() => season("run")}>
                Run to the end
              </Button>
            )}
            <Button
              key="over"
              icon="reset"
              onClick={() => {
                setPlay(false);
                startOver();
              }}
            >
              Start over
            </Button>
          </Toolbar>
        )}
      </div>

      {shown !== null && (
        <section id="shell-panel" className="shell__panel" ref={panelBox} aria-labelledby={shown === "results" ? "outcome-h" : "shell-panel-h"} data-panel={shown}>
          <header className="shell__panel-head">
            {shown !== "results" && (
              <h2 id="shell-panel-h" className="shell__panel-title">
                {TITLE[shown]}
              </h2>
            )}
            <IconButton icon="close" label={`Close ${TITLE[shown].toLowerCase()}`} onClick={close} />
          </header>
          {shown === "brief" && (
            <>
              {whatIf && (
                <Callout className="crisis__what-if">
                  <p>
                    <strong>This is a what-if.</strong> It is a copy of your {inTerms(scenario, "season")} from an earlier point. Change anything and run it. It is never counted as evidence about you.
                  </p>
                  <Button onClick={() => goTo("echo")}>Back to Rewind</Button>
                </Callout>
              )}
              <p>{scenario.briefing}</p>
              {planning && !ready && (
                <Button variant="primary" className="shell__begin" onClick={() => pick(coachFor(scenario, state).go?.select ?? objects[0]!.id)}>
                  Start planning
                </Button>
              )}
              <Goals play={play} heading="h3" />
              <p className="crisis__note">
                {planning ? "Pick something in the scene, or open Plan for the same things as a list. " : ""}
                {planning && scenario.accessibleDescriptions.controls}
              </p>
            </>
          )}
          {shown === "objects" && (
            <>
              <ul className="shell__objects" aria-label="Objects in the scene">
                {objects.map((o) => (
                  <li key={o.id}>
                    <Button aria-pressed={selected === o.id} onClick={() => pick(o.id)}>
                      {o.label}
                      {!planning && <span className="shell__object-status"> {o.statusText}</span>}
                    </Button>
                  </li>
                ))}
              </ul>
              {selected ? (
                <Detail id={selected} scenario={scenario} state={state} act={act} onInvalid={onInvalid} />
              ) : (
                <p className="crisis__note">Choose one to see what it shows{planning ? " and what you can change" : ""}.</p>
              )}
              {selected && journal && <ObjectJournal play={play} id={selected} />}
              {planning && board.canClear && (
                <Button className="shell__clear" icon="reset" onClick={() => act({ type: "clear" })}>
                  Clear the plan
                </Button>
              )}
            </>
          )}
          {shown === "predict" &&
            (planning ? (
              <>
                <p className="crisis__note">Before the {inTerms(scenario, "season")} runs, say what you expect. This is optional, and it is how you check your own reasoning. Any of the three is enough.</p>
                <Predictions scenario={scenario} state={state} act={act} />
              </>
            ) : (
              <Predicted scenario={scenario} state={state} />
            ))}
          {shown === "basin" && (
            <>
              <p className="crisis__note">In the scene a full line is observed, a dashed line is inferred and a dotted line is uncertain. Take readings under Plan to find out more.</p>
              <BasinTable play={play} />
              <h3 className="shell__subhead">Your readings</h3>
              <Readings play={play} onPick={pick} />
            </>
          )}
          {shown === "labs" && (
            <>
              <p className="crisis__note">Small experiments on the ideas behind this crisis. Closing a lab takes you to Archive's review.</p>
              <Labs scenario={scenario} />
            </>
          )}
          {shown === "archive" && <Help play={play} />}
          {shown === "results" && <Outcome play={play} headingRef={outcome} />}
        </section>
      )}

      {blocked && (
        <p className="crisis__problem shell__problem" role="alert">
          <Icon name="critical" /> <span>{blocked}</span>
        </p>
      )}
    </div>
  );
}
