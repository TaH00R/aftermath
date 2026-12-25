// Shared screen helpers: focus that follows a replaced control, and the kit's one live region.
import { useEffect, useRef } from "react";

/**
 * When the control that had focus is replaced by something else, focus must go to what replaced it,
 * or keyboard and screen reader users are dropped at the top of the page. Put the returned ref on the
 * new element (with tabIndex={-1} if it is not a control).
 */
export function useFocusWhen<T extends HTMLElement>(when: boolean) {
  const ref = useRef<T>(null);
  const was = useRef(when);
  useEffect(() => {
    if (when && !was.current) ref.current?.focus();
    was.current = when;
  }, [when]);
  return ref;
}

// One live region for the whole app: the kit's. Screens that still import from here get the same one.
export { announce } from "../ui/kit/index.js";
