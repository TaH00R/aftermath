// Buildings and props from the KayKit packs (CC0, Kay Lousberg), packed by tools/assets/pack_models.py. They are
// scenery: nothing here shows a value of the simulation, so a scene without them, or before they arrive, is complete.
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useIdle, useStageQuality } from "./stage.js";

/** A model by its name in models.glb, where it stands, how far it is turned (radians) and its size. */
export interface Put {
  m: string;
  x: number;
  y: number;
  z: number;
  turn?: number;
  size?: number;
}

interface Pack {
  shapes: ReadonlyMap<string, THREE.BufferGeometry>;
  /** Where a moving part sits in its model: the middle of a windmill's sails. */
  origins: ReadonlyMap<string, THREE.Vector3>;
  material: THREE.Material;
}
let loading: Promise<Pack> | null = null;
let loaded: Pack | null = null;
const load = (): Promise<Pack> =>
  (loading ??= new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/models.glb`).then((gltf) => {
    const shapes = new Map<string, THREE.BufferGeometry>();
    const origins = new Map<string, THREE.Vector3>();
    let map: THREE.Texture | null = null;
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      shapes.set(o.name, mesh.geometry);
      origins.set(o.name, o.position.clone());
      map ??= (mesh.material as THREE.MeshStandardMaterial).map;
    });
    return (loaded = { shapes, origins, material: new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 }) });
  }).catch((e: unknown) => {
    loading = null; // a later scene tries again
    throw e;
  }));

/** The pack has arrived, so a scene can start with its buildings in place. */
export const modelsHere = (): boolean => loaded !== null;

function usePack(): Pack | null {
  const [pack, setPack] = useState<Pack | null>(loaded);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (pack) return;
    let live = true;
    load().then(
      (p) => live && setPack(p),
      () => undefined, // the scene goes on without its scenery
    );
    return () => void (live = false);
  }, [pack]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [pack, gl, invalidate]);
  return pack;
}

/** Every model of a list, one draw call for each kind. They never move and are not picked. */
export function Models({ list }: { list: readonly Put[] }) {
  const pack = usePack();
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const meshes = useMemo(() => {
    if (!pack) return [];
    const kinds = new Map<string, Put[]>();
    for (const p of list) kinds.set(p.m, [...(kinds.get(p.m) ?? []), p]);
    const [at, up, to, size] = [new THREE.Matrix4(), new THREE.Vector3(0, 1, 0), new THREE.Quaternion(), new THREE.Vector3()];
    return [...kinds].flatMap(([name, puts]) => {
      const shape = pack.shapes.get(name);
      if (!shape) return [];
      const mesh = new THREE.InstancedMesh(shape, pack.material, puts.length);
      puts.forEach((p, i) => mesh.setMatrixAt(i, at.compose(new THREE.Vector3(p.x, p.y, p.z), to.setFromAxisAngle(up, p.turn ?? 0), size.setScalar(p.size ?? 1))));
      mesh.castShadow = !name.startsWith("cloud");
      mesh.receiveShadow = true;
      mesh.raycast = () => undefined;
      mesh.computeBoundingSphere();
      return [mesh];
    });
  }, [pack, list]);
  useEffect(() => {
    gl.shadowMap.needsUpdate = true;
    invalidate();
    return () => meshes.forEach((m) => void m.dispose());
  }, [meshes, gl, invalidate]);
  return (
    <>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

export interface UnitModel {
  shape: THREE.BufferGeometry;
  material: THREE.Material;
}
const units = new Map<string, THREE.BufferGeometry>();
/** Models squeezed into a box of side 1 on the ground, to stand in for a counted crate. Null on the light setting and until they arrive. */
export function useUnitModels(names: readonly string[]): readonly UnitModel[] | null {
  const pack = usePack();
  const light = useStageQuality() === "light";
  const key = names.join();
  return useMemo(() => {
    if (!pack || light) return null;
    return key.split(",").map((name) => {
      let shape = units.get(name);
      if (!shape) {
        shape = pack.shapes.get(name)!.clone();
        shape.computeBoundingBox();
        const { min, max } = shape.boundingBox!;
        shape.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1 / (max.z - min.z));
        units.set(name, shape);
      }
      return { shape, material: pack.material };
    });
  }, [pack, light, key]);
}

/** The sails of every windmill in a list. They turn only while `turning`, and never with reduced motion. */
export function Sails({ list, turning }: { list: readonly Put[]; turning: boolean }) {
  const pack = usePack();
  const all = useRef<THREE.Group>(null);
  useIdle(turning && pack !== null, (s) => all.current?.children.forEach((mill, i) => (mill.children[0]!.rotation.z = s * (0.7 + i * 0.1))));
  const shape = pack?.shapes.get("windmill_fan");
  const at = pack?.origins.get("windmill_fan");
  if (!pack || !shape || !at) return null;
  return (
    <group ref={all}>
      {list
        .filter((p) => p.m === "windmill")
        .map((p, i) => (
          <group key={i} position={[p.x, p.y, p.z]} rotation-y={p.turn ?? 0} scale={p.size ?? 1}>
            <mesh geometry={shape} material={pack.material} position={at} rotation-z={0.3} castShadow dispose={null} />
          </group>
        ))}
    </group>
  );
}
