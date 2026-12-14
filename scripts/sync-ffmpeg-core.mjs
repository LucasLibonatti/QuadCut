import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const hashes = {
  "ffmpeg-core.js": "67a48f11645f85439f3fde4f2119042c16b374b910206b7a7a24f342e28dcae3",
  "ffmpeg-core.wasm": "9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7",
};
const directory = "public/ffmpeg/";
function check(file, buffer) {
  const hash = createHash("sha256").update(buffer).digest("hex");
  if (hash !== hashes[file]) throw new Error("SHA-256 inesperado em " + file);
  console.log(file, hash);
}

export async function verifyAssets() {
  for (const file of Object.keys(hashes)) check(file, await readFile(directory + file));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(directory, { recursive: true });
  for (const file of Object.keys(hashes)) {
    const bytes = await readFile("node_modules/@ffmpeg/core/dist/esm/" + file);
    check(file, bytes);
    await writeFile(directory + file, bytes);
  }
  // O Worker ESM precisa de import() nativo para resolver a URL do core em runtime.
  for (const file of ["classes.js", "utils.js", "worker.js", "const.js", "errors.js"]) {
    const source = await readFile("node_modules/@ffmpeg/ffmpeg/dist/esm/" + file, "utf8");
    await writeFile(directory + file, source.replace(/https:\/\/unpkg\.com\/[^\x60]+/, "/ffmpeg/ffmpeg-core.js"));
  }
  await verifyAssets();
}
