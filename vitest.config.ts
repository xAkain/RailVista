import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests import workspace packages (`@railvista/contracts`, `@railvista/geo`, ...)
// whose package.json points at ./dist, which does not exist on a fresh clone.
// Alias them to their TypeScript sources so `pnpm test` works before a build.
function pkgSource(name: string): string {
  return fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));
}

export default defineConfig({
  resolve: {
    alias: {
      "@railvista/contracts": pkgSource("contracts"),
      "@railvista/domain": pkgSource("domain"),
      "@railvista/geo": pkgSource("geo"),
      "@railvista/observability": pkgSource("observability"),
      "@railvista/ui": fileURLToPath(new URL("./packages/ui/src/index.tsx", import.meta.url)),
    },
  },
  test: {
    include: [
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
    ],
    environment: "node",
  },
});
