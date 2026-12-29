// The city in 3D: every district as far back as its milestones say. The list beside it does everything this does.
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { DistrictId } from "@aftermath/contracts";
import { buildPlace, buildValley, EXTENT, MILLS, PLACES, pointsOf, valleySpots, type PlaceId } from "./citySite.js";
import { Flows } from "./flowLines.js";
import { Geo } from "./geo.js";
import { Plate } from "./labels.js";
import { MAT } from "./materials.js";
import { Models, Sails } from "./models.js";
import { TONE } from "./palette.js";
import { cityModels } from "./places.js";
import { Brackets, Scatter } from "./props.js";
import { useQuality } from "./quality.js";
import { Stage, useCursor, useIdle, useStageQuality, type Framing } from "./stage.js";
import { describeScene, LEVEL, shownAs, type District, type Shown, type WorldSceneProps } from "./worldModel.js";

const ANGLES = { wide: { azimuth: 12, elevation: 34 }, tall: { azimuth: 30, elevation: 50 }, turn: 60 };
const STATUS = { dormant: "inactive", damaged: "critical", stabilizing: "warning", restored: "ok" } as const;

export default function WorldScene({ districts, selected, onSelect, onEnter, reducedMotion, near = [], calm = false, insets, wheel, description, flows }: WorldSceneProps) {
  const quality = useQuality((q) => q.quality);
  const key = near.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `near`
  const framing = useMemo<Framing>(() => ({ points: pointsOf(near), ...ANGLES, turn: calm ? 0 : ANGLES.turn }), [key, calm]);
  return (
    <Stage description={description ?? describeScene(districts, selected)} wheel={wheel} reducedMotion={reducedMotion} framing={framing} extent={EXTENT} quality={quality} insets={insets} focus={selected ? [PLACES[selected].x, 0.5, PLACES[selected].z] : null}>
      <Valley />
      <PlaceView id="station" shown="dormant" />
      {districts.map((d) => (
        <PlaceView key={d.id} id={d.id} shown={shownAs(d)} />
      ))}
      <Mills shown={districts.map((d) => [d.id, shownAs(d)] as const).find(([id]) => id === "foundry")?.[1] ?? "dormant"} />
      <Town districts={districts} />
      {flows && <Flows flows={flows} at={(id) => (id in PLACES ? [PLACES[id as DistrictId].x, 1.2, PLACES[id as DistrictId].z] : null)} />}
      {!calm && districts.map((d) => <Pick key={d.id} district={d} selected={selected === d.id} onSelect={onSelect} onEnter={onEnter} />)}
    </Stage>
  );
}

export function Valley() {
  const land = useMemo(buildValley, []);
  const full = useStageQuality() === "full";
  const spots = useMemo(() => valleySpots(21, full), [full]);
  useEffect(() => () => land.dispose(), [land]);
  return (
    <>
      <mesh geometry={land} material={MAT.land} receiveShadow dispose={null} />
      <Scatter spots={spots} />
    </>
  );
}

export function PlaceView({ id, shown }: { id: PlaceId; shown: Shown }) {
  const built = useMemo(() => buildPlace(id, shown), [id, shown]);
  useEffect(() => () => [built.solid, built.glow, built.water].forEach((g) => g?.dispose()), [built]);
  const p = PLACES[id];
  return (
    <>
      <mesh geometry={built.solid} material={MAT.matte} castShadow receiveShadow dispose={null} />
      {built.glow && <mesh geometry={built.glow} material={MAT.glow} dispose={null} />}
      {built.water && <mesh geometry={built.water} material={MAT.water} dispose={null} />}
      {id !== "station" && shown === "dormant" && (
        <mesh position={[p.x, 0.7, p.z]} rotation-x={-Math.PI / 2} material={MAT.mist}>
          <circleGeometry args={[p.half, 24]} />
        </mesh>
      )}
    </>
  );
}

function Town({ districts }: { districts: readonly District[] }) {
  const key = districts.map((d) => `${d.id}:${shownAs(d)}`).join();
  const list = useMemo(() => [...cityModels("station", "restored"), ...key.split(",").flatMap((k) => cityModels(...(k.split(":") as [DistrictId, Shown])))], [key]);
  return (
    <>
      <Models list={list} />
      <Sails list={list} turning />
    </>
  );
}

export function Mills({ shown }: { shown: Shown }) {
  const level = shown === "dormant" ? 0 : LEVEL[shown];
  const blades = useMemo(() => {
    const g = new Geo(2);
    for (let i = 0; i < 3; i++) g.box(0.1, 1, 0.04, 0, 0, 0, TONE.mark, { rot: [0, 0, (i * Math.PI * 2) / 3], vary: 0.03 });
    return g.build();
  }, []);
  useEffect(() => () => blades.dispose(), [blades]);
  const all = useRef<THREE.Group>(null);
  useIdle(level > 0, (s) => all.current?.children.forEach((c, i) => (c.rotation.z = -s * (0.8 + i * 0.15))));
  return (
    <group ref={all}>
      {MILLS.filter((m) => level >= m.from).map((m) => (
        <mesh key={m.from} geometry={blades} material={MAT.matte} position={[m.at[0], m.at[1], m.at[2] + 0.36]} rotation-z={0.4} scale={m.size} castShadow dispose={null} />
      ))}
    </group>
  );
}

function Pick({ district, selected, onSelect, onEnter }: { district: District; selected: boolean; onSelect: (id: DistrictId) => void; onEnter: (id: DistrictId) => void }) {
  const cursor = useCursor();
  const p = PLACES[district.id];
  const go = (): void => (selected && district.available ? onEnter : onSelect)(district.id);
  const click = (e: ThreeEvent<MouseEvent>): void => {
    e.stopPropagation();
    if (e.delta < 6) go();
  };
  return (
    <group>
      <mesh position={[p.x, p.tall / 2, p.z]} visible={false} onClick={click} {...cursor}>
        <boxGeometry args={[p.half * 2, p.tall, p.half * 2]} />
      </mesh>
      {selected && <Brackets x0={p.x - p.half - 0.4} x1={p.x + p.half + 0.4} z0={p.z - p.half - 0.4} z1={p.z + p.half + 0.4} y={0.05} />}
      <Plate at={[p.x, p.tall + 0.6, p.z]} text={district.label} status={district.mark ?? STATUS[shownAs(district)]} selected={selected} onClick={go} />
    </group>
  );
}
