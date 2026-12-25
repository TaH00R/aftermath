import { createContext, useContext, useId, useState, type ComponentProps, type ReactNode } from "react";
import "../../styles/index.js";
import "./layout.css";
import { Icon } from "./icons.js";
import { cx } from "./util.js";

/** Text for assistive technology only. <VisuallyHidden>, done</VisuallyHidden> */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="k-visually-hidden">{children}</span>;
}

export interface UnitProps extends ComponentProps<"span"> {
  /** The unit as written: "L". */
  unit: string;
  /** The unit as spoken: "litres". Read in place of the short form. */
  unitLabel?: string;
}

/** A unit beside a number: short for the eye, whole for the ear. 640 <Unit unit="L" unitLabel="litres" /> */
export function Unit({ unit, unitLabel, ...rest }: UnitProps) {
  return (
    <span {...rest}>
      {unitLabel ? (
        <>
          <span aria-hidden="true">{unit}</span>
          <VisuallyHidden>{unitLabel}</VisuallyHidden>
        </>
      ) : (
        unit
      )}
    </span>
  );
}

/*
 * Heading levels follow nesting, so a screen never types h2 or h3 by hand. A screen's title is the
 * h1 (TopBar renders it), a Panel under it is h2, a Section in that Panel is h3, and so on.
 */
const LevelContext = createContext(2);

/** Sets the level for the kit headings inside it. Needed only where nesting does not show it, such as a portal. */
export function HeadingLevel({ level, children }: { level: number; children: ReactNode }) {
  return <LevelContext value={level}>{children}</LevelContext>;
}

/** A heading at the level its place in the page calls for. The size comes from the class, not the level. */
export function Heading({ className, children, ...rest }: ComponentProps<"h2">) {
  const Tag = `h${Math.min(useContext(LevelContext), 6)}` as "h2";
  return (
    <Tag {...rest} className={cx("k-heading", className)}>
      {children}
    </Tag>
  );
}

export interface PanelProps extends Omit<ComponentProps<"section">, "title"> {
  title: string;
  /** Controls that act on the whole panel, shown beside its title. */
  actions?: ReactNode;
}

/**
 * A named region of a screen, opaque so it reads over the 3D scene. It is a landmark: use it for
 * the few main areas of a screen, and Section for the parts inside one.
 * <Panel title="Reservoir">...</Panel>
 */
export function Panel({ title, actions, className, children, ...rest }: PanelProps) {
  const id = useId();
  const level = useContext(LevelContext);
  return (
    <section {...rest} className={cx("k-panel", className)} aria-labelledby={id}>
      <header className="k-panel__head">
        <Heading id={id} className="k-panel__title">
          {title}
        </Heading>
        {actions && <div className="k-panel__actions">{actions}</div>}
      </header>
      <div className="k-panel__body">
        <LevelContext value={level + 1}>{children}</LevelContext>
      </div>
    </section>
  );
}

export interface SectionProps extends Omit<ComponentProps<"section">, "title"> {
  title: string;
}

/** A titled part of a Panel or of a page. Sections that follow each other are ruled apart. */
export function Section({ title, className, children, ...rest }: SectionProps) {
  const level = useContext(LevelContext);
  return (
    <section {...rest} className={cx("k-section", className)}>
      <Heading className="k-section__title">{title}</Heading>
      <LevelContext value={level + 1}>{children}</LevelContext>
    </section>
  );
}

export interface TopBarProps extends Omit<ComponentProps<"header">, "title"> {
  /** The screen's name. Rendered as the page's one h1. */
  title: string;
  /** What comes before the title: the game's mark, or a way back. */
  lead?: ReactNode;
  /** Controls that are available on every screen, such as Settings. */
  children?: ReactNode;
}

/** The banner of a screen. <TopBar title="Harvest"><Button>Settings</Button></TopBar> */
export function TopBar({ title, lead, className, children, ...rest }: TopBarProps) {
  return (
    <header {...rest} className={cx("k-topbar", className)}>
      {lead}
      <h1 className="k-topbar__title">{title}</h1>
      {children && <div className="k-topbar__actions">{children}</div>}
    </header>
  );
}

/**
 * The first thing in the tab order: jumps past the banner. The target needs an id and tabIndex={-1}.
 * <SkipLink target="main" /> ... <main id="main" tabIndex={-1}>
 */
export function SkipLink({ target, children = "Skip to content" }: { target: string; children?: ReactNode }) {
  return (
    <a className="k-skip" href={`#${target}`}>
      {children}
    </a>
  );
}

export interface DisclosureProps extends Omit<ComponentProps<"details">, "open"> {
  /** The line that is always visible. It says what is inside. */
  summary: string;
  defaultOpen?: boolean;
}

/**
 * Detail the learner may open: why something was suggested, a worked example. Native details.
 * <Disclosure summary="Why this was suggested">...</Disclosure>
 */
export function Disclosure({ summary, defaultOpen = false, className, children, onToggle, ...rest }: DisclosureProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      {...rest}
      className={cx("k-disclosure", className)}
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
        onToggle?.(event);
      }}
    >
      <summary className="k-disclosure__summary">
        <Icon name="chevron" />
        <span>{summary}</span>
      </summary>
      <div className="k-disclosure__body">{children}</div>
    </details>
  );
}
