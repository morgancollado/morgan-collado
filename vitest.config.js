import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";

/**
 * Unit tests for plain functions — content dates and the password gate. No
 * jsdom and no React.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
