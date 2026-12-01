import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules", "e2e"],
    coverage: {
      provider: "v8",
      // Gated to the browser damage calculation and the optimistic box changes,
      // the two areas whose behavior CI must hold steady.
      include: ["lib/calc/**/*.ts", "lib/hooks/useBoxManager.ts"],
      exclude: ["**/*.test.ts"],
      thresholds: {
        lines: 80,
        branches: 80,
      },
    },
  },
})
