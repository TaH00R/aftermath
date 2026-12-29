// A lab bench in 3D: one glass column for each quantity of the experiment, filled to its value, with a ring where the
// need or the limit is. It draws the bench's own numbers and nothing else; the controls and the text are beside it.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Plate } from "./labels.js";
import { MAT } from "./materials.js";
import { HEX } from "./palette.js";
import { useQuality } from "./quality.js";
import { Stage, useEased, type Framing } from "./stage.js";

export interface Column {
  label: string;
  value: number;
  /** The value in words, with its unit. */
  words: string;
  /** Where the ring stands. */
  need?: number;
  /** ok: it is what it should be. warning: it is not. Left out: it is only a quantity. */
  mark?: "ok" | "warning" | "critical";
}

const TALL = 3;
const GAP = 1.9;
const R = 0.55;
const glass = new THREE.MeshStandardMaterial({ color: "#dff3ff", transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false });
const fills = { plain: new THREE.MeshStandardMaterial({ color: "#1f6fae", roughness: 0.35 }), ok: new THREE.MeshStandardMaterial({ color: "#2f8438", roughness: 0.4 }), warning: new THREE.MeshStandardMaterial({ color: "#c57a08", roughness: 0.4 }), critical: new THREE.MeshStandardMaterial({ color: "#b5382a", roughness: 0.4 }) };
const wood = new THREE.MeshStandardMaterial({ color: "#8a5f3c", roughness: 0.85 });
const ANGLES = { wide: { azimuth: 8, elevation: 16 }, tall: { azimuth: 8, elevation: 18 }, turn: 60 };

export default function ApparatusScene({ columns, max, description, reducedMotion }: { columns: readonly Column[]; max: number; description: string; reducedMotion: boolean }) {
  const quality = useQuality((q) => q.quality);
  const half = (columns.length * GAP) / 2 + 0.4;
  const framing = useMemo<Framing>(() => ({ points: [[-half, 0, 0.9], [half, 0, 0.9], [-half, TALL + 1, -0.9], [half, TALL + 1, -0.9]], ...ANGLES }), [half]);
  const extent = useMemo(() => ({ min: [-half, -1, -2] as [number, number, number], max: [half, TALL + 1, 2] as [number, number, number] }), [half]);
  return (
    <Stage description={description} reducedMotion={reducedMotion} framing={framing} extent={extent} quality={quality}>
      <Bench columns={columns} max={max} half={half} />
    </Stage>
  );
}

function Bench({ columns, max, half }: { columns: readonly Column[]; max: number; half: number }) {
  const ground = useMemo(() => new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), []);
  const grass = useMemo(() => new THREE.MeshStandardMaterial({ color: HEX.grass, roughness: 1 }), []);
  useEffect(() => () => void (ground.dispose(), grass.dispose()), [ground, grass]);
  const x = (i: number): number => (i - (columns.length - 1) / 2) * GAP;
  const height = (v: number): number => Math.max(0.001, (Math.min(max, Math.max(0, v)) / max) * TALL);
  const all = useRef<THREE.Group>(null);
  useEased(columns.map((c) => height(c.value)), (h) => all.current?.children.forEach((m, i) => (m.scale.y = h[i]!, m.position.y = h[i]! / 2)), 450, [columns.length]);
  return (
    <>
      <mesh geometry={ground} material={grass} position-y={-1.2} receiveShadow />
      <mesh material={wood} position={[0, -0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[half * 2, 0.24, 2.4]} />
      </mesh>
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <mesh key={`${sx}${sz}`} material={wood} position={[sx * (half - 0.2), -0.72, sz * 1]} castShadow>
          <boxGeometry args={[0.2, 0.96, 0.2]} />
        </mesh>
      )))}
      <group ref={all}>
        {columns.map((c, i) => (
          <mesh key={i} material={fills[c.mark ?? "plain"]} position-x={x(i)} castShadow>
            <cylinderGeometry args={[R * 0.9, R * 0.9, 1, 28]} />
          </mesh>
        ))}
      </group>
      {columns.map((c, i) => (
        <group key={i} position={[x(i), 0, 0]}>
          <mesh material={glass} position-y={TALL / 2}>
            <cylinderGeometry args={[R, R, TALL, 28, 1, true]} />
          </mesh>
          {c.need !== undefined && (
            <mesh material={MAT.mark} position-y={height(c.need)} rotation-x={Math.PI / 2}>
              <torusGeometry args={[R + 0.05, 0.045, 8, 36]} />
            </mesh>
          )}
          <Plate at={[0, TALL + 0.15, 0]} text={`${c.label}: ${c.words}`} status={c.mark} />
        </group>
      ))}
    </>
  );
}
