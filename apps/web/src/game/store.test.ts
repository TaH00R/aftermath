import { afterEach, expect, it, vi } from "vitest";

afterEach(() => void vi.unstubAllGlobals());

it("keeps a save it cannot open aside, and says so, before anything can save over it", async () => {
  const kept = new Map([["aftermath.session.v1", "{not a save"]]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.resetModules();
  const { useGame } = await import("./store.js");
  expect(kept.get("aftermath.session.v1.unrestored")).toBe("{not a save");
  expect(useGame.getState()).toMatchObject({ hasSave: false, oldSave: true });
});
