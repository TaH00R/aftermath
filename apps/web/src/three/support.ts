let cached: boolean | undefined;

/**
 * True when this browser can create the WebGL2 context the 3D scenes need.
 * When false, show the structured view and say that 3D graphics are not available here.
 */
export function webglAvailable(): boolean {
  if (cached !== undefined) return cached;
  if (typeof document === "undefined") return (cached = false);
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // give the test context back at once
    return (cached = gl !== null);
  } catch {
    return (cached = false);
  }
}
