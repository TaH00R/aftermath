// Every packed model on one floor, for choosing and placing them: `?scene=models`.
import { Models, type Put } from "../models.js";
import { Plate } from "../labels.js";
import { Stage } from "../stage.js";
import type { Box, V3 } from "../frame.js";

const NAMES = "home_a home_b home_c home_d windmill watermill market well smithy tavern lumbermill hall scaffold ruin grain fence barrel crate_big crate crate_open crate_long sack pallet wheelbarrow bucket ladder tent lumber stones cloud_big cloud_small flag block_a block_b block_c block_d block_e block_f block_g block_h watertower streetlight car wagon bench dumpster carton bread_crate potato_crate carrot_crate lettuce_crate tomato_crate bun jar counter".split(" ");
const COLS = 11;
const PUTS: Put[] = NAMES.map((m, i) => ({ m, x: (i % COLS) * 3, y: 0, z: Math.floor(i / COLS) * 3.4 }));
const EXTENT: Box = { min: [-2, 0, -2], max: [COLS * 3, 4, 16] };
const FRAME: V3[] = [[-1.5, 0, -1], [COLS * 3 - 1.5, 0, -1], [-1.5, 0, 15], [COLS * 3 - 1.5, 0, 15]];

export default function ModelSheet() {
  return (
    <Stage description="Every packed model, in rows, facing the camera." reducedMotion framing={{ points: FRAME, wide: { azimuth: 0, elevation: 42 }, tall: { azimuth: 0, elevation: 60 }, turn: 90 }} extent={EXTENT}>
      <mesh rotation-x={-Math.PI / 2} position={[15, -0.01, 7]} receiveShadow>
        <planeGeometry args={[80, 60]} />
        <meshStandardMaterial color="#8a9a80" />
      </mesh>
      <Models list={PUTS} />
      {PUTS.map((p) => (
        <Plate key={p.m} at={[p.x, 0, p.z + 1.4]} text={p.m} />
      ))}
    </Stage>
  );
}
