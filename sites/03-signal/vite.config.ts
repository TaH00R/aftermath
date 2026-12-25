import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { STATE_LABEL, STATE_SYMBOL, STATUS } from "../shared/status.ts";
import { BRAND } from "./src/brand.ts";

const here = import.meta.dirname;
const repo = resolve(here, "../..");
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Text that must be readable with scripts off is written into the HTML at build time:
// the name from src/brand.ts, the status record exactly as sites/shared/status.ts has it,
// and NOTICE.md on the credits page.
const staticText: Plugin = {
  name: "signal-static-text",
  transformIndexHtml: {
    order: "pre",
    handler(html) {
      const status = STATUS.map(
        (s) =>
          `<li><span class="state" data-state="${s.state}"><span aria-hidden="true">${STATE_SYMBOL[s.state]}</span> ${esc(STATE_LABEL[s.state])}</span>` +
          `<span class="what">${esc(s.label)}</span><span class="note">${esc(s.note)}</span></li>`,
      ).join("\n");
      // Function replacers, so a "$" in the text is never read as a replacement pattern.
      return html
        .replaceAll("<!--BRAND-->", () => BRAND.markup)
        .replace("<!--STATUS-->", () => status)
        .replace("<!--NOTICE-->", () => esc(readFileSync(resolve(here, "NOTICE.md"), "utf8")));
    },
  },
};

// The fonts' licence asks that every copy of a font carries it. The licence file of each font package
// is copied into the build as it is, and the credits page links to the three copies.
const FONTS = { inter: "@fontsource-variable/inter", "space-grotesk": "@fontsource-variable/space-grotesk", "ibm-plex-mono": "@fontsource/ibm-plex-mono" };
const fontLicences: Plugin = {
  name: "signal-font-licences",
  generateBundle() {
    for (const [font, pkg] of Object.entries(FONTS))
      this.emitFile({ type: "asset", fileName: `licences/${font}-OFL.txt`, source: readFileSync(resolve(here, "node_modules", pkg, "LICENSE"), "utf8") });
  },
};

export default defineConfig({
  base: "./",
  plugins: [staticText, fontLicences],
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
    rollupOptions: { input: { index: resolve(here, "index.html"), credits: resolve(here, "credits.html") } },
  },
});
