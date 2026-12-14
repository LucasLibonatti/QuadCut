// Desenvolvimento e QA. Esta cartela não depende de arquivos do usuário.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import createCore from "@ffmpeg/core";

globalThis.self = { location: { href: import.meta.url } };
const core = await createCore({
  wasmBinary: await readFile("node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm"),
});
const width = 240, height = 426, frames = 240;
const pixels = new Uint8Array(width * height * 3 * frames);
const pcm = new Int16Array(44100 * frames / 20);
const notes = [220, 330, 440, 554.37, 329.63, 246.94, 440, 369.99];
for (let i = 0; i < pcm.length; i++) {
  const t = i / 44100;
  const phase = t % 0.375;
  const f = notes[Math.floor(t / 0.375) % 8];
  pcm[i] = Math.sin(phase * 2 * Math.PI * f) * 9000 * Math.min(1, phase * 200) * Math.exp(-phase * 14);
}

for (let n = 0; n < frames; n++) {
  const t = n / 20;
  const pulse = Math.exp(-10 * (t % 0.375));
  const radius = 58 + pulse * 14;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = ((n * height + y) * width + x) * 3;
      const d = Math.hypot(x - 120, y - 213);
      const angle = Math.atan2(y - 213, x - 120) - t * 2;
      const bars = Math.abs(y - 213) < (12 + 32 * pulse + 9 * Math.cos(x / 11 + t * 4)) &&
        Math.abs(x - 120) < 42 && (x + 2) % 8 < 5;
      const ring = Math.abs(d - radius) < 1 || (d > 87 && d < 94 && Math.sin(angle * 36) > 0.5);
      const dot = Math.abs(d - 80) < 6 && Math.cos(angle) > 0.997;
      const grid = x % 20 === 0 || (y + 7) % 20 === 0;
      const color = dot ? [255,90,54] : bars ? [212,255,51] : ring ? [164,186,141] :
        grid ? [36,42,56] : [13,16,22];
      pixels.set(color, offset);
    }
  }
}
core.FS.writeFile("frames.rgb", pixels);
core.FS.writeFile("sound.raw", new Uint8Array(pcm.buffer));
core.setLogger(({ message }) => console.log(message));
const code = core.exec("-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "240x426",
  "-r", "20", "-i", "frames.rgb", "-f", "s16le", "-ar", "44100", "-ac", "1", "-i", "sound.raw",
  "-c:v", "libx264", "-profile:v", "baseline", "-pix_fmt", "yuv420p", "-preset", "veryfast",
  "-c:a", "aac", "-b:a", "64k", "-map_metadata", "-1", "-fflags", "+bitexact",
  "-movflags", "+faststart", "-map", "0:v:0", "-map", "1:a:0?", "calibration.mp4");
if (code !== 0) throw new Error("Falha ao gerar a mídia sintética");
await mkdir("tests/fixtures", {recursive: true});
await writeFile("tests/fixtures/calibration.mp4", core.FS.readFile("calibration.mp4"));
