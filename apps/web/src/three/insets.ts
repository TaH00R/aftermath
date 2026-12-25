// The edges of a canvas that something else covers, in CSS pixels. Apart from frame.ts so that the screens can
// measure them without loading three.js.
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Below this clear height there is room for the object in focus, not for the whole site and its names. */
export const SHORT = 260;

/** The part of a canvas that nothing covers. Never smaller than a thumbnail, whatever the insets say. */
export function clearArea(width: number, height: number, i: Insets): { width: number; height: number } {
  return { width: Math.max(80, width - i.left - i.right), height: Math.max(80, height - i.top - i.bottom) };
}
