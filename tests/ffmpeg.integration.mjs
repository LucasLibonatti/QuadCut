import { readFile } from "node:fs/promises";
import createCore from "@ffmpeg/core";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { probeVideo, terminateEngine, transcodePreview, transcodeSquareClip } from "@/lib/video/ffmpeg-engine";

let core;
let fixture;
let initialFiles;

function execute(method, args) {
  core[method](...args);
  const result = core.ret;
  core.reset();
  return result;
}

// Substitui só o transporte do Worker. Os codecs, filtros, ffprobe e MEMFS são os binários reais.
beforeAll(async () => {
  vi.stubGlobal("self", { location: { href: import.meta.url } });
  vi.stubGlobal("location", { origin: "https://studio.example" });
  core = await createCore({ wasmBinary: await readFile("public/ffmpeg/ffmpeg-core.wasm") });
  fixture = new File([await readFile("tests/fixtures/calibration.mp4")], "private.mp4");
  initialFiles = core.FS.readdir("/");
  vi.doMock("/ffmpeg/classes.js", () => ({
    FFmpeg: class {
      async load() { return true; }
      terminate() {}
      async ffprobe(args) { return execute("ffprobe", args); }
      async exec(args) { return execute("exec", args); }
      on(_, callback) { core.setProgress(callback); }
      off() { core.setProgress(() => {}); }
      async writeFile(path, data) { core.FS.writeFile(path, data); }
      async readFile(path, encoding) { return core.FS.readFile(path, { encoding: encoding ?? "binary" }); }
      async deleteFile(path) { core.FS.unlink(path); }
    },
  }));
});

afterEach(() => {
  expect(core.FS.readdir("/")).toEqual(initialFiles);
});

afterAll(() => {
  terminateEngine();
  vi.doUnmock("/ffmpeg/classes.js");
  vi.unstubAllGlobals();
});

async function inspect(file) {
  const data = Buffer.from(await file.arrayBuffer());
  core.FS.writeFile("check.media", data);
  execute("ffprobe", [
    "-v", "error", "-show_entries",
    "stream=codec_name,width,height,pix_fmt,profile,color_transfer,avg_frame_rate,duration:stream_tags:format_tags",
    "-of", "json", "check.media", "-o", "check.json",
  ]);
  const info = JSON.parse(core.FS.readFile("check.json", { encoding: "utf8" }));
  core.FS.unlink("check.media");
  core.FS.unlink("check.json");
  return { data, streams: info.streams };
}

async function checkClip(file, strict) {
  const { data, streams } = await inspect(file);
  expect(file.type).toBe("video/mp4");
  expect(data.length).toBeLessThan(strict ? 480_000 : 800_000);
  expect(data.indexOf("moov")).toBeGreaterThan(0);
  expect(data.indexOf("moov")).toBeLessThan(data.indexOf("mdat"));
  for (const tag of ["private", "x264", "Lavc", "Lavf", "CanaryTitle", "+23.55-046.63/"]) {
    expect(data.includes(tag)).toBe(false);
  }
  expect(streams[0]).toMatchObject({
    codec_name: "h264", profile: "Constrained Baseline",
    width: 512, height: 512, pix_fmt: "yuv420p", avg_frame_rate: "20/1",
  });
  return streams;
}

it("corta a cartela com áudio AAC, respeita o décimo de segundo e limpa o MEMFS", async () => {
  const info = await probeVideo(fixture);
  expect(info).toEqual({ width: 240, height: 426, duration: 12, hasAudio: true, hdr: false });
  const updates = [];
  const file = await transcodeSquareClip({
    file: fixture, startSec: 2.2, durationSec: 1.1, crop: { w: 240, h: 240, x: 0, y: 92 },
    includeAudio: true, profile: "standard_800kb", hdr: false, onProgress: percent => updates.push(percent),
  });
  const streams = await checkClip(file, false);
  expect(Number(streams[0].duration)).toBeCloseTo(1.1, 2);
  expect(streams[1]).toMatchObject({ codec_name: "aac", profile: "LC" });
  expect(updates[0]).toBe(0);
  expect(updates.at(-1)).toBe(100);
  expect(updates.some(n => n > 0 && n < 100)).toBe(true);
});

it("converte MOV HLG 10-bit sem áudio, gera prévia e remove título, GPS e dados do encoder", async () => {
  core.FS.writeFile("base.mp4", new Uint8Array(await fixture.arrayBuffer()));
  const result = execute("exec", [
    "-v", "error", "-i", "base.mp4", "-t", "0.6", "-an",
    "-vf", "scale=120:212,format=yuv420p10le", "-c:v", "libx264", "-preset", "ultrafast",
    "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc",
    "-metadata", "title=CanaryTitle", "-metadata", "location=+23.55-046.63/", "hdr.mov",
  ]);
  expect(result).toBe(0);
  const source = new File([core.FS.readFile("hdr.mov")], "hdr.mov");
  core.FS.unlink("base.mp4");
  core.FS.unlink("hdr.mov");

  const original = await inspect(source);
  expect(original.streams[0].pix_fmt).toBe("yuv420p10le");
  expect(original.data.includes("CanaryTitle")).toBe(true);
  const info = await probeVideo(source);
  expect(info).toMatchObject({ hasAudio: false, hdr: true });
  const preview = await inspect(await transcodePreview(source, info));
  expect(preview.streams[0].width / preview.streams[0].height).toBeCloseTo(120 / 212, 2);
  const output = await transcodeSquareClip({
    file: source, startSec: 0.1, durationSec: 0.5, crop: { w: 120, h: 120, x: 0, y: 44 },
    includeAudio: true, profile: "strict_480kb", hdr: info.hdr, onProgress() {},
  });
  const streams = await checkClip(output, true);
  expect(streams).toHaveLength(1);
  expect(streams[0].color_transfer).toBe("bt709");
});

it("rejeita mídia corrompida sem impedir a próxima leitura", async () => {
  await expect(probeVideo(new Blob(["invalido"]))).rejects.toThrow("ler o vídeo");
  expect((await probeVideo(fixture)).hasAudio).toBe(true);
});
