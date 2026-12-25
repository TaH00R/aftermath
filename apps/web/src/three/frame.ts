// Camera placement: keep a box of the world in view from a given angle, whatever the shape of the canvas.
import { Vector3 } from "three";

export type V3 = readonly [number, number, number];
export interface Box {
  min: V3;
  max: V3;
}
/** How close the view can come: 1 shows the whole site. */
export const ZOOM = { min: 1, max: 2.5, step: 0.5 } as const;

/** Bring a shot closer, moving towards `focus` as it does. At zoom 1 the shot is unchanged. */
export function closer(shot: Shot, zoom: number, focus: V3 | null): Shot {
  const target = shot.target.clone();
  if (focus) target.lerp(new Vector3(focus[0], focus[1], focus[2]), 1 - 1 / zoom);
  const distance = shot.distance / zoom;
  const out = shot.position.clone().sub(shot.target).normalize();
  return { target, distance, position: target.clone().addScaledVector(out, distance) };
}

export interface Shot {
  position: Vector3;
  target: Vector3;
  distance: number;
}

const RAD = Math.PI / 180;

/** Basis of a camera that looks at its target from `azimuth` (0 = from +z, turning towards +x) and `elevation`, in degrees. */
export function basis(azimuth: number, elevation: number): { out: Vector3; right: Vector3; up: Vector3 } {
  const az = azimuth * RAD;
  const el = elevation * RAD;
  const out = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const right = new Vector3(Math.cos(az), 0, -Math.sin(az));
  return { out, right, up: new Vector3().crossVectors(out, right) };
}

/** The eight corners of a box. */
export function corners(box: Box): V3[] {
  const out: V3[] = [];
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) out.push([x, y, z]);
  return out;
}

/**
 * The nearest camera position from which every point is inside a perspective view of `fov` degrees (vertical)
 * and the given aspect, with the points centred on screen. `margin` above 1 leaves room around them.
 */
export function fitCamera(points: readonly V3[], azimuth: number, elevation: number, fov: number, aspect: number, margin = 1.05): Shot {
  const { out, right, up } = basis(azimuth, elevation);
  const tanV = Math.tan((fov * RAD) / 2);
  const tanH = tanV * aspect;
  const corners = points.map((p) => new Vector3(p[0], p[1], p[2]));
  const target = corners.reduce((a, c) => a.add(c), new Vector3()).divideScalar(Math.max(1, corners.length));
  const rel = new Vector3();
  let distance = 0;
  // Perspective makes the centre depend on the distance, so settle both over a few passes.
  for (let pass = 0; pass < 6; pass++) {
    distance = 0;
    for (const c of corners) {
      rel.subVectors(c, target);
      const away = rel.dot(out); // towards the camera
      distance = Math.max(distance, (margin * Math.abs(rel.dot(right))) / tanH + away, (margin * Math.abs(rel.dot(up))) / tanV + away);
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of corners) {
      rel.subVectors(c, target);
      const depth = distance - rel.dot(out);
      const x = rel.dot(right) / (depth * tanH);
      const y = rel.dot(up) / (depth * tanV);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (pass === 5) break;
    target.addScaledVector(right, ((x0 + x1) / 2) * distance * tanH).addScaledVector(up, ((y0 + y1) / 2) * distance * tanV);
  }
  return { position: target.clone().addScaledVector(out, distance), target, distance };
}

/** Where a world point lands in the view, in -1..1 on both axes when it is inside the picture. */
export function project(shot: Shot, point: V3, azimuth: number, elevation: number, fov: number, aspect: number): [number, number] {
  const { out, right, up } = basis(azimuth, elevation);
  const rel = new Vector3(point[0], point[1], point[2]).sub(shot.target);
  const depth = shot.distance - rel.dot(out);
  const tanV = Math.tan((fov * RAD) / 2);
  return [rel.dot(right) / (depth * tanV * aspect), rel.dot(up) / (depth * tanV)];
}
