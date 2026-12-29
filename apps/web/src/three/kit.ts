// The Blender kit (tools/blender/kit.py): trees, shrubs and rocks, made in Blender and coloured here with the palette.
// The file carries light, part and tone in its vertex colours; this turns them into colours and splits each model
// into bark, leaf and rock groups, so each part wears its own photographic surface.
import { useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mix, P, TONE } from "./palette.js";

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;

const LEAF_DARK = mix(P.ruins, P.moss, 0.55);
const LEAF_LIGHT = mix(P.moss, P.recovery, 0.3);
/** Group order, and so the order of the materials a kit model is drawn with: bark, leaf, rock. */
const PARTS = 3;

const partOf = (g: number): number => (g < 0.25 ? 0 : g < 0.75 ? 1 : 2);

/** Colours from light, part and tone, and one draw group per part. */
function paint(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const data = src.getAttribute("color");
  const color = new Float32Array(data.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < data.count; i++) {
    const [light, part, tone] = [data.getX(i), partOf(data.getY(i)), data.getZ(i)];
    if (part === 0) c.copy(TONE.bark);
    else if (part === 1) c.copy(LEAF_DARK).lerp(LEAF_LIGHT, tone);
    else c.copy(TONE.rock).lerp(TONE.stone, tone * 0.35);
    const k = 0.3 + 0.7 * light;
    color.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  // Leaf normals lean out from the middle of the crown, so it is lit as one soft volume and not as a pile of balls.
  const pos = src.getAttribute("position");
  const normal = src.getAttribute("normal").clone();
  const mid = new THREE.Vector3();
  let leaves = 0;
  for (let i = 0; i < pos.count; i++) {
    if (partOf(data.getY(i)) !== 1) continue;
    mid.add(new THREE.Vector3().fromBufferAttribute(pos, i));
    leaves++;
  }
  if (leaves) {
    mid.divideScalar(leaves);
    const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < pos.count; i++) {
      if (partOf(data.getY(i)) !== 1) continue;
      p.fromBufferAttribute(pos, i).sub(mid).normalize();
      n.fromBufferAttribute(normal, i).lerp(p, 0.6).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  const index = src.getIndex()!;
  const byPart: number[][] = Array.from({ length: PARTS }, () => []);
  for (let t = 0; t < index.count; t += 3) byPart[partOf(data.getY(index.getX(t)))]!.push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", src.getAttribute("position"));
  g.setAttribute("normal", normal);
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.setIndex(byPart.flat());
  let start = 0;
  byPart.forEach((list, part) => {
    if (list.length) g.addGroup(start, list.length, part);
    start += list.length;
  });
  g.computeBoundingSphere();
  return g;
}

let loading: Promise<Kit> | null = null;
let loaded: Kit | null = null;
export function loadKit(base = import.meta.env.BASE_URL): Promise<Kit> {
  return (loading ??= new GLTFLoader().loadAsync(`${base}assets/kit.glb`).then((gltf) => {
    const out = new Map<string, THREE.BufferGeometry>();
    gltf.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.set(o.name, paint((o as THREE.Mesh).geometry));
    });
    return (loaded = out);
  }).catch((e: unknown) => {
    loading = null; // a later scene tries again
    throw e;
  }));
}

/** The kit once it has arrived (null until then, and if it never does), and a redraw when it comes. */
export function useKit(): Kit | null {
  const [kit, setKit] = useState<Kit | null>(loaded);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (kit) return;
    let live = true;
    loadKit().then(
      (k) => live && setKit(k),
      () => undefined, // the scenes keep their plain shapes
    );
    return () => void (live = false);
  }, [kit]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [kit, gl, invalidate]);
  return kit;
}
