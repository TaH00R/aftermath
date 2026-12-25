// How much the 3D scenes draw. A property of the device, not of the learner or the session, so it has its own key.
import { create } from "zustand";

/** full: shadows, smooth edges, up to 1.75 pixels per CSS pixel. light: none of these. The state shown is the same. */
export type Quality = "full" | "light";
const KEY = "aftermath.scene.v1";

function stored(): Quality {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "full";
  } catch {
    return "full";
  }
}

/** `fast`: how quickly a season plays. It holds for the visit only. */
export const useQuality = create<{ quality: Quality; set(quality: Quality): void; fast: boolean; setFast(fast: boolean): void }>((set) => ({
  fast: false,
  setFast: (fast) => set({ fast }),
  quality: stored(),
  set: (quality) => {
    set({ quality });
    try {
      localStorage.setItem(KEY, quality);
    } catch {
      /* it still holds for this visit */
    }
  },
}));
