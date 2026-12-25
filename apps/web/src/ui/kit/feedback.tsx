import { useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import type { Entity } from "@aftermath/simulation";
import "../../styles/index.js";
import "./feedback.css";
import { Icon, StatusSymbol } from "./icons.js";
import { Heading } from "./layout.js";
import { cx } from "./util.js";

const CALLOUTS = {
  note: { icon: "note", label: "Note" },
  caution: { icon: "caution", label: "Caution" },
  model: { icon: "model", label: "Model note" },
} as const;

export interface CalloutProps extends ComponentProps<"div"> {
  /** note: worth knowing. caution: read before acting. model: what the simulation leaves out. */
  tone?: keyof typeof CALLOUTS;
}

/**
 * A boxed aside with its kind written out. Every lesson's simplifications go in a model note.
 * <Callout tone="model">Water above what a field needs runs off.</Callout>
 */
export function Callout({ tone = "note", className, children, ...rest }: CalloutProps) {
  const { icon, label } = CALLOUTS[tone];
  return (
    <div {...rest} role="note" className={cx("k-callout", className)} data-tone={tone}>
      <Icon name={icon} />
      <div className="k-callout__text">
        <p className="k-callout__label">{label}</p>
        {children}
      </div>
    </div>
  );
}

const STATUS_WORDS: Record<Entity["status"], string> = { ok: "OK", warning: "Warning", critical: "Critical", inactive: "Inactive" };

export interface StatusTagProps {
  status: Entity["status"];
  /** The word for this state. Entity.statusText can be passed as it is: its leading symbol is replaced by the drawn one. */
  children?: string;
}

/**
 * A status as a shape and a word, never as a colour alone.
 * <StatusTag status={entity.status}>{entity.statusText}</StatusTag>
 */
export function StatusTag({ status, children }: StatusTagProps) {
  return (
    <span className="k-status" data-status={status}>
      <StatusSymbol status={status} />
      <span>{(children ?? STATUS_WORDS[status]).replace(/^[●◆▲○]\s*/u, "")}</span>
    </span>
  );
}

export interface EmptyStateProps {
  /** What is missing, said plainly. */
  title: string;
  /** What the learner can do now. Required: an empty view always points somewhere. */
  next: ReactNode;
  /** The control that does it, when there is one. */
  action?: ReactNode;
}

/**
 * Shown where content will be once there is some.
 * <EmptyState title="No runs to compare yet" next="Run the season once, then change one decision." />
 */
export function EmptyState({ title, next, action }: EmptyStateProps) {
  return (
    <div className="k-state" data-kind="empty">
      <Heading className="k-state__title">{title}</Heading>
      <p className="k-state__next">{next}</p>
      {action && <div className="k-state__action">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps extends EmptyStateProps {
  /** The engine's or the browser's own message, shown as written. */
  detail?: string;
}

/**
 * Shown where content should be and something stopped it. Says what happened, then what to do.
 * It is announced once when it appears.
 * <ErrorState title="The plan was not accepted" detail={result.error} next="Lower one amount, then run again." />
 */
export function ErrorState({ title, detail, next, action }: ErrorStateProps) {
  useEffect(() => announce(title), [title]);
  return (
    <div className="k-state" data-kind="error">
      <Heading className="k-state__title">
        <Icon name="critical" />
        <span>{title}</span>
      </Heading>
      {detail && <p className="k-state__detail">{detail}</p>}
      <p className="k-state__next">{next}</p>
      {action && <div className="k-state__action">{action}</div>}
    </div>
  );
}

/*
 * Announcer: one polite live region for the whole app, fed through a short queue.
 * A message stays in the region for a window before the next one replaces it, so a screen reader
 * has time to speak it. At most three messages wait; when more arrive the oldest waiting one is
 * dropped, because the newest state is the one that matters. A message that repeats the one
 * before it is skipped. After the last message the region empties.
 */
const WINDOW_MS = 1500;
const PATIENT_WINDOW_MS = 4000;
const MAX_WAITING = 3;

let current = "";
let waiting: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function advance(): void {
  const next = waiting.shift();
  current = next ?? "";
  listeners.forEach((listener) => listener());
  const patient = document.documentElement.dataset.patient === "on";
  timer = next === undefined ? undefined : setTimeout(advance, patient ? PATIENT_WINDOW_MS : WINDOW_MS);
}

/** Tell screen reader users that something changed, without moving focus. Needs one <Announcer /> on the page. */
export function announce(message: string): void {
  const text = message.trim();
  if (!text || text === (waiting.at(-1) ?? current)) return;
  waiting.push(text);
  if (waiting.length > MAX_WAITING) waiting.shift();
  if (timer === undefined) advance();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The live region itself. Render exactly one, near the root of the app. It draws nothing. */
export function Announcer() {
  const text = useSyncExternalStore(
    subscribe,
    () => current,
    () => "",
  );
  return (
    <div className="k-visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {text}
    </div>
  );
}
