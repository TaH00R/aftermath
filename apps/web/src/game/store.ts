// The one store the screens read and write. It holds the session, saves it locally after every change,
// and exposes the session functions as actions. All game rules live in session.ts and the engine.
import type { AccessibilityPrefs, DistrictId } from "@aftermath/contracts";
import type { AnswerResult, Confidence, RejectCode } from "@aftermath/simulation";
import { create } from "zustand";
import * as S from "./session.js";

/** The name is from the first version and stays, so older saves are found. The version is inside the save. */
const KEY = "aftermath.session.v1";
const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // storage can be blocked; the game still runs, it just cannot be continued later
  }
};
const newId = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `local-${Date.now().toString(36)}`);

function load(): { session: S.Session; restored: boolean; kept: boolean } {
  const raw = storage()?.getItem(KEY);
  if (raw) {
    try {
      const session = S.restore(JSON.parse(raw));
      if (session) return { session, restored: true, kept: false };
    } catch {
      /* unreadable save: start fresh below */
    }
    // Kept aside before the next change saves over it: a later version may open it again.
    try {
      storage()?.setItem(`${KEY}.unrestored`, raw);
      return { session: S.newSession(newId()), restored: false, kept: true };
    } catch {
      /* no room to keep it */
    }
  }
  return { session: S.newSession(newId()), restored: false, kept: false };
}

export type Overlay = "settings" | "mirror" | "about" | null;

export interface Game {
  session: S.Session;
  /** A saved session was found and passed its checks. */
  hasSave: boolean;
  /** A save was found that this version cannot open. It is kept aside, not used. */
  oldSave: boolean;
  /** Could not write to local storage: progress will not survive closing the tab. */
  unsaved: boolean;
  overlay: Overlay;
  /** The engine's last rejection, to show beside the control that caused it. Cleared by the next accepted action. */
  rejection: RejectCode | null;

  open(overlay: Overlay): void;
  /** Begin from the landing screen, keeping the chosen settings. */
  begin(): void;
  /** Continue a saved session where it was left. */
  resume(): void;
  /** Forget everything stored on this device except the settings, or the settings too. */
  erase(keepPrefs: boolean): void;
  setPrefs(patch: Partial<AccessibilityPrefs>): void;
  setConsent(consent: boolean): void;
  goTo(phase: S.Phase): void;
  enterDistrict(district: DistrictId): void;
  /** Start a fresh attempt at a scenario. A second attempt at numbers already seen is assisted evidence. */
  startAttempt(scenarioId: string): void;
  startFinale(): void;
  startPractice(district: DistrictId): void;
  /** Send a command to the simulation. Returns the engine's rejection, or null when it was accepted. */
  act(action: unknown): RejectCode | null;
  /** Put an object in focus, or none. Both views share it. */
  select(objectId: string | null): void;
  /** Write down what an object shows now. */
  takeReadings(objectId: string): void;
  /** Say what holds an object back, and which readings say so. */
  claim(objectId: string, claim: { causeId: string; readingIds: readonly string[]; confidence?: Confidence | null }): void;
  askForHelp(): void;
  leaveOutcome(): void;
  tryAgain(): void;
  startRetry(): void;
  openIntervention(id: string): void;
  skipIntervention(id: string): void;
  closeIntervention(): void;
  predictInLab(interventionId: string, optionId: string): void;
  finishLab(interventionId: string): void;
  showHint(assessmentId: string): void;
  /** Check an answer against the authored rubric and record it. */
  answer(assessmentId: string, value: unknown): AnswerResult | null;
  selfReport(refId: string, signalId: string, outcome: string): void;
  openEcho(): void;
  forkAt(index: number, label: string): void;
  selectBranch(branchId: string): void;
  closeEcho(): void;
}

const initial = load();

export const useGame = create<Game>()((set, get) => {
  const apply = (fn: (s: S.Session) => S.Session) => set((g) => ({ session: fn(g.session) }));
  return {
    session: initial.restored ? { ...initial.session } : initial.session,
    hasSave: initial.restored && initial.session.phase !== "landing",
    oldSave: initial.kept,
    unsaved: false,
    overlay: null,
    rejection: null,

    open: (overlay) => set({ overlay }),
    begin: () => set((g) => ({ session: { ...S.newSession(newId(), g.session.prefs), phase: "access" }, hasSave: false, rejection: null })),
    resume: () => set({ hasSave: false }),
    erase: (keepPrefs) => set((g) => ({ session: S.newSession(newId(), keepPrefs ? g.session.prefs : undefined), hasSave: false, rejection: null, overlay: null })),
    setPrefs: (patch) => apply((s) => S.setPrefs(s, patch)),
    setConsent: (consent) => apply((s) => S.setConsent(s, consent)),
    goTo: (phase) => apply((s) => S.goTo(s, phase)),
    enterDistrict: (district) => apply((s) => S.enterDistrict(s, district)),
    startFinale: () => apply(S.startFinale),
    startPractice: (district) => apply((s) => S.startPractice(s, district)),
    startAttempt: (scenarioId) => apply((s) => S.startAttempt(s, scenarioId)),
    act: (action) => {
      const r = S.act(get().session, action);
      set({ session: r.session, rejection: r.error });
      return r.error;
    },
    select: (objectId) => apply((s) => S.select(s, objectId)),
    takeReadings: (objectId) => apply((s) => S.takeReadings(s, objectId)),
    claim: (objectId, c) => apply((s) => S.claim(s, objectId, c)),
    askForHelp: () => apply(S.askForHelp),
    leaveOutcome: () => apply(S.leaveOutcome),
    tryAgain: () => apply(S.tryAgain),
    startRetry: () => apply(S.startRetry),
    openIntervention: (id) => apply((s) => S.openIntervention(s, id)),
    skipIntervention: (id) => apply((s) => S.skipIntervention(s, id)),
    closeIntervention: () => apply(S.closeIntervention),
    predictInLab: (interventionId, optionId) => apply((s) => S.predictInLab(s, interventionId, optionId)),
    finishLab: (interventionId) => apply((s) => S.finishLab(s, interventionId)),
    showHint: (assessmentId) => apply((s) => S.showHint(s, assessmentId)),
    answer: (assessmentId, value) => {
      const r = S.answer(get().session, assessmentId, value);
      set({ session: r.session });
      return r.result;
    },
    selfReport: (refId, signalId, outcome) => apply((s) => S.selfReport(s, refId, signalId, outcome)),
    openEcho: () => apply(S.openEcho),
    forkAt: (index, label) => apply((s) => S.forkAt(s, index, label)),
    selectBranch: (branchId) => apply((s) => S.selectBranch(s, branchId)),
    closeEcho: () => apply(S.closeEcho),
  };
});

// Another tab saved: this one reloads and offers that save, so it never writes its older session over the newer one.
if (typeof window !== "undefined") window.addEventListener("storage", (e) => void (e.key === KEY && e.newValue !== null && location.reload()));

// Save after every change. A saved session at the landing screen is offered as "Continue", never resumed silently.
useGame.subscribe((g, prev) => {
  if (g.session === prev.session) return;
  try {
    storage()?.setItem(KEY, JSON.stringify(g.session));
    if (g.unsaved) useGame.setState({ unsaved: false });
  } catch {
    if (!g.unsaved) useGame.setState({ unsaved: true });
  }
});
