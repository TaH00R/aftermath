import { describe, expect, it } from "vitest";
import { closer, corners, fitCamera, project, ZOOM, type V3 } from "./frame.js";
import { clearArea, NO_INSETS } from "./insets.js";

const FOV = 30;
const points = corners({ min: [0, 0, 0], max: [10, 3, 8] });

describe("the clear area", () => {
  it("is what the insets leave, and never vanishes", () => {
    expect(clearArea(1200, 800, NO_INSETS)).toEqual({ width: 1200, height: 800 });
    expect(clearArea(1200, 800, { top: 80, right: 400, bottom: 0, left: 0 })).toEqual({ width: 800, height: 720 });
    expect(clearArea(300, 200, { top: 150, right: 400, bottom: 150, left: 0 })).toEqual({ width: 80, height: 80 });
  });
});

describe("closing in", () => {
  for (const aspect of [0.5, 1.6, 2.5]) {
    const shot = fitCamera(points, 27, 33, FOV, aspect);
    it(`aspect ${aspect}: zoom 1 shows every point and is the shot itself`, () => {
      for (const p of points) for (const v of project(shot, p, 27, 33, FOV, aspect)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(closer(shot, ZOOM.min, [10, 0, 8]).position.distanceTo(shot.position)).toBeCloseTo(0, 9);
    });
    it(`aspect ${aspect}: at every zoom the object in focus stays in the picture, and nearer its middle`, () => {
      const focus: V3 = [10, 0, 8];
      const off = (z: number): number => Math.hypot(...project(closer(shot, z, focus), focus, 27, 33, FOV, aspect));
      for (let z = ZOOM.min + ZOOM.step; z <= ZOOM.max; z += ZOOM.step) {
        for (const v of project(closer(shot, z, focus), focus, 27, 33, FOV, aspect)) expect(Math.abs(v)).toBeLessThan(1);
        expect(off(z)).toBeLessThanOrEqual(off(1) + 1e-9);
      }
    });
  }
});
