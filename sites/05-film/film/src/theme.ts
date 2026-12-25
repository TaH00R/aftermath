// The film's palette and type: DESIGN.md's eight anchors and three families, bundled as local packages.
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';

export const W = 1920;
export const H = 1080;

export const color = {
  obsidian: '#101719',
  ruins: '#25322F',
  moss: '#607C6B',
  recovery: '#A8D5BA',
  warning: '#D8A65D',
  critical: '#CB6262',
  scientific: '#739FBD',
  text: '#E0ECE7',
  /** Text for labels that sit beside a number: 9.6 to 1 on obsidian. */
  soft: '#A9BDB4',
} as const;

export const font = {
  display: '"Space Grotesk Variable", sans-serif',
  body: '"Inter Variable", sans-serif',
  mono: '"IBM Plex Mono", monospace',
} as const;

/** Every face the film sets type in. The film waits for these before its first frame is drawn. */
export const FACES = ['600 60px "Space Grotesk Variable"', '500 30px "Inter Variable"', '600 30px "Inter Variable"', '400 30px "IBM Plex Mono"', '500 30px "IBM Plex Mono"'];
