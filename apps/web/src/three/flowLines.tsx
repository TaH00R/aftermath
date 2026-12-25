// Basin's lines over a scene: arcs from object to object, full, dashed or dotted by how each flow is known.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { CrisisSceneProps } from "./crisisModel.js";
import type { V3 } from "./frame.js";
import { Geo } from "./geo.js";
import { MAT } from "./materials.js";
import { TONE } from "./palette.js";

/** Drawn share and length of the pieces a line is made of. The pattern carries the meaning, not a colour. */
const LINE = { observed: { piece: 1, gap: 0, r: 0.055 }, inferred: { piece: 0.42, gap: 0.3, r: 0.05 }, uncertain: { piece: 0.1, gap: 0.3, r: 0.045 } } as const;

/** Flows as arcs from object to object. */
export function Flows({ flows, at }: { flows: NonNullable<CrisisSceneProps["flows"]>; at: (id: string) => V3 | null }) {
  const lines = flows.flatMap((f, i) => {
    const [a, b] = [at(f.from), at(f.to)];
    return a && b ? [{ known: f.known, a, b, side: ((i % 3) - 1) * 0.35 }] : [];
  });
  const key = JSON.stringify(lines);
  const shape = useMemo(() => {
    const g = new Geo(1);
    for (const { known, a, b, side } of JSON.parse(key) as typeof lines) {
      const top = Math.max(a[1], b[1]) + 1.5;
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0] + side, a[1] + 0.3, a[2]), new THREE.Vector3((a[0] + b[0]) / 2 + side, top, (a[2] + b[2]) / 2), new THREE.Vector3(b[0] + side, b[1] + 0.3, b[2]));
      const length = curve.getLength();
      const { piece, gap, r } = LINE[known];
      const step = gap === 0 ? length : piece + gap;
      for (let s = 0; s < length - 1e-3; s += step) {
        const end = Math.min(length, gap === 0 ? length : s + piece);
        const points = Array.from({ length: gap === 0 ? 24 : 3 }, (_, k, n = gap === 0 ? 23 : 2) => curve.getPointAt((s + ((end - s) * k) / n) / length));
        g.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length - 1, r, 5).toNonIndexed(), 1, 1, 1, 0, 0, 0, TONE.mark, { vary: 0 });
      }
    }
    return g.build();
  }, [key]);
  useEffect(() => () => shape.dispose(), [shape]);
  return <mesh geometry={shape} material={MAT.mark} />;
}
