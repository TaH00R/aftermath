import type { SiteBus, SiteEvents } from "./contracts.js";

/** Tiny typed event bus. Listener errors are isolated so one slice cannot break another. */
export function createBus(): SiteBus {
  const listeners = new Map<keyof SiteEvents, Set<(detail: never) => void>>();
  return {
    on(type, fn) {
      const set = listeners.get(type) ?? new Set();
      listeners.set(type, set);
      set.add(fn as (detail: never) => void);
      return () => void set.delete(fn as (detail: never) => void);
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) ?? []) {
        try {
          (fn as (d: typeof detail) => void)(detail);
        } catch (err) {
          console.error(`[site] listener for ${type} failed`, err);
        }
      }
    },
  };
}
