import { resolve } from "node:path";
import { defineConfig } from "vite";

const repo = resolve(import.meta.dirname, "../..");

// Static site. `base: "./"` keeps it deployable under any sub-path.
// The aliases point at the real engine and the shared view-models, so the page runs the game's own code.
export default defineConfig({
  base: "./",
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
