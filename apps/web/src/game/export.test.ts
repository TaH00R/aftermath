import { describe, expect, it } from "vitest";
import { scenarioById } from "../content.js";
import { exportSession, forPilot, newCode, pilotVersion } from "./export.js";
import * as S from "./session.js";

const played = (): S.Session => S.act(S.startAttempt(S.newSession("secret-session-id"), "harvest"), { type: "run" }).session;

describe("the session file", () => {
  it("holds the decisions and results, and nothing that identifies the player or their settings", () => {
    const text = JSON.stringify(exportSession({ ...played(), prefs: { ...played().prefs, readAloud: true, highContrast: true } }, "ABCD2345", null));
    expect(JSON.parse(text)).toMatchObject({ code: "ABCD2345", version: "adaptive", view: "3d", attempts: [{ scenarioId: "harvest", status: "complete", actions: [{ type: "run" }] }] });
    for (const word of ["secret-session-id", "readAloud", "highContrast", "textScale", "patient", "duration", "date"]) expect(text).not.toContain(word);
  });
  it("makes codes from random letters only", () => {
    expect(newCode()).toMatch(/^[A-Z2-9]{8}$/);
    expect(newCode()).not.toBe(newCode());
  });
});

describe("the two versions of the pilot", () => {
  const crisis = scenarioById("harvest");
  it("are chosen by the address only", () => {
    expect([pilotVersion("?pilot=static"), pilotVersion("?pilot=adaptive"), pilotVersion("?pilot=x"), pilotVersion("")]).toEqual(["static", "adaptive", null, null]);
  });
  it("offer the authored order or the director's choice, and stop after three", () => {
    let s = played();
    const next = (version: "adaptive" | "static"): string | null => forPilot(S.directorFor(s, crisis), s, crisis, version).recommended;
    expect(next("adaptive")).toBe(S.directorFor(s, crisis).recommended);
    for (const id of crisis.interventionIds.slice(0, 3)) {
      expect(next("static")).toBe(id);
      s = S.skipIntervention(s, id);
    }
    expect([next("static"), next("adaptive")]).toEqual([null, null]);
  });
});
