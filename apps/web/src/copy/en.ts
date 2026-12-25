// Interface language for the playable game, by screen. The design it belongs to is docs/design/game-ux.md.
//
// Voice (sites/shared/copy.md, docs/design/voice.md): second person, present tense, sentence case, plain
// verbs. No exclamation marks, no em dashes, no question as a heading. Accommodations are choices.
// One action, one name: a label used on more than one screen lives in `A` and is reused.
// The engine and the authored content already write briefings, entity summaries, explanations, rejection
// messages, hypothesis labels, prompts, rubrics and worked answers. Screens show those as written.
// Nothing in this file repeats or rewrites them.
import type { AccessibilityPrefs, DistrictId, Intervention, LabType, Scenario } from "@aftermath/contracts";
import type { AnyAction, Confidence, RejectCode, Status } from "@aftermath/simulation";
import type { MilestoneId, Phase, Recovery } from "../game/session.js";

// ------------------------------------------------------------------ small formatters

/** 1368 -> "1,368". The engine works in whole numbers. */
export const num = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** amount(1368, "kg") -> "1,368 kg"; amount(75, "%") -> "75%". Units are passed as authored. */
export const amount = (n: number, unit: string): string => (unit === "%" ? `${num(n)}%` : unit ? `${num(n)} ${unit}` : num(n));
/** count(1, "goal") -> "1 goal"; count(3, "goal") -> "3 goals". */
export const count = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
/** "a", "a and b", "a, b and c". No serial comma, as in the authored content. */
export const list = (xs: readonly string[]): string =>
  xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
/** Names of authored things are quoted so a capital inside a sentence reads as a name. */
export const quote = (s: string): string => `“${s}”`;

// ------------------------------------------------------------------ shared vocabulary

/**
 * The screens of the flow, as the design names them. The store has ten phases and three overlays:
 * `retry` is its `crisis` phase with an independent scenario, and `mirror` is an overlay. See `screenOf`.
 */
export const SCREENS = ["landing", "access", "awakening", "world", "crisis", "review", "intervention", "echo", "retry", "transfer", "restored", "mirror"] as const;
export type Screen = (typeof SCREENS)[number];

/** The seven steps of one district's loop, in order, as shown in the loop strip. */
export const LOOP_STEPS = ["crisis", "review", "intervention", "echo", "retry", "transfer", "restored"] as const;
export type LoopStep = (typeof LOOP_STEPS)[number];

/** The four parts of the crisis screen. */
export type CrisisPhase = "brief" | "plan" | "season" | "outcome";
/** Coarse evidence bands. Names are the ones in sites/shared/copy.md. */
export type Band = "none" | "forming" | "developing" | "demonstrated";
/** How much support was around a piece of evidence. */
export type Support = "independent" | "available" | "assisted";

/** The design's screen for a store phase. A what-if season belongs to Echo; an independent one is the retry. */
export function screenOf(phase: Phase, play?: { independent?: boolean; whatIf?: boolean } | null): Screen {
  if (phase !== "crisis") return phase;
  return play?.whatIf ? "echo" : play?.independent ? "retry" : "crisis";
}

/** The part of the crisis screen in use. `decided` is true once the plan holds an amount or a prediction. */
export function crisisPhase(status: Status, decided: boolean): CrisisPhase {
  return status === "complete" ? "outcome" : status === "running" ? "season" : decided ? "plan" : "brief";
}

/** The required line wherever an estimate is shown (sites/shared/copy.md, "Honesty line"). */
export const HONESTY_LINE =
  "The numbers behind the estimate were written by hand. They have not been fitted to real learners, because no learners have used this yet.";

/** Action names used on more than one screen. */
const A = {
  city: "Go to the city",
  openMirror: "Open Mirror",
  close: "Close",
  hint: "Ask for a hint",
  recordPrediction: "Record prediction",
  recordAnswer: "Record answer",
  tellArchive: "Tell Archive",
  startStep: "Start this step",
  run: "Run the season",
  step: "Advance one step",
  pause: "Pause",
  resetSeason: "Reset the season",
  tryAgain: "Try this season again",
  backToReview: "Back to the review",
  backToEcho: "Back to Echo",
  toEcho: "Go to Echo",
  toRetry: "Go to the retry season",
  toTransfer: "Go to the transfer problems",
  toDistrict: "See the district",
  useSettings: "Use these settings",
  showNumbers: "Show the numbers",
  hideNumbers: "Hide the numbers",
  readAloud: "Read this aloud",
  reload: "Reload the page",
} as const;

/** Non-colour symbols. The word always sits next to the symbol; the symbol is hidden from screen readers. */
export const SYMBOL = { ok: "●", warning: "◆", critical: "▲", none: "○", done: "✓" } as const;

// ------------------------------------------------------------------ typed shapes

type OptionsOf<V> = V extends boolean ? { options?: never } : { options: Record<`${Extract<V, string | number>}`, string> };
type PrefCopy = { [K in keyof AccessibilityPrefs]: { label: string; help: string } & OptionsOf<AccessibilityPrefs[K]> };

interface DistrictCopy {
  name: string;
  /** The crisis that lives here. */
  crisis: string;
  about: string;
  /** What the place looks like in each state, for the text view and for alt text. Built districts only. */
  states?: Record<Recovery, string>;
}

interface MilestoneCopy {
  /** What has to happen, as a noun phrase. */
  label: string;
  /** Said when it has happened. */
  done: string;
  /** Said while it has not. */
  open: string;
  /** The button that goes to the place where it can happen. */
  action: string;
}

// ------------------------------------------------------------------ metrics and decisions (goals, Echo)

/** Names and units for engine metric keys that the content does not name. Harvest only, so far. */
const METRICS: Record<string, { label: string; unit: string }> = {
  totalYield: { label: "Total harvest", unit: "kg" },
  runoff: { label: "Water lost to runoff", unit: "L" },
  reservoirRemaining: { label: "Water left in the reservoir", unit: "L" },
  waterAllocated: { label: "Water allocated", unit: "L" },
  compostUsed: { label: "Compost used", unit: "units" },
  minFieldPct: { label: "Lowest terrace, as a share of its full harvest", unit: "%" },
};

/**
 * Plain name and unit for a metric key. The scenario's own prediction targets win. `field:B:yield` is named
 * from the entity labels. Returns null for `projected*` keys: after a season they repeat the final values,
 * and before one they would give the outcome away. An unknown key is returned as it is, so nothing is hidden.
 * Show metrics for finished seasons only: before that `minFieldPct` is a projection too.
 */
