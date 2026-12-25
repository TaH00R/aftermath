import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

const here = import.meta.dirname;
const repo = resolve(here, "../..");

// The transcript and the status list are written by `pnpm test -u` from the engine (src/static.test.ts)
// and placed in index.html here, so they are in the page with scripts off.
const generated = {
  name: "aftermath-generated-fragments",
  transformIndexHtml: (html: string) =>
    html.replace(/<!--\s*generated:([\w-]+)\s*-->/g, (_, name: string) => readFileSync(resolve(here, `src/generated/${name}.html`), "utf8")),
};

export default defineConfig({
  base: "./",
  plugins: [generated],
  resolve: {
    alias: {
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@aftermath/showcase": resolve(repo, "sites/shared/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  preview: { host: "127.0.0.1" },
  build: { target: "es2022" },
  test: { include: ["src/**/*.test.ts"] },
});
