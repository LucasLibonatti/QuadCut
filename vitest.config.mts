import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  publicDir: false,
  resolve: { alias: {
    "/ffmpeg/classes.js": fileURLToPath(new URL("./node_modules/@ffmpeg/ffmpeg/dist/esm/classes.js", import.meta.url)),
    "@": fileURLToPath(new URL("./src", import.meta.url)),
    "server-only": "next/dist/compiled/server-only/empty.js",
  } },
  test: { include: ["tests/**/*.test.ts"], isolate: false, maxWorkers: 2, pool: "threads" },
});
