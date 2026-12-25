import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { STATE_LABEL, STATE_SYMBOL, STATUS } from "../shared/status.ts";

const here = import.meta.dirname;
const repo = resolve(here, "../..");
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The licence files that ship inside the installed packages. GSAP's package has none: see NOTICE.md. */
const LICENCES = [
  ["three", "three"],
  ["inter", "@fontsource-variable/inter"],
  ["space-grotesk", "@fontsource-variable/space-grotesk"],
  ["ibm-plex-mono", "@fontsource/ibm-plex-mono"],
] as const;

/**
 * Writes the status list and the credits into the HTML at build time, so both read with scripts off,
 * and copies the packages' licence texts into the built site.
 */
const staticContent = (): Plugin => ({
  name: "aftermath-static-content",
  generateBundle() {
    for (const [name, pkg] of LICENCES)
      this.emitFile({ type: "asset", fileName: `licences/${name}.txt`, source: readFileSync(resolve(here, "node_modules", pkg, "LICENSE"), "utf8") });
  },
  transformIndexHtml: (html) =>
    html
      .replace("<!--STATUS-->", () =>
        STATUS.map(
          (s) =>
            `<li><span class="state" data-state="${s.state}"><span aria-hidden="true">${STATE_SYMBOL[s.state]}</span> ${esc(STATE_LABEL[s.state])}</span>` +
            `<strong>${esc(s.label)}</strong><span class="why">${esc(s.note)}</span></li>`,
        ).join("\n"),
      )
      .replace("<!--NOTICE-->", () => esc(readFileSync(resolve(here, "NOTICE.md"), "utf8"))),
});

// Static site. `base: "./"` keeps it deployable under any sub-path.
// The aliases point at the real engine and the shared view-models, so the page runs the game's own code.
export default defineConfig({
  base: "./",
  plugins: [staticContent()],
  resolve: {
    alias: {
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@aftermath/showcase": resolve(repo, "sites/shared/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  preview: { host: "127.0.0.1" },
  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 700, // three.js is one lazy chunk of about 580 kB, loaded after the page is readable
    rolldownOptions: {
      input: { index: resolve(here, "index.html"), credits: resolve(here, "credits.html") },
      // Vite drops licence banners when it minifies. three.js and GSAP both need theirs kept in the shipped files.
      output: { comments: { legal: true } },
    },
  },
});
