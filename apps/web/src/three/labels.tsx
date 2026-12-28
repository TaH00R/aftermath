// Name plates: a name with status symbols, drawn to a small canvas and shown as a sprite of constant screen size.
// The symbols are shapes first; their colour only repeats what the shape says.
import "@fontsource-variable/space-grotesk/wght.css";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { HEX } from "./palette.js";
import { OVERLAY } from "./post.js";
import { useCursor, usePixel, useShort } from "./stage.js";

/**
 * ok: disc. warning: diamond. critical: triangle. inactive: ring. These match the symbols in the engine's status text.
 * water: empty drop (held back by water). nutrients: empty heap (held back by nutrients). runoff: water going over an edge.
 */
export type Glyph = "ok" | "warning" | "critical" | "inactive" | "water" | "nutrients" | "runoff" | "differs";

const COLOR: Record<Glyph, string> = {
  ok: HEX.recovery,
  warning: HEX.warning,
  critical: HEX.critical,
  inactive: HEX.text,
  water: HEX.scientific,
  nutrients: HEX.warning,
  runoff: HEX.scientific,
  differs: HEX.text,
};

/** Draw one symbol in a box of side `s` whose top-left corner is (x, y). */
export function drawGlyph(c: CanvasRenderingContext2D, glyph: Glyph, x: number, y: number, s: number, color: string = COLOR[glyph]): void {
  const at = (u: number, v: number): [number, number] => [x + u * s, y + v * s];
  c.save();
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, s * 0.12);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.beginPath();
  switch (glyph) {
    case "ok":
      c.arc(...at(0.5, 0.5), s * 0.36, 0, Math.PI * 2);
      c.fill();
      break;
    case "inactive":
      c.arc(...at(0.5, 0.5), s * 0.3, 0, Math.PI * 2);
      c.stroke();
      break;
    case "differs":
      c.moveTo(...at(0.12, 0.36));
      c.lineTo(...at(0.88, 0.36));
      c.moveTo(...at(0.12, 0.66));
      c.lineTo(...at(0.88, 0.66));
      c.moveTo(...at(0.68, 0.08));
      c.lineTo(...at(0.32, 0.94));
      c.stroke();
      break;
    case "warning":
      c.moveTo(...at(0.5, 0.06));
      c.lineTo(...at(0.94, 0.5));
      c.lineTo(...at(0.5, 0.94));
      c.lineTo(...at(0.06, 0.5));
      c.closePath();
      c.fill();
      break;
    case "critical":
      c.moveTo(...at(0.5, 0.1));
      c.lineTo(...at(0.95, 0.88));
      c.lineTo(...at(0.05, 0.88));
      c.closePath();
      c.fill();
      break;
    case "water":
      c.moveTo(...at(0.5, 0.08));
      c.bezierCurveTo(...at(0.5, 0.3), ...at(0.84, 0.46), ...at(0.84, 0.66));
      c.arc(...at(0.5, 0.66), s * 0.34, 0, Math.PI);
      c.bezierCurveTo(...at(0.16, 0.46), ...at(0.5, 0.3), ...at(0.5, 0.08));
      c.stroke();
      break;
    case "nutrients":
      c.moveTo(...at(0.06, 0.82));
      c.bezierCurveTo(...at(0.2, 0.2), ...at(0.8, 0.2), ...at(0.94, 0.82));
      c.closePath();
      c.stroke();
      break;
    case "runoff":
      c.moveTo(...at(0.04, 0.3));
      c.lineTo(...at(0.5, 0.3));
      c.bezierCurveTo(...at(0.78, 0.3), ...at(0.8, 0.5), ...at(0.8, 0.92));
      c.moveTo(...at(0.6, 0.72));
      c.lineTo(...at(0.8, 0.94));
      c.lineTo(...at(0.98, 0.72));
      c.stroke();
      break;
  }
  c.restore();
}

const FACE = '"Space Grotesk Variable", "Space Grotesk", ui-sans-serif, system-ui, sans-serif';

interface Drawn {
  texture: THREE.CanvasTexture;
  w: number;
  h: number;
}

function drawPlate(text: string, status: Glyph | undefined, marks: readonly Glyph[], selected: boolean, px: number): Drawn {
  const pad = Math.round(px * 0.6);
  const gap = Math.round(px * 0.45);
  const box = px + 1;
  const h = px + 14;
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  const font = `600 ${px}px ${FACE}`;
  c.font = font;
  const w = Math.ceil(pad * 2 + c.measureText(text).width + (status ? box + gap : 0) + marks.length * (box + gap));
  const res = 2; // drawn at twice the size so the plate stays sharp on dense screens
  canvas.width = w * res;
  canvas.height = h * res;
  c.scale(res, res);
  const ink = selected ? HEX.obsidian : HEX.text;
  c.fillStyle = selected ? HEX.text : "rgb(16 23 25 / 0.9)";
  c.strokeStyle = selected ? HEX.obsidian : HEX.moss;
  c.lineWidth = selected ? 2 : 1;
  c.beginPath();
  c.roundRect(1, 1, w - 2, h - 2, 3);
  c.fill();
  c.stroke();
  let x = pad;
  const top = (h - box) / 2;
  if (status) {
    drawGlyph(c, status, x, top, box, selected ? ink : undefined);
    x += box + gap;
  }
  c.font = font;
  c.fillStyle = ink;
  c.textBaseline = "middle";
  c.fillText(text, x, h / 2 + 1);
  x += c.measureText(text).width + gap;
  for (const m of marks) {
    drawGlyph(c, m, x, top, box, selected ? ink : undefined);
    x += box + gap;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return { texture, w, h };
}

/** 1 once the label face has loaded, so plates drawn with the fallback face are drawn again. */
function useFace(): number {
  const [ready, setReady] = useState(0);
  useEffect(() => {
    let live = true;
    void document.fonts?.load(`600 14px ${FACE}`).then(() => live && setReady(1), () => undefined);
    return () => void (live = false);
  }, []);
  return ready;
}

export interface PlateProps {
  /** World position of the plate's bottom centre. */
  at: readonly [number, number, number];
  text: string;
  /** Shown before the name. */
  status?: Glyph;
  /** Shown after the name. */
  marks?: readonly Glyph[];
  selected?: boolean;
  /** Hang the plate to the right of its point instead of centring it there. */
  fromLeft?: boolean;
  onClick?: () => void;
}

export function Plate({ at, text, status, marks = [], selected = false, fromLeft = false, onClick }: PlateProps) {
  const size = useThree((s) => s.size);
  const face = useFace();
  const cursor = useCursor();
  const px = size.width < 560 ? 12 : 14;
  const key = marks.join();
  const plate = useMemo(() => drawPlate(text, status, key ? (key.split(",") as Glyph[]) : [], selected, px), [text, status, key, selected, px, face]);
  useEffect(() => () => plate.texture.dispose(), [plate]);
  const unit = usePixel();
  const short = useShort();
  const click = onClick
    ? {
        ...cursor,
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta < 6) onClick();
        },
      }
    : {};
  if (short && !selected) return null; // the names would cover each other; the object list has them all
  return (
    <sprite position={[at[0], at[1], at[2]]} scale={[plate.w * unit, plate.h * unit, 1]} center={[fromLeft ? 0 : 0.5, 0]} renderOrder={10} layers={OVERLAY} {...click}>
      <spriteMaterial map={plate.texture} transparent depthTest={false} depthWrite={false} sizeAttenuation={false} fog={false} toneMapped={false} />
    </sprite>
  );
}
