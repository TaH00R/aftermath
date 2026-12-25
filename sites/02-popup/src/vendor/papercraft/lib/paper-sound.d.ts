// Types for the parts of paper-sound.js this site uses. The kit itself is unmodified.
export class PaperSound {
  constructor(opts?: { spacing?: number; spacingJitter?: number; maxVoices?: number; falloff?: number; volume?: number; groupWindow?: number });
  unlock(): void;
  setMuted(muted: boolean): void;
  flap(opts?: { size?: number; up?: boolean; pan?: number; distance?: number; seed?: number | null; key?: string | number | null }): boolean;
}

export function hashSeed(...parts: unknown[]): number;
