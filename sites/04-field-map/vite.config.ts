import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { STATE_LABEL, STATE_SYMBOL, STATUS } from "../shared/status.ts";
import { BUILT, CITY, FOOTER, HARVEST, NAME, NEXT, NOT, OPENING, PLACES, SHOWN, SITE, TOOLS, WAYS, WHY } from "./src/copy.ts";

const repo = resolve(import.meta.dirname, "../..");

/**
 * The page with scripts off: the same copy the app shows, written into <noscript> at build time.
 * Nothing here is typed in twice: the sentences come from src/copy.ts and the record of what is
 * built comes from sites/shared/status.ts.
 */
function staticCopy(): Plugin {
  const t = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const ps = (lines: string[]) => lines.map(l => `<p>${t(l)}</p>`).join("");
  const state = (s: keyof typeof STATE_LABEL) => `<span aria-hidden="true">${STATE_SYMBOL[s]}</span> ${t(STATE_LABEL[s])}`;
  const html = `<main class="no-script-copy">
<h1>${t(NAME)}</h1>
<p>${t(OPENING.premise)}</p>
<p>${state("in-progress")}. ${t(OPENING.status)}</p>
<p><strong>${t(SITE.noscript)}</strong></p>
<h2>${t(CITY.heading)}</h2>
<p>${t(OPENING.premiseLong)}</p>
<ul>${PLACES.map(p => `<li><strong>${t(p.name)}</strong>. ${state(p.state)}. ${t(p.line)}</li>`).join("")}</ul>
<h2>${t(HARVEST.heading)}</h2>
${ps(HARVEST.briefing)}
<p>${t(HARVEST.modelNote)}</p>
<h2>${t(WHY.heading)}</h2>
${ps(WHY.text)}
<p>${t(WHY.boundary)}</p>
<h2>${t(NEXT.heading)}</h2>
${ps(NEXT.text)}
<h2>${t(SHOWN.heading)}</h2>
${ps(SHOWN.text)}
<p>${t(SHOWN.honesty)}</p>
<h2>${t(WAYS.heading)}</h2>
${ps(WAYS.text)}
<p>${state("in-progress")}. ${t(WAYS.modesLead)} ${t(WAYS.modes.join(", "))}. ${t(WAYS.modesTail)}</p>
<h2>${t(TOOLS.heading)}</h2>
<ul>${TOOLS.items.map(i => `<li><strong>${t(i.name)}</strong>. ${state(i.state)}. ${t(i.line)}</li>`).join("")}</ul>
<h2>${t(BUILT.heading)}</h2>
<ul>${STATUS.map(s => `<li>${state(s.state)}. <strong>${t(s.label)}</strong>. ${t(s.note)}</li>`).join("")}</ul>
<h2>${t(NOT.heading)}</h2>
<ul>${NOT.items.map(n => `<li>${t(n)}</li>`).join("")}</ul>
<footer>${ps(FOOTER.lines)}<p>${t(FOOTER.credits)}: NOTICE.md, beside this page's source.</p></footer>
</main>`;
  return { name: "aftermath-static-copy", transformIndexHtml: page => page.replace("<!--static-copy-->", html) };
}

/**
 * The licence text of everything that ships, copied into the built site as licences/<name>.txt
 * from the installed packages (NOTICE.md names each one).
 * shortcut: build only, so the links in the credits find nothing under `vite dev`.
 */
function licences(): Plugin {
  return {
    name: "aftermath-licences",
    generateBundle() {
      const mod = (name: string) => resolve(import.meta.dirname, "node_modules", name);
      const files: Record<string, string> = {
        "fabric-kit": resolve(import.meta.dirname, "src/lib/fabricui/LICENSE"),
        three: resolve(mod("three"), "LICENSE"),
        react: resolve(mod("react"), "LICENSE"),
        "react-dom": resolve(mod("react-dom"), "LICENSE"),
        // pnpm keeps a package's own dependencies beside the package itself
        scheduler: resolve(realpathSync(mod("react-dom")), "../scheduler/LICENSE"),
        tailwindcss: resolve(mod("tailwindcss"), "LICENSE"),
        inter: resolve(mod("@fontsource-variable/inter"), "LICENSE"),
        "space-grotesk": resolve(mod("@fontsource-variable/space-grotesk"), "LICENSE"),
        "ibm-plex-mono": resolve(mod("@fontsource/ibm-plex-mono"), "LICENSE"),
      };
      for (const [name, file] of Object.entries(files)) {
        this.emitFile({ type: "asset", fileName: `licences/${name}.txt`, source: readFileSync(file, "utf8") });
      }
    },
  };
}

// Static site. `base: "./"` keeps it deployable under any sub-path.
// The aliases point at the real engine and the shared view-models, so the page runs the game's own code.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), staticCopy(), licences()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@aftermath/showcase": resolve(repo, "sites/shared/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  preview: { host: "127.0.0.1" },
  // (the one large chunk is three.js, about 550 kB before gzip: it is asked for only when a result is first drawn)
  build: { target: "es2022", chunkSizeWarningLimit: 600 },
});
