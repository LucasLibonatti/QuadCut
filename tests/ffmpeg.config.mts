import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  publicDir: false,
  resolve: { alias: {
    "@": fileURLToPath(new URL("../src", import.meta.url)),
    "/ffmpeg/classes.js": fileURLToPath(new URL("../node_modules/@ffmpeg/ffmpeg/dist/esm/classes.js", import.meta.url)),
  } },
  test: { include: ["tests/ffmpeg.integration.mjs"], testTimeout: 60_000, hookTimeout: 30_000 },
});
