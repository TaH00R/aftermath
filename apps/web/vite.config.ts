import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const repo = resolve(import.meta.dirname, "../..");

// The licences of the bundled libraries come from Vite. The typefaces are only CSS and font files, so theirs are added here.
const fontLicences = {
  name: "font-licences",
  generateBundle(this: { emitFile(file: { type: "asset"; fileName: string; source: string }): void }) {
    const texts = ["@fontsource", "@fontsource-variable"].flatMap((scope) => {
      const dir = resolve(import.meta.dirname, "node_modules", scope);
      return readdirSync(dir).map((name) => `${scope}/${name}\n\n${readFileSync(resolve(dir, name, "LICENSE"), "utf8").trim()}\n`);
    });
    this.emitFile({ type: "asset", fileName: "licences/typefaces.txt", source: texts.join(`\n${"-".repeat(80)}\n\n`) });
  },
};

// The app runs the engine and the authored content directly: no server is needed to play.
export default defineConfig({
  base: "./",
  plugins: [react(), fontLicences],
  resolve: {
    alias: {
      "@aftermath/contracts": resolve(repo, "packages/contracts/src/index.ts"),
      "@aftermath/simulation": resolve(repo, "packages/simulation/src/index.ts"),
      "@content": resolve(repo, "content/index.ts"),
    },
  },
  server: { host: "127.0.0.1", fs: { allow: [repo] } },
  preview: { host: "127.0.0.1" },
  build: { target: "es2022", sourcemap: true, license: { fileName: "licences/libraries.md" } },
  test: { environment: "node", include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});
