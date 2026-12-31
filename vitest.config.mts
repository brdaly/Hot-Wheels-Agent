import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig.json maps "@/*" to "./*", but this config did not, so any module
  // reached through that alias could not be imported from a test. Four app routes
  // import that way; only the two that happen to use relative paths were testable.
  resolve: {
    alias: [{ find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) }],
  },
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      thresholds: {
        statements: 60,
        branches: 45,
        functions: 70,
        lines: 65,
      },
    },
  },
});