export function metricName(
  key: string,
  scenario: Pick<Scenario, "predictionTargets">,
  entityLabels: Readonly<Record<string, string>> = {},
): { label: string; unit: string } | null {
  if (/projected/i.test(key)) return null;
  const target = scenario.predictionTargets.find((t) => t.metric === key);
  if (target) return { label: target.label, unit: target.unit };
  const field = /^field:([^:]+):yield$/.exec(key);
  if (field) return { label: `${entityLabels[field[1] ?? ""] ?? field[1]} harvest`, unit: "kg" };
  return METRICS[key] ?? { label: key, unit: "" };
}

/**
 * A decision in the action log, in plain words, for the Echo timeline. Returns null for actions that are
 * not decisions (inspect, step, run, pause, reset, explain): those get no row of their own.
 */
export function decisionLabel(
  action: AnyAction,
  scenario: Pick<Scenario, "predictionTargets">,
  entityLabels: Readonly<Record<string, string>> = {},
): string | null {
  const name = (id: unknown) => entityLabels[String(id)] ?? String(id);
  switch (action.type) {
    case "allocate":
      return `Water for ${name(action.fieldId)}: ${amount(Number(action.liters), "L")}`;
    case "compost":
      return `Compost for ${name(action.fieldId)}: ${count(Number(action.units), "unit")}`;
    case "clear":
      return "Plan cleared";
    case "predict": {
      const m = metricName(String(action.metric), scenario, entityLabels);
      const sure = typeof action.confidence === "string" ? `, confidence ${action.confidence}` : "";
      return `Prediction: ${m?.label ?? String(action.metric)} ${amount(Number(action.value), m?.unit ?? "")}${sure}`;
    }
    default:
      return null;
  }
}

/** A goal's threshold in words: needed(">=", 1800, "kg") -> "at least 1,800 kg". */
export function needed(op: ">=" | "<=" | "==", value: number, unit: string): string {
  if (op === "<=" && value === 0) return "none";
  return `${op === ">=" ? "at least" : op === "<=" ? "at most" : "exactly"} ${amount(value, unit)}`;
}

// ------------------------------------------------------------------ the catalogue

