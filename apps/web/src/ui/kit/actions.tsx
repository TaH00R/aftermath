import { Fragment, type ComponentProps } from "react";
import "../../styles/index.js";
import "./actions.css";
import { Icon, type IconName } from "./icons.js";
import { VisuallyHidden } from "./layout.js";
import { cx } from "./util.js";

/** primary: the one main action of a view. quiet: everything else. danger: it discards the learner's work. */
export type ButtonVariant = "primary" | "quiet" | "danger";

export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  /** The action is running. The button keeps focus, says so, and ignores presses until it ends. */
  busy?: boolean;
  /** Shown before the label. Decoration: the label names the action. */
  icon?: IconName;
}

/**
 * A press that does something on this screen. The label is a verb and what it acts on.
 * <Button variant="primary" onClick={run}>Run the season</Button>
 */
export function Button({ variant = "quiet", busy = false, icon, type = "button", className, children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cx("k-button", className)}
      data-variant={variant}
      aria-busy={busy || undefined}
      // Not the disabled attribute: a busy button that lost focus would drop the keyboard user at the top of the page.
      aria-disabled={busy || rest["aria-disabled"] || undefined}
      onClick={busy ? (event) => event.preventDefault() : onClick}
    >
      {icon && <Icon name={icon} />}
      <span>{children}</span>
      {busy && (
        <>
          <span className="k-busy" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <VisuallyHidden>, working</VisuallyHidden>
        </>
      )}
    </button>
  );
}

export interface LinkButtonProps extends ComponentProps<"a"> {
  href: string;
  variant?: "primary" | "quiet";
  icon?: IconName;
}

/**
 * Looks like a Button but goes somewhere, so it is a link: it can open in a new tab and shows its address.
 * <LinkButton href="#about">About Aftermath</LinkButton>
 */
export function LinkButton({ variant = "quiet", icon, className, children, ...rest }: LinkButtonProps) {
  return (
    <a {...rest} className={cx("k-button", className)} data-variant={variant}>
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </a>
  );
}

export interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: IconName;
  /** What the button does, in words. Required: a picture alone has no name. */
  label: string;
  variant?: ButtonVariant;
}

/**
 * A button that shows only an icon. Use it only where the picture is a convention (close, plus,
 * minus). Anything else is a Button with words.
 * <IconButton icon="close" label="Close settings" onClick={close} />
 */
export function IconButton({ icon, label, variant = "quiet", type = "button", className, ...rest }: IconButtonProps) {
  return (
    <button {...rest} type={type} className={cx("k-button k-button--icon", className)} data-variant={variant} aria-label={label}>
      <Icon name={icon} />
    </button>
  );
}

export interface ToolbarProps extends ComponentProps<"div"> {
  /** Names the group for assistive technology: "Season controls". */
  label: string;
}

/**
 * A named row of related controls that wraps when it runs out of room. Every control stays in the
 * tab order, so nothing depends on knowing an arrow-key convention.
 * <Toolbar label="Season controls"><Button>Step</Button><Button>Reset</Button></Toolbar>
 */
export function Toolbar({ label, className, children, ...rest }: ToolbarProps) {
  return (
    <div {...rest} role="group" aria-label={label} className={cx("k-toolbar", className)}>
      {children}
    </div>
  );
}

/**
 * The key that does the same as a control beside it. A shortcut is always a second way, never the only one.
 * <KeyHint keys="Enter" /> <KeyHint keys={["Shift", "Tab"]} />
 */
export function KeyHint({ keys }: { keys: string | string[] }) {
  const list = Array.isArray(keys) ? keys : [keys];
  return (
    <kbd className="k-keys">
      {list.map((key, i) => (
        <Fragment key={key}>
          {i > 0 && <span>+</span>}
          <kbd className="k-key">{key}</kbd>
        </Fragment>
      ))}
    </kbd>
  );
}
