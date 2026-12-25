import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { STATE_LABEL, STATE_SYMBOL, STATUS } from "../shared/status";
import { BRAND_NAME, brandMarkup } from "./src/brand";

const here = import.meta.dirname;
const repo = resolve(here, "../..");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Writes the status record and the name into the page at build time, so both read with scripts off. */
function pageData(): Plugin {
  const items = STATUS.map(
    (s) =>
      `<li class="status-item" data-state="${s.state}"><span class="state"><span class="sym" aria-hidden="true">${STATE_SYMBOL[s.state]}</span> ${esc(STATE_LABEL[s.state])}</span><span class="what"><strong>${esc(s.label)}.</strong> ${esc(s.note)}</span></li>`,
  ).join("\n");
  return {
    name: "page-data",
    transformIndexHtml: (html) => html.replace("<!--status-list-->", items).replaceAll("<!--brand-->", brandMarkup).replaceAll("%BRAND%", BRAND_NAME),
  };
}

/** Third-party licence texts, read from the installed packages, never retyped. */
const LICENCES: [string, string][] = [
  ["papercraft kit", "src/vendor/papercraft/LICENSE"],
  ["three", "node_modules/three/LICENSE"],
  ["@fontsource-variable/inter", "node_modules/@fontsource-variable/inter/LICENSE"],
  ["@fontsource-variable/space-grotesk", "node_modules/@fontsource-variable/space-grotesk/LICENSE"],
  ["@fontsource/ibm-plex-mono", "node_modules/@fontsource/ibm-plex-mono/LICENSE"],
];

function creditsText(): string {
  const parts = [readFileSync(resolve(here, "NOTICE.md"), "utf8")];
  for (const [name, path] of LICENCES) {
    const file = resolve(here, path);
    parts.push(`\n\n======== ${name}: ${path} ========\n\n` + (existsSync(file) ? readFileSync(file, "utf8") : "Licence file not found at build time."));
  }
  return parts.join("");
}

/** Ships NOTICE.md and the licence texts as credits.txt, the page the footer links to. */
function credits(): Plugin {
  return {
    name: "credits",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "credits.txt", source: creditsText() });
    },
    configureServer(server) {
      server.middlewares.use("/credits.txt", (_req, res) => {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(creditsText());
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [pageData(), credits()],
  resolve: {
    alias: {
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@aftermath/showcase": resolve(repo, "sites/shared/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  preview: { host: "127.0.0.1" },
  build: { target: "es2022", sourcemap: true },
});