export const en = {
  app: {
    name: "Aftermath",
    /** document.title. */
    pageTitle: (screenTitle: string) => `${screenTitle} · Aftermath`,
    skipToMain: "Skip to main content",
    optional: "optional",
    readAloud: A.readAloud,
    stopReading: "Stop reading",
    /** aria-label of the two live regions. */
    statusRegion: "Status",
    alertRegion: "Problem",
  },

  topBar: {
    label: "Game",
    placeLabel: "Place",
    city: "City",
    mirror: "Mirror",
    settings: "Settings",
    about: "About",
    /** Narrow layouts fold the four destinations into this disclosure. */
    menu: "Menu",
    place: (district: string, crisis: string) => `${district} · ${crisis}`,
    /** Before a district is open. */
    noPlace: "The city",
  },

  loop: {
    label: "Steps in this district",
    steps: {
      crisis: "Crisis",
      review: "Review",
      intervention: "Next step",
      echo: "Echo",
      retry: "Retry",
      transfer: "Transfer",
      restored: "District",
    } satisfies Record<LoopStep, string>,
    phases: { brief: "Brief", plan: "Plan", season: "Season", outcome: "Outcome" } satisfies Record<CrisisPhase, string>,
    /** The one-line form for narrow layouts and for the page title. */
    position: (n: number, total: number, name: string, phase?: string) => `Step ${n} of ${total}: ${name}${phase ? ` · ${phase}` : ""}`,
    state: { done: "done", current: "current step", ahead: "not started" },
    optional: "optional",
  },

  goals: {
    title: "Goals",
    /** Summary on the panel's toggle. */
    summary: (met: number, total: number) => `Goals: ${met} of ${total} met`,
    summaryPending: (total: number) => `Goals: ${total}, not tested yet`,
    summaryRunning: (total: number) => `Goals: ${total}, the season is running`,
    summaryCity: (restored: number, built: number) => `Districts restored: ${restored} of ${built}`,
    /** The state of every goal while the plan is being made. No goal shows met or not met before the season is complete. */
    pending: "Not tested yet",
    pendingNote: "Goals are tested when the season is complete.",
    running: "The season is running",
    met: "Met",
    notMet: "Not met",
    result: (actual: string, need: string) => `Result: ${actual}. Needed: ${need}.`,
    whatIf: "These are the goals of the what-if.",
    districtHeading: (district: string) => `What restores ${district}`,
    done: "Done",
    notDone: "Not done yet",
    restoreRule: "A district is restored when a plan has met every goal of its crisis, a plan has done the same in the retry season, and the transfer problems are answered.",
    empty: "No goals yet. Open a district to see its goals.",
  },

  /** What a district's recovery rests on. The store decides when each one is done. */
  milestones: {
    solved: {
      label: "A plan that meets every goal of the crisis",
      done: "A plan has met every goal of the crisis.",
      open: "No plan has met every goal of the crisis yet. A fork in Echo counts too.",
      action: "Go to the crisis",
    },
    retry: {
      label: "A plan that meets every goal of the retry season",
      done: "A plan has met every goal of the retry season.",
      open: "No plan has met every goal of the retry season yet. It has different numbers.",
      action: A.toRetry,
    },
    transfer: {
      label: "The transfer problems answered",
      done: "The transfer problems are answered.",
      open: "The transfer problems are not all answered yet. Any answer counts here, right or not.",
      action: A.toTransfer,
    },
  } satisfies Record<MilestoneId, MilestoneCopy>,

  landing: {
    title: "Aftermath",
    premise:
      "A learning game about a city that has stopped working. You bring it back one crisis at a time, and when you get something wrong the game tries to find out why.",
    status: (playable: number, total: number) =>
      `Work in progress. ${count(playable, "district")} of ${total} can be played. The rest is designed and not yet built.`,
    begin: "Begin",
    /** Shown only when a saved session exists. */
    continue: "Continue",
    continueAt: (place: string) => `Picks up at: ${place}.`,
    accessibility: "Accessibility",
    about: "About",
    accessibilityNote: "Nothing moves or makes a sound until you have chosen how you want to work.",
    sceneAlt: "The city from above at dusk, with no lights on. Dry terraces sit under a low reservoir, beside a dark power station and an empty market.",
    replace: {
      title: "Begin a new session",
      body: "This replaces the saved session: your progress, your answers and Archive's record. Your settings stay.",
      yes: "Replace and begin",
      no: "Keep the saved session",
    },
  },

  access: {
    title: "Choose how you want to work",
    intro: "These options combine, and you can change them at any time in Settings. You never have to say why.",
    same: "Whatever you choose, the tasks, the goals and the evidence are the same. No option counts for or against anything.",
    groups: { view: "View", text: "Text", seeing: "Contrast and focus", pace: "Motion and pace", speech: "Captions and speech" },
    prefs: {
      renderer: {
        label: "View",
        help: "Both views have the same state, the same actions and the same goals. You can switch in the middle of a crisis.",
        options: { "3d": "3D scene", structured: "Structured text" },
      },
      highContrast: { label: "High contrast", help: "Stronger contrast between text, controls and background." },
      reducedMotion: { label: "Reduce motion", help: "No camera moves and no animated transitions. Changes appear at once and are described in text." },
      enhancedFocus: { label: "Stronger focus outline", help: "A thicker, brighter outline on the control in use." },
      patient: {
        label: "Patient mode",
        help: "Nothing moves on by itself. Sequences wait for you, messages stay until you close them, and a second step confirms anything that cannot be changed afterwards.",
      },
      textScale: { label: "Text size", help: "The layout reflows. Nothing is cut off at the largest size.", options: { 1: "100%", 1.25: "125%", 1.5: "150%", 2: "200%" } },
      lineSpacing: { label: "Line spacing", help: "The space between lines and paragraphs.", options: { normal: "Normal", relaxed: "Relaxed", loose: "Loose" } },
      font: { label: "Typeface", help: "The readable face has wider letter shapes. Monospace gives every character the same width.", options: { default: "Default", readable: "Readable", mono: "Monospace" } },
      /** This build has no sound, so there is nothing to caption. Hide this control until a voice track exists. */
      captions: { label: "Captions", help: "Spoken narration is also shown as text." },
      readAloud: {
        label: "Read aloud",
        help: "Adds a button to briefings and explanations that reads them in your browser's own voice. Nothing depends on it.",
      },
    } satisfies PrefCopy,
    rendererHelp: {
      "3d": "The city and each crisis as a scene. Every control is also a button or a field you can reach with the keyboard.",
      structured: "The same city and crises as headings, lists and fields. No scene is drawn.",
    } satisfies Record<AccessibilityPrefs["renderer"], string>,
    fromDevice: {
      reducedMotion: "On because your device asks for less motion.",
      highContrast: "On because your device asks for more contrast.",
      noWebgl: "This device cannot draw the 3D scene, so structured text is selected.",
    },
    noSound: "This build has no sound.",
    use: A.useSettings,
  },

  settings: {
    title: "Settings",
    workHeading: "How you want to work",
    dataHeading: "Your data",
    keysHeading: "Keyboard",
    keysIntro: "Every screen works with these keys alone.",
    keys: [
      { keys: "Tab, Shift+Tab", does: "Move to the next or previous control" },
      { keys: "Enter, Space", does: "Press the button in focus" },
      { keys: "Arrow keys", does: "Move inside a group of choices, and change a number by 1" },
      { keys: "Escape", does: "Close a dialog or a panel" },
    ],
    noShortcuts: "The game has no single-key shortcuts, so nothing clashes with a screen reader or with voice control.",
    applied: "Changes apply at once and are saved. Your place in the game does not change.",
    on: (label: string) => `${label} on.`,
    off: (label: string) => `${label} off.`,
    set: (label: string, value: string) => `${label}: ${value}.`,
    reset: "Reset settings",
    resetDone: "Settings are back to the defaults. Your progress is unchanged.",
    research: {
      label: "Allow this session to be used for research",
      on: "This session may be used for research.",
      off: "This session is not used for research.",
    },
    stored: "Your session and your settings are saved in this browser only. Nothing is sent anywhere.",
    delete: "Delete this session",
    deleteDialog: {
      title: "Delete this session",
      body: "This removes your progress, your answers and Archive's record from this browser. Your settings stay. It cannot be undone.",
      yes: "Delete session",
      no: "Keep session",
    },
    deleted: "Session deleted.",
    close: "Close settings",
  },

  awakening: {
    title: "The research station",
    sequenceLabel: "Opening sequence",
    /** Narration, one caption each. With motion off they are stills. In the text view they are one list. */
    captions: [
      "You wake in a research station. The emergency lights are on.",
      "The station is empty. Dust covers the instruments.",
      "Outside, the city has stopped working.",
      "The reservoir is low, the grid is dark and the market has run out of stock.",
      "One terminal still has power.",
      "It has kept records, and it wants to compare them with what you do.",
    ],
    /** Alt text for the still behind each caption, in the same order. */
    stills: [
      "A dim room lit by red emergency lights.",
      "Rows of instruments under a layer of dust.",
      "A window onto a city with no lights on.",
      "A low reservoir above dry terraces.",
      "A single terminal with a lit screen.",
      "The terminal's screen, showing a list of records.",
    ],
    transcriptHeading: "What happens",
    play: "Play the sequence",
    pause: "Pause the sequence",
    next: "Next caption",
    previous: "Previous caption",
    skip: "Skip the sequence",
    toTerminal: "Go to the terminal",
    captionOf: (n: number, total: number) => `Caption ${n} of ${total}`,
    ended: "The sequence is over.",
    terminal: {
      title: "Research terminal",
      archiveHeading: "Archive",
      /** Archive introduces itself. Fixed lines. */
      intro: [
        "I am Archive. I kept this station's records, and I can help you bring the city back.",
        "I am a program. What I say is put together from fixed sentences and the numbers in my model. No language model writes it.",
        "When a season goes badly I look for the reason. It can be an idea that is not in place yet, a briefing that was unclear, controls that got in the way, or something I do not cover.",
        "I talk about the task in front of us and what I saw there. I do not rate people, and I never guess at a disability.",
        "I am often unsure. When I am, I say so.",
      ],
      researchHeading: "Research use (optional)",
      research: [
        "Aftermath is a research prototype. If you agree, an anonymous record of this session may be used to study whether the game helps.",
        "The record holds what you do in the simulations, your answers, and which next steps were offered and taken. It holds no name, no e-mail address and no account.",
        "In this build the record stays in this browser. Nothing is sent anywhere, whatever you choose.",
      ],
      consent: "I am 18 or older, and I agree that this session may be used for research.",
      consentOff: "If you leave this off, the game works the same. You can change it in Settings at any time, and you can delete the session there.",
      baselineHeading: "Two questions before you start (optional)",
      baseline:
        "These show where you start from. Answer either, both or neither. Nothing is marked right or wrong here, because the same ideas come up in the crisis. An empty answer is not recorded.",
      recorded: "Recorded. How it compares is shown in Mirror.",
      enter: "Enter the city",
    },
  },

  world: {
    title: "The city",
    intro: (built: number, total: number) => `The city has ${count(total, "district")}. ${count(built, "is", "are")} built so far.`,
    listLabel: "Districts",
    sceneLabel: "The city, seen from above",
    open: (district: string) => `Open ${district}`,
    notBuilt: "Not built yet",
    notBuiltNote: "Designed, and not built. There is nothing to play here yet.",
    next: (step: string) => `Next: ${step}.`,
    states: {
      damaged: { label: "Damaged", symbol: SYMBOL.critical, text: "This district is not working." },
      stabilizing: { label: "Stabilising", symbol: SYMBOL.warning, text: "Recovery has started here." },
      restored: { label: "Restored", symbol: SYMBOL.ok, text: "This district is restored." },
    } satisfies Record<Recovery, { label: string; symbol: string; text: string }>,
    progress: (done: number, total: number) => `${done} of ${total} done`,
    notBuiltSymbol: SYMBOL.none,
    districts: {
      fields: {
        name: "Fields",
        crisis: "Harvest",
        about: "Terraces below the last reservoir. The crisis is about water, nutrients and who gets how much.",
        states: {
          damaged: "The reservoir is low and the terraces are dry.",
          stabilizing: "Water reaches some of the terraces again. The district is not yet secure.",
          restored: "All three terraces are green and the store is full for winter.",
        },
      },
      foundry: {
        name: "Foundry",
        crisis: "Blackout",
        about: "A power grid of generators, substations and loads. The crisis is about power, stored energy and which line carries what.",
        states: {
          damaged: "The yards are dark and one line has failed.",
          stabilizing: "Some yards have power again. The grid is not yet secure.",
          restored: "The clinic and the pump have power all night, and nothing is wasted.",
        },
      },
      exchange: {
        name: "Exchange",
        crisis: "Exchange",
        about: "A market with a budget, stock and prices. The crisis is about what to make, what to charge and what a choice costs.",
        states: {
          damaged: "The market hall is open and the shelves are almost empty.",
          stabilizing: "Some stalls are stocked again. The budget is not yet secure.",
          restored: "The shelves are stocked, the prices hold and the reserve is kept.",
        },
      },
      nexus: { name: "Nexus", crisis: "Nexus", about: "The last problem. Water, energy and budget are decided together, and there is more than one good answer." },
    } satisfies Record<DistrictId, DistrictCopy>,
    view: { left: "Turn the view left", right: "Turn the view right", zoomIn: "Zoom in", zoomOut: "Zoom out", reset: "Reset the view" },
    archive: {
      start: (district: string) => `${district} is the district I can open for you. The others are not built yet.`,
      progress: (district: string, step: string) => `${district} is in progress. Next: ${step}.`,
      restored: (district: string) => `${district} is restored. The other districts are not built yet.`,
    },
  },

  crisis: {
    /** Shown at the top while the season in play is an Echo fork. */
    whatIf: {
      banner: "This is a what-if. It starts from a copy of your own season, and nothing in it is recorded as evidence.",
      back: A.backToEcho,
    },
    /** Shown at the top of the independent season. */
    retry: {
      heading: "An independent season",
      note: "Archive makes no suggestions in this season and no labs are offered. A hint is shown only if you ask, and asking marks this season as assisted.",
      archive: "I stay quiet in this one. If you ask for a hint I give it, and I mark the season as assisted.",
    },
    /** Shown at the top of a second or later try at the same season. */
    repeat: "You have seen this season explained, so this try is recorded as assisted.",
    brief: {
      briefingHeading: "Briefing",
      placeHeading: "The place",
      objectsHeading: "What is here",
      controlsHeading: "How to enter amounts",
      modelHeading: "How this model works",
      modelIntro: "This is a teaching model. These are its rules and what it leaves out.",
      describe: (label: string) => `Describe ${label}`,
      toPlan: "Go to the plan",
      archive: "I stay out of the way until the season is over. Predictions are optional. They let both of us check the reasoning against the result.",
    },
    plan: {
      heading: "Your plan",
      /** Always visible while planning. The same sentence for every plan, so it gives nothing away. */
      noOutcomeYet: "The plan shows what each terrace needs and what you give it. What grows is shown when the season runs.",
      waterLabel: (name: string) => `Water for ${name}, in litres`,
      compostLabel: (name: string) => `Compost for ${name}, in units`,
      /** Visible text of the step buttons, and their full accessible names. */
      add: (step: string) => `Add ${step}`,
      take: (step: string) => `Take ${step}`,
      addTo: (step: string, name: string) => `Add ${step} to ${name}`,
      takeFrom: (step: string, name: string) => `Take ${step} from ${name}`,
      waterLeft: (left: number, total: number) => `Water left to allocate: ${num(left)} of ${amount(total, "L")}`,
      compostLeft: (left: number, total: number) => `Compost left: ${num(left)} of ${count(total, "unit")}`,
      /** Announced after an accepted change. */
      waterSet: (name: string, liters: number, left: number, total: number) =>
        `${name}: water set to ${amount(liters, "L")}. Water left to allocate: ${num(left)} of ${amount(total, "L")}.`,
      compostSet: (name: string, units: number, left: number, total: number) =>
        `${name}: compost set to ${count(units, "unit")}. Compost left: ${num(left)} of ${count(total, "unit")}.`,
      clear: "Clear the plan",
      cleared: "Plan cleared. Every amount is 0.",
      fixedNote: "Once the season starts, the amounts and the predictions are fixed.",
    },
    predict: {
      heading: "Predict the result (optional)",
      intro: "Say what you expect before the season runs. A prediction lets you check your reasoning against the result. Leaving this empty records nothing.",
      valueLabel: (label: string, unit: string) => `${label}, in ${unit}`,
      confidenceLegend: (label: string) => `Confidence in the prediction for ${quote(label)} (optional)`,
      confidence: { low: "Low", medium: "Medium", high: "High" } satisfies Record<Confidence, string>,
      noConfidence: "No answer",
      more: (n: number) => `Predict ${count(n, "more result")}`,
      record: A.recordPrediction,
      recorded: (label: string, value: string, confidence: string | null) =>
        `Prediction recorded: ${label} ${value}${confidence ? `, confidence ${confidence.toLowerCase()}` : ""}. You can change it until the season starts.`,
      empty: "Enter a number first, or leave the prediction out.",
      none: "No prediction recorded.",
      fixed: "Predictions are fixed once the season starts.",
    },
    hint: {
      ask: A.hint,
      heading: "How the model reads your plan",
      /** Everyone sees this dialog before the hint, so the cost is known before it is paid. */
      dialog: {
        title: "Ask for a hint",
        shows: "A hint shows how the model reads your plan as it stands: what limits each terrace and what it would grow.",
        cost: "Asking marks this season as assisted. Archive then treats what the season shows as weaker evidence. Nothing else changes.",
        yes: "Show the hint",
        no: "Go on without a hint",
      },
      shown: "Hint shown. This season is recorded as assisted.",
      /** Stays beside the plan once a hint has been used. */
      tag: "Assisted season",
      live: "The reading follows your plan as you change it.",
      whatIf: "This is a what-if, so asking changes nothing in the record.",
    },
    season: {
      heading: "The season",
      run: A.run,
      runHelp: (left: number) => `Runs the ${count(left, "step")} that ${left === 1 ? "is" : "are"} left.`,
      step: A.step,
      stepHelp: (ticks: number) => `Each step is one of ${ticks} equal parts of the season.`,
      pause: A.pause,
      reset: A.resetSeason,
      progress: (tick: number, max: number) => `Step ${tick} of ${max}`,
      stepLine: (tick: number, max: number, delivered: number, total: number, grown: number) =>
        `Step ${tick} of ${max}. ${num(delivered)} of ${amount(total, "L")} delivered. ${amount(grown, "kg")} grown so far.`,
      running: "The season is running.",
      paused: (tick: number, max: number) => `Paused at step ${tick} of ${max}.`,
      blocked: "One amount was not accepted. Change it before the season starts.",
      /** Patient mode only. Everyone else reads `plan.fixedNote` beside the button. */
      startDialog: {
        title: "Start the season with this plan",
        body: "Once the season starts, the amounts and the predictions are fixed.",
        yes: "Start the season",
        no: "Keep planning",
      },
      resetDialog: {
        title: "Reset the season",
        body: "This returns to an empty plan with no predictions. The running season has shown how the model reads your plan, so this season is then recorded as assisted.",
        bodyWhatIf: "This returns the what-if to an empty plan with no predictions.",
        yes: A.resetSeason,
        no: "Keep this season",
      },
      resetDone: "Season reset. The plan is empty.",
    },
    outcome: {
      heading: "How the season went",
      headline: (met: number, total: number) => `Season complete. ${met} of ${count(total, "goal")} met.`,
      goalsHeading: "Goals",
      predictionHeading: "Your predictions",
      prediction: (label: string, predicted: string, actual: string) => `${label}: you predicted ${predicted}. The season gave ${actual}.`,
      verdict: {
        close: "That is within the margin the game counts as close.",
        over: "The prediction was higher than the result.",
        under: "The prediction was lower than the result.",
      },
      margin: (value: string) => `Close means within ${value}.`,
      confidence: (level: string) => `You marked your confidence as ${level.toLowerCase()}.`,
      noPrediction: "You made no prediction, so nothing is recorded for one.",
      placesHeading: "The place after the season",
      whyHeading: "Why it went this way",
      modelHeading: "How this model works",
      /** The engine marks model notes with this prefix. Lines that carry it go under `modelHeading`, without it. */
      modelNotePrefix: "Model note: ",
      review: "Review this season",
      toTransfer: A.toTransfer,
      toEcho: A.toEcho,
      backToEcho: A.backToEcho,
      again: A.tryAgain,
      againNote: "Another try comes after the explanation, so it is recorded as assisted.",
      city: A.city,
      archive: {
        recorded: (n: number) => `I recorded ${count(n, "thing")} from this season. The review shows each one.`,
        retry: (n: number) => `I recorded ${count(n, "thing")} from this season. Mirror shows each one.`,
        whatIf: "This was a what-if. I recorded nothing from it.",
      },
    },
    /** The engine's message is shown first, as written. These say what to do next, by rejection code. */
    rejected: {
      next: {
        "unknown-action": "That action is not available here. Use the controls on this screen.",
        "bad-params": "Change the value and enter it again.",
        "wrong-phase": "Use the controls shown for this part of the season.",
        "out-of-bounds": "Enter a value inside the range.",
        "unknown-target": "Choose an object from the list.",
        "insufficient-resource": "Lower another amount first, or enter a smaller one.",
      } satisfies Record<RejectCode["code"], string>,
      unchanged: (label: string, value: string) => `${label} is still ${value}.`,
    },
    scene: { label: "The crisis as a scene", objectsLabel: "Objects in the scene" },
    none: { title: "No crisis is open", body: "Choose a district in the city to begin.", action: A.city },
    unavailable: { title: "This crisis cannot run in this build", body: "Its simulation is missing. Nothing you did caused this.", action: A.city },
  },

  review: {
    title: "Review with Archive",
    intro: "This is what I saw in the season, what I make of it, and one thing we could do next. Nothing on this page is a mark.",
    sawHeading: "What I saw",
    accountHeading: "Your account (optional)",
    account: {
      legend: "What got in the way in that season, if anything",
      intro: "You know things about that season that I cannot see. If something got in the way, say so and I will weigh it. Leaving this empty records nothing.",
      /** Keys are the outcomes of the authored `self.clarity` signal. */
      options: {
        clear: "Nothing, it was clear",
        "instructions-unclear": "The instructions were unclear",
        "controls-hard": "The controls were hard to use",
        unsure: "I am not sure",
      } as Record<string, string>,
      submit: A.tellArchive,
      once: "Your account is recorded once and cannot be changed afterwards.",
      recorded: "Recorded.",
    },
    readingHeading: "What I make of it",
    weighingHeading: "The explanations I am weighing",
    weighingNote: "Each one is a possible reason the season went the way it did. Their chances add up to 100%.",
    showAll: (n: number) => `Show all ${n} explanations`,
    numbers: A.showNumbers,
    hideNumbers: A.hideNumbers,
    ruleHeading: "When I name an explanation and when I hold back",
    stepHeading: "A next step",
    whyHeading: "Why this one",
    skipHeading: "If you skip it",
    start: A.startStep,
    startNamed: (title: string) => `${A.startStep}: ${title}`,
    skip: "Skip this step",
    skipped: (next: string | null) => (next ? `Skipped. I now suggest ${quote(next)}.` : "Skipped. I have nothing else to suggest."),
    othersHeading: "Other steps you can choose",
    othersNote: "You can start any of these yourself. They are in my order, with my reason beside each one.",
    done: "Done",
    moveOnHeading: "Or move on",
    moveOnNote: "None of the steps above is required.",
    toRetry: A.toRetry,
    toRetryNote: "The retry season has different numbers. I make no suggestions there.",
    toEcho: A.toEcho,
    toEchoNote: "Go back to a decision and try it another way. Nothing in Echo is recorded as evidence.",
    again: A.tryAgain,
    againNote: "Another try comes after the explanation, so it is recorded as assisted.",
    mirror: A.openMirror,
    empty: { title: "Nothing to review yet", body: "A review needs a finished season. Run one first.", action: A.city },
  },

  intervention: {
    kind: { lab: "Lab", probe: "One question", clarification: "Another view", "worked-example": "Worked example" } satisfies Record<Intervention["kind"], string>,
    /** What a step asks for, used in Archive's reason. */
    kindLong: {
      lab: "a lab with one prediction, then the experiment",
      probe: "one question",
      clarification: "the same task shown another way",
      "worked-example": "a worked example, then one question of your own",
    } satisfies Record<Intervention["kind"], string>,
    whyHeading: "Why Archive suggested this",
    chosenByYou: "You chose this step yourself.",
    back: A.backToReview,
    done: "Done. Archive has recorded it.",
    again: "You have done this step. Opening it again records nothing new.",
    lab: {
      setupHeading: "The setup",
      predictHeading: "Predict first",
      predictNote: "Choose what you expect before the experiment runs. The choice is recorded once. You can go on without predicting, and then nothing is recorded.",
      record: A.recordPrediction,
      skipPrediction: "Go on without predicting",
      recorded: (label: string) => `Prediction recorded: ${label}`,
      experimentHeading: "The experiment",
      run: "Run the experiment",
      reset: "Reset the experiment",
      resultHeading: "What happened",
      matched: "The result matches your prediction.",
      differed: (label: string) => `The result differs from your prediction. The lab shows: ${label}`,
      showsHeading: "What the lab shows",
      modelNote: "Like the crisis, this lab is a simplified model.",
      notBuilt: { title: "This lab is not built yet", body: "Its experiment is missing from this build. You can go back and choose another step." },
    },
    /** Result sentences for the labs that exist. Other lab types have no copy yet. */
    labs: {
      "ratio-blocks": {
        amountLabel: (basin: string) => `Blocks for ${basin}`,
        left: (left: number, total: number) => `Blocks left: ${left} of ${total}`,
        basin: (label: string, need: number, given: number) =>
          `${label} needs ${need} and gets ${given}. ${given === need ? "It is full and nothing spills." : given > need ? `It is full and ${count(given - need, "block spills", "blocks spill")} over.` : `It is ${count(need - given, "block")} short.`}`,
        summary: (short: number, spilled: number) =>
          short === 0 && spilled === 0
            ? "Every basin is full and nothing spills."
            : `${count(short, "basin is", "basins are")} short and ${count(spilled, "block spills", "blocks spill")} over.`,
      },
      "limiting-factor": {
        waterLabel: "Water, as a percentage of what the seedling needs",
        nutrientLabel: "Nutrients, as a percentage of what the seedling needs",
        result: (water: number, nutrients: number) => {
          const w = Math.min(100, water);
          const n = Math.min(100, nutrients);
          return w === n
            ? `Water and nutrients both cover ${w}% of need, so growth reaches ${w}% of full growth.`
            : `Water covers ${w}% of need and nutrients cover ${n}%. Growth reaches ${Math.min(w, n)}% of full growth, set by the ${w < n ? "water" : "nutrients"}.`;
        },
      },
      depletion: {
        drawLabel: "Drawn each day, in litres",
        inflowLabel: "Flowing in each day, in litres",
        tableCaption: "Water in the reservoir, day by day",
        result: (stock: number, draw: number, inflow: number) => {
          const net = draw - inflow;
          return net <= 0
            ? `Each day ${amount(draw, "L")} goes out and ${amount(inflow, "L")} comes in. The reservoir does not fall, so it does not empty.`
            : `Each day ${amount(draw, "L")} goes out and ${amount(inflow, "L")} comes in, so the reservoir falls by ${amount(net, "L")} a day. ${amount(stock, "L")} is gone after ${count(Math.ceil(stock / net), "day")}.`;
        },
      },
      "percent-change": {
        result: (start: number, cut: number, rise: number) => {
          const low = (start * (100 - cut)) / 100;
          const end = (low * (100 + rise)) / 100;
          return `A ${cut}% cut takes ${amount(start, "credits")} to ${amount(low, "credits")}. A ${rise}% rise of that takes it to ${amount(end, "credits")}.`;
        },
      },
      "supply-demand": {
        result: (price: number, wanted: number, shelf: number) => {
          const sold = Math.min(wanted, shelf);
          return `At ${amount(price, "credits")}, ${num(wanted)} are wanted and ${num(sold)} are sold, for ${amount(sold * price, "credits")}.`;
        },
      },
      "budget-tradeoff": {
        result: (spent: number, budget: number, profit: number) =>
          spent > budget ? `The plan costs ${amount(spent, "credits")}, more than the budget of ${amount(budget, "credits")}.` : `The plan costs ${amount(spent, "credits")} of ${amount(budget, "credits")} and gains ${amount(profit, "credits")}.`,
      },
      "power-energy": {
        result: (storeKwh: number, drawKw: number) =>
          drawKw <= 0
            ? `Nothing is drawn, so the store of ${amount(storeKwh, "kWh")} stays full.`
            : `${amount(storeKwh, "kWh")} divided by ${amount(drawKw, "kW")} is ${Number.isInteger(storeKwh / drawKw) ? count(storeKwh / drawKw, "hour") : `${(storeKwh / drawKw).toFixed(1)} hours`}. That is how long the store lasts.`,
      },
      "dependency-trace": {
        result: (dark: string, cause: string) => `${dark} is dark because ${cause} carries nothing. Everything fed through it is dark too.`,
      },
      bottleneck: {
        result: (lineKw: number, demandKw: number) =>
          demandKw <= lineKw
            ? `The line can carry ${amount(lineKw, "kW")} and the loads need ${amount(demandKw, "kW")}, so all of it fits.`
            : `The line can carry ${amount(lineKw, "kW")} and the loads need ${amount(demandKw, "kW")}, so ${amount(demandKw - lineKw, "kW")} does not fit. More generation does not change that.`,
      },
    } satisfies Partial<Record<LabType, object>>,
    check: {
      heading: "One question",
      record: A.recordAnswer,
      once: "The first answer is the one that is recorded. It cannot be changed afterwards.",
      numberLabel: (unit: string) => `Your answer, in ${unit}`,
      invalidNumber: "Enter a number, for example 150.",
      choose: "Choose one answer first.",
      resultHeading: "How it compares",
      yourAnswer: (answer: string) => `Your answer: ${answer}`,
      rubricHeading: "What the rubric looks for",
      explanationHeading: "Worked answer",
      practice: "Try it again for practice",
      practiceNote: "Practice tries are not recorded.",
    },
    clarify: {
      sameBriefing: "This is the same briefing with the same numbers, laid out as a list.",
      tryHeading: "Enter the amounts here",
      tryNote: "These fields are for trying the layout. They do not change your season.",
      alreadyStructured: "You already enter amounts in number fields, so there is no other layout to show here. If something about the controls is in the way, Settings has more options.",
      legend: "Compared with before, entering amounts this way was",
      /** Keys are the outcomes of the authored `self.controls` signal. */
      options: { easier: "Easier", same: "About the same", harder: "Harder" } as Record<string, string>,
      submit: A.tellArchive,
    },
    /** Archive asks before it changes a setting. Nothing changes unless a button here is pressed. */
    offer: {
      afterControls: "You said this way was easier. The structured view works like this in every crisis. I only switch if you choose it.",
      afterTable:
        "You answered that from the list. It may be the layout that made it clearer, or it may be the second look. I cannot tell which. If the list reads better to you, the structured view lays out every crisis this way.",
      use: "Use the structured view",
      keep: "Keep the current view",
      changed: "Structured view on. You can change it in Settings.",
      kept: "Nothing changed.",
    },
    worked: {
      stepsHeading: "Worked example",
      tryHeading: "Now one of your own",
      assisted: "This answer follows a worked example, so it is recorded as assisted.",
    },
    missing: { title: "This step is missing from this build", body: "You can go back and choose another one.", action: A.backToReview },
  },

  echo: {
    title: "Echo",
    intro: "Go back to a decision in your own season, change it, and compare the two results.",
    archive: "A fork is a what-if. I record nothing from it as evidence. If a fork meets every goal, the district counts that as a plan that works.",
    timelineHeading: "Your decisions, in order",
    start: "The start of the season, before any decision",
    finished: "Your finished plan",
    ran: "The season ran",
    fork: "Fork from here",
    /** Accessible name of a row's fork button. */
    forkFrom: (decision: string) => `Fork from here: ${decision}`,
    forkFinished: "Fork from your finished plan",
    forkNote: "A fork starts with every decision up to and including the one you pick. You can change any of them before you run it.",
    /** The label a new fork is given. */
    forkLabel: (n: number) => `Fork ${n}`,
    /** Shown in place of the engine's label for the learner's own line. */
    own: "Your own season",
    forksHeading: "Your forks",
    noForks: "No forks yet. Pick a decision above to make one.",
    openFork: (label: string) => `Open ${label}`,
    forkState: {
      notRun: "Not run yet",
      ran: (met: number, total: number) => `Run. ${met} of ${count(total, "goal")} met.`,
    },
    compareHeading: "Two seasons side by side",
    compareA: "Compare",
    compareB: "with",
    goalsCaption: "Goals in each season",
    resultsCaption: "Results in each season",
    planCaption: "What differs in each place",
    col: { what: "What", difference: "Difference" },
    /** One line of the textual diff. `delta` is null for values that are not numbers. */
    diff: (label: string, a: string, b: string, aName: string, bName: string, delta: number | null, unit: string) =>
      `${label}. ${aName}: ${a}. ${bName}: ${b}${delta === null || delta === 0 ? "" : `, ${amount(Math.abs(delta), unit)} ${delta > 0 ? "more" : "less"}`}.`,
    same: "The two seasons came out the same. Nothing the model tracks is different.",
    needsTwo: "Run a fork to have something to compare.",
    unfinished: "This fork has not run yet, so there is nothing to compare.",
    leave: { review: A.backToReview, transfer: A.toTransfer, crisis: "Back to the season" },
    empty: { title: "Nothing to go back to yet", body: "Echo needs a finished season. Run one first.", action: A.city },
  },

  transfer: {
    title: "The same ideas in other settings",
    intro: (problems: number, last: number) =>
      `${count(problems, "problem")} in other settings and ${count(last, "last question")}. Answer any, all or none. An empty answer is not recorded.`,
    held: "How your answers compare is shown for all of them together, so that one worked answer cannot give away the next.",
    archive: "I stay quiet here too. Where a hint exists you can ask for it, and it marks that answer as assisted.",
    problemsHeading: "Problems in other settings",
    lastHeading: "Last questions",
    questionOf: (n: number, total: number) => `Question ${n} of ${total}`,
    hint: A.hint,
    hintNote: "A hint marks this answer as assisted.",
    hintShown: "Hint shown. This answer is recorded as assisted.",
    amountLabel: (label: string, unit: string) => `${label}, in ${unit}`,
    totalSoFar: (sum: number, unit: string) => `Total entered: ${amount(sum, unit)}`,
    record: A.recordAnswer,
    once: "The first answer is the one that is recorded. It cannot be changed afterwards.",
    recorded: "Recorded.",
    invalid: "Enter a number in every field of this question first.",
    compare: "Show how the answers compare",
    /** Shown before the comparison when some questions are still open. */
    compareDialog: {
      title: "Show how the answers compare",
      body: (open: number) =>
        `${count(open, "question is", "questions are")} not answered. ${open === 1 ? "It stays" : "They stay"} open. An answer given after this is recorded as assisted, because the worked answers are on the page.`,
      yes: "Show how the answers compare",
      no: "Keep answering",
    },
    resultsHeading: "How your answers compare",
    yourAnswer: (answer: string) => `Your answer: ${answer}`,
    notAnswered: "Not answered. Nothing is recorded.",
    lateNote: "An answer given now is recorded as assisted.",
    rubricHeading: "What the rubric looks for",
    explanationHeading: "Worked answer",
    toDistrict: A.toDistrict,
  },

  restored: {
    title: (district: string, state: Recovery) => (state === "restored" ? `${district} is restored` : `${district} is not restored yet`),
    why: {
      restored: "All three parts are done.",
      stabilizing: "Recovery has started. The parts below are still open.",
      damaged: "Nothing is done here yet. The parts below are open.",
    } satisfies Record<Recovery, string>,
    milestonesHeading: "What restores this district",
    rule: "Restoration follows what was done in the simulations and the transfer problems. It says nothing about the person playing.",
    notYet: "Nothing is closed. Every part stays open, now or later.",
    shownHeading: "What the evidence shows",
    shownNote: "Each idea is listed under what the evidence shows so far. Mirror has the evidence itself.",
    othersHeading: "The other districts",
    others: "They are not built yet.",
    again: A.tryAgain,
    againNote: "Another try comes after the explanation, so it is recorded as assisted. It still counts for the district.",
    mirror: A.openMirror,
    city: A.city,
  },

  mirror: {
    title: "Mirror",
    intro: "What the evidence shows so far, one idea at a time. This page is for you. There is no score and no ranking, and nobody is compared with anybody.",
    honesty: HONESTY_LINE,
    ideasHeading: "Ideas in this district",
    bands: { none: "No evidence yet", forming: "Still forming", developing: "Developing", demonstrated: "Demonstrated" } satisfies Record<Band, string>,
    bandMeaning: {
      none: "Nothing has tested this idea yet.",
      forming: "On balance, the evidence does not show this idea in use yet.",
      developing: "On balance, the evidence shows this idea in use. It is not yet firm, or not yet without support.",
      demonstrated: "The evidence shows this idea in use without support.",
    } satisfies Record<Band, string>,
    bandSymbol: { none: SYMBOL.none, forming: SYMBOL.critical, developing: SYMBOL.warning, demonstrated: SYMBOL.ok } satisfies Record<Band, string>,
    evidenceHeading: "The evidence",
    support: { independent: "Independent", available: "Support available", assisted: "Assisted" } satisfies Record<Support, string>,
    supportMeaning: {
      independent: "No hint or example was used, and no suggestion was on offer.",
      available: "Labs, hints or Archive's suggestions were available.",
      assisted: "A hint, a worked example or an earlier explanation came first.",
    } satisfies Record<Support, string>,
    sureHeading: "How sure this is",
    nextHeading: "A next step",
    numbers: A.showNumbers,
    hideNumbers: A.hideNumbers,
    readingHeading: "Archive's reading of the crisis",
    next: {
      demonstrated: "Nothing more is needed here. The labs stay open in case you want them.",
      independentAhead: "The retry season and the transfer problems test this without support.",
      step: (title: string) => `A step on this idea is open: ${quote(title)}.`,
      nothing: "No further task in this district covers this idea yet.",
      duringIndependent: "Steps open again after the independent tasks.",
    },
    start: A.startStep,
    research: { on: "You allowed this session to be used for research. You can turn that off in Settings.", off: "This session is not used for research." },
    stored: "Everything on this page is saved in this browser only.",
    empty: "Nothing here yet. This page fills in as you play. No evidence is not a mark against anything.",
    close: "Close Mirror",
  },

  about: {
    title: "About Aftermath",
    whatHeading: "What this is",
    what: [
      "Aftermath is a learning game about a city that has stopped working. You bring it back one crisis at a time, and when a season goes badly the game tries to find out why.",
      "A wrong answer has more than one possible cause: an idea that is not in place yet, a briefing that was unclear, controls that got in the way, or plain uncertainty. The game keeps each of those open and weighs it against what it has seen.",
    ],
    simulationHeading: "The simulations",
    simulation: [
      "Each crisis is a teaching model with stated simplifications. Its rules, and what it leaves out, are listed in the crisis under “How this model works”.",
      "None of them is a forecast for a real farm, grid or market.",
      "Every run is deterministic. The same plan always gives the same result.",
    ],
    learnerHeading: "The learner model",
    learner: [
      "For each idea the game keeps a running estimate that moves with every answer. A correct answer with help counts for less than one without. The method is called Bayesian knowledge tracing.",
      "The estimate is shown as a coarse band because it is not precise enough for more.",
      HONESTY_LINE,
      "The model never uses speed, the number of clicks, access settings or assistive technology as evidence.",
    ],
    archiveHeading: "Archive",
    archive: [
      "Archive is the research companion. It is a program, and its lines are put together by code from fixed sentences and the model's numbers. No language model writes them, and the game does not need one.",
      "It names a likely cause only when one explanation is clearly ahead, and it says so when none is.",
      "It reasons about this task only. It does not rate anyone's ability, and it never infers a disability.",
      "It scores each possible next step by how much the result would narrow down the explanations, how much it bears on what the evidence has not shown yet, and how much effort it asks. If the reasoning looks sound, it offers nothing and the next season is open.",
    ],
    explanations: (labels: readonly string[]) => `It weighs ${labels.length} explanations: ${list(labels.map(quote))}.`,
    notHeading: "What this is not",
    not: [
      "No learner has used Aftermath yet. Nothing here shows that it helps anyone learn.",
      "The simulations are teaching models with stated simplifications.",
      "The learning model's parameters were authored, not measured.",
      "The accessibility target is WCAG 2.2 AA. There has been no audit and no test with assistive technology, so no conformance is claimed.",
    ],
    dataHeading: "Your data",
    data: "This build keeps your session in this browser and sends nothing anywhere. Settings has the control that deletes it.",
    builtHeading: "How it was built",
    built: ["Made for ConstructEd 2026.", "Built with substantial help from AI coding tools.", "The core game runs without any paid service or language model."],
    licencesHeading: "Licences",
    licences: "Everything the game ships that someone else made is listed here with its source and its licence.",
    licencesEmpty: "The licence list has not been generated for this build.",
    licenceRow: (name: string, source: string, licence: string) => `${name}. Source: ${source}. Licence: ${licence}.`,
    parametersHeading: "The model's numbers",
    parametersNote: "Every number in these tables was set by hand.",
    ideasCaption: "Authored parameters for each idea",
    ideaCols: { idea: "Idea", prior: "Starting estimate", slip: "Chance of a slip", guess: "Chance of a guess", transit: "Chance of learning in one step" },
    rulesCaption: "Authored rules for Archive",
    rules: {
      abstainBelow: "Lowest chance at which an explanation can be named",
      minMargin: "Lead it needs over the next explanation",
      maxProbes: "Most labs and check questions Archive suggests in one crisis",
      relevanceWeight: "Weight of relevance in a step's score",
      burdenWeight: "Weight of effort in a step's score",
    },
    close: "Close About",
  },

  common: {
    loading: { app: "Loading the game.", session: "Opening your saved session.", scene: "Loading the 3D scene. The controls below already work." },
    error: {
      content: { title: "The game's content did not load", body: "Reload the page. If this keeps happening, this build is broken. Nothing you did caused it.", action: A.reload },
      scene: {
        title: "The 3D scene could not start",
        body: "The structured view is on instead. It has the same state, the same actions and the same goals.",
        action: "Try the 3D scene again",
      },
      session: {
        title: "The saved session could not be read",
        body: "It may come from an older version of the game. You can begin a new session, which replaces it.",
        action: "Begin",
      },
      storage: "This browser is not letting the game save. You can still play. Progress is lost when this tab closes.",
      unknown: { title: "Something in the game stopped working", body: "Reload the page. Your saved progress is kept.", action: A.reload },
    },
    dialog: { close: A.close },
  },
} as const;

export type Copy = typeof en;
