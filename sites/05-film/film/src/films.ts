// The films in this project. vendor/cinetic/scripts/frames.mjs and vendor/cinetic/Sheet.tsx read this registry.
import type React from 'react';
import { Film } from './films/main/Film';
import T from './films/main/timeline.json';

export const FILMS: Record<string, { component: React.FC; duration: number; fps: number; width?: number; height?: number }> = {
  main: { component: Film, duration: T.duration, fps: 30, width: 1920, height: 1080 },
};
