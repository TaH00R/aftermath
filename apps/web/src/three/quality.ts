// How much the 3D scenes draw. A property of the device, not of the learner or the session, so it has its own key.
import { create } from "zustand";

/**
 * full: photographic surfaces, sky light, shadows, the film pass, up to 1.75 pixels per CSS pixel.
 * light: plain colours, simple light and coarse trees, for slow devices. The state shown is the same.
 */
export type Quality = "full" | "light";
const KEY = "aftermath.scene.v1";

/** WebGL drawn by the processor (SwiftShader, llvmpipe): there the full setting makes every frame slow. */
function software(): boolean {
  try {
    // A context that refuses a "major performance caveat" is not given where WebGL runs on the processor.
    const fast = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    fast?.getExtension("WEBGL_lose_context")?.loseContext();
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = `${String(gl.getParameter(gl.RENDERER))} ${info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ""}`;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !fast || /swiftshader|llvmpipe|software/i.test(name);
  } catch {
    return false;
  }
}

/** `?quality=full` or `light` in the address wins (for screenshots and films), then the learner's choice, then the device. */
function stored(): Quality {
  const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("quality");
  if (asked === "full" || asked === "light") return asked;
  try {
    const kept = localStorage.getItem(KEY);
    if (kept === "full" || kept === "light") return kept;
  } catch {
    /* nothing kept */
  }
  return typeof document !== "undefined" && software() ? "light" : "full";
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
