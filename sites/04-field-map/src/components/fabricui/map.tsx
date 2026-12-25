// From Fabric Kit (https://fabrickit.org), MIT License, Copyright (c) 2026 Aditya Sur. See ../../lib/fabricui/LICENSE.
// Changed for Aftermath: the original is a map of San Francisco. This one prints an invented survey sheet
// (see map-engine.js for the list of changes). The wrapper passes the new options and callbacks through.
import * as React from "react";
import { mount } from "@/lib/fabricui/mount";
import { FoldMap as FoldMapEngine, type FoldMapKeyRow, type FoldMapLabel, type FoldMapPlace } from "@/lib/fabricui/map-engine";
import "./map.css";

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export type MapPlace = FoldMapPlace;
export type MapKeyRow = FoldMapKeyRow;
export type MapLabel = FoldMapLabel;

export type FoldMapHandle = {
  /** Unfold it. */
  open: () => Promise<void>;
  /** Fold it back up. */
  close: () => Promise<void>;
  /** Move the pin to a place. With choose, onChoose is called once it has landed. */
  goTo: (id: string, options?: { choose?: boolean }) => void;
  /** Put the keyboard focus on the pin. */
  focusPin: () => void;
  readonly isOpen: boolean;
};

export type FoldMapProps = Omit<React.HTMLAttributes<HTMLDivElement>, "children" | "title"> & {
  /** The sheet's width in px. Its height is two thirds of that. */
  width: number;
  /** The places, each with a mark, a name and a card. The first is home: where the pin starts. */
  places: MapPlace[];
  /** Names printed besides the places (water, the terraces). */
  labels?: MapLabel[];
  /** Place ids in order, drawn as a dashed line through them. */
  trail?: string[];
  /** The map's name, printed on it and on its cover. */
  title: string;
  /** Printed under the name. */
  kind?: string;
  /** The region's accessible name. */
  label?: string;
  /** Printed on the sheet's back. */
  note?: string;
  keyTitle?: string;
  mapKey?: MapKeyRow[];
  /** The button on a place's card. */
  openLabel?: string;
  /** Lie open from the start, with no fold. Read when the map is built. */
  startOpen?: boolean;
  /** Called as it starts to unfold (true) or fold up (false). */
  onOpenChange?: (open: boolean) => void;
  /** Called once it is ready (folded, or lying open with startOpen). */
  onReady?: () => void;
  /** The pin came to rest on a place without opening it. */
  onPlace?: (id: string) => void;
  /** A place was chosen: clicked, or opened from the pin or its card. */
  onChoose?: (id: string) => void;
};

/**
 * Fold map: a survey sheet printed on one soft sheet of cloth, folded like a
 * walking map. It opens a fold at a time; take hold of the open sheet and it
 * follows your hand. The pin is a drop you drag (or hop with the arrow keys):
 * it lands on a place with a squash, and the place's card pops out above it
 * as cloth.
 */
export const FoldMap = React.forwardRef<FoldMapHandle, FoldMapProps>(function FoldMap(
  { width, places, labels, trail, title, kind, label, note, keyTitle, mapKey, openLabel, startOpen, onOpenChange, onReady, onPlace, onChoose, className, ...props },
  ref,
) {
  const el = React.useRef<HTMLDivElement>(null);
  const engine = React.useRef<FoldMapEngine | null>(null);
  const cbs = React.useRef({ onOpenChange, onReady, onPlace, onChoose, startOpen });
  useIsoLayoutEffect(() => { cbs.current = { onOpenChange, onReady, onPlace, onChoose, startOpen }; });
  // keyed on what they hold, not their identity: inline arrays and objects don't rebuild it (and fold it back up)
  const made = JSON.stringify({ width, places, labels, trail, title, kind, label, note, keyTitle, mapKey, openLabel });

  useIsoLayoutEffect(() => {
    let live = true;
    const o = JSON.parse(made);
    FoldMapEngine.size(o.width);
    const m = mount(() => new FoldMapEngine(el.current!, {
      places: o.places, labels: o.labels, trail: o.trail, title: o.title, kind: o.kind, label: o.label, note: o.note,
      keyTitle: o.keyTitle, key: o.mapKey, openLabel: o.openLabel, startOpen: cbs.current.startOpen,
      onChange: (open: boolean) => cbs.current.onOpenChange?.(open),
      onPlace: (id: string) => cbs.current.onPlace?.(id),
      onChoose: (id: string) => cbs.current.onChoose?.(id),
    }));
    engine.current = m.instance;
    m.instance.ready.then(() => { if (live) cbs.current.onReady?.(); });
    return () => { live = false; m.dispose(); engine.current = null; };
  }, [made]);

  React.useImperativeHandle(ref, () => ({
    open: () => engine.current?.open() ?? Promise.resolve(),
    close: () => engine.current?.close() ?? Promise.resolve(),
    goTo: (id, options) => { engine.current?.goTo(id, options); },
    focusPin: () => { engine.current?.drop.focus({ preventScroll: true }); },
    get isOpen() { return engine.current?.isOpen ?? false; },
  }), []);

  return <div ref={el} className={["fui fui-map fmap", className].filter(Boolean).join(" ")} {...props} />;
});
