import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { preloadEngine, probeVideo, terminateEngine, transcodeSquareClip } from "@/lib/video/ffmpeg-engine";

function mockWorker() {
  return {
    load: vi.fn().mockResolvedValue(true),
    writeFile: vi.fn().mockResolvedValue(true),
    readFile: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    deleteFile: vi.fn().mockResolvedValue(true),
    on: vi.fn(),
    off: vi.fn(),
    ffprobe: vi.fn().mockResolvedValue(-1),
    exec: vi.fn().mockResolvedValue(0),
    terminate: vi.fn(),
  };
}

let worker: ReturnType<typeof mockWorker>;
const options = {
  file: new Blob(["video"]), startSec: 1, durationSec: 5,
  crop: { w: 720, h: 720, x: 0, y: 280 },
  profile: "strict_480kb" as const, includeAudio: true, hdr: false,
  onProgress: () => undefined,
};

beforeEach(() => {
  worker = mockWorker();
  vi.stubGlobal("location", { origin: "https://studio.example" });
  vi.doMock("/ffmpeg/classes.js", () => ({ FFmpeg: class { constructor() { return worker; } } }));
});

afterEach(() => {
  terminateEngine();
  vi.useRealTimers();
  vi.doUnmock("/ffmpeg/classes.js");
  vi.unstubAllGlobals();
});

it("compartilha uma única carga do Worker e dos arquivos locais", async () => {
  await Promise.all([preloadEngine(), preloadEngine()]);
  expect(worker.load).toHaveBeenCalledOnce();
  expect(worker.load).toHaveBeenCalledWith({
    classWorkerURL: "https://studio.example/ffmpeg/worker.js",
    coreURL: "https://studio.example/ffmpeg/ffmpeg-core.js",
    wasmURL: "https://studio.example/ffmpeg/ffmpeg-core.wasm",
  });
});

it("respeita a rotação, identifica PQ e não inventa uma faixa de áudio", async () => {
  worker.readFile.mockResolvedValue(JSON.stringify({
    streams: [{ codec_type: "video", color_transfer: "smpte2084", width: 1920, height: 1080, side_data_list: [{ rotation: -90 }] }],
    format: { duration: "4.2" },
  }));
  expect(await probeVideo(options.file)).toEqual({
    hasAudio: false, hdr: true, width: 1080, height: 1920, duration: 4.2,
  });
  expect(worker.deleteFile).toHaveBeenCalledTimes(2);
});

it("recusa arquivos vazios, grandes demais e números inválidos antes da carga", async () => {
  await expect(probeVideo(new Blob())).rejects.toThrow();
  await expect(probeVideo({ size: 120 * 1024 * 1024 + 1 } as Blob)).rejects.toThrow("120 MB");
  await expect(transcodeSquareClip({ ...options, startSec: NaN })).rejects.toThrow();
  await expect(transcodeSquareClip({ ...options, crop: { ...options.crop, x: 5 } })).rejects.toThrow();
  expect(worker.load).not.toHaveBeenCalled();
});

it("recomprime com orçamento menor e entrega uma cópia isolada do MEMFS", async () => {
  const bytes = new Uint8Array([9, 8, 7]);
  worker.readFile.mockResolvedValueOnce(new Uint8Array(480_000)).mockResolvedValueOnce(bytes);
  const output = await transcodeSquareClip(options);
  bytes.fill(0);
  expect(new Uint8Array(await output.arrayBuffer())).toEqual(new Uint8Array([9, 8, 7]));
  expect(worker.exec).toHaveBeenCalledTimes(2);
  const [first, retry] = worker.exec.mock.calls.map(([args]) => args as string[]) as [string[], string[]];
  const rate = (args: string[]) => parseInt(args[args.indexOf("-maxrate") + 1]!, 10);
  expect(rate(retry)).toBeLessThan(rate(first));
  for (const args of [first, retry]) {
    expect(args).toContain("0:a:0?");
    expect(args[args.indexOf("-protocol_whitelist") + 1]).toBe("file");
    expect(args[args.indexOf("-format_whitelist") + 1]).not.toMatch(/concat|hls|dash/);
    expect(args.join(" ")).toContain("-map_metadata -1 -map_metadata:s -1");
  }
  expect(worker.deleteFile).toHaveBeenCalledTimes(2);
});

it("não entrega arquivos acima do perfil e respeita o controle de mudo", async () => {
  worker.readFile.mockResolvedValue(new Uint8Array(800_000));
  await expect(transcodeSquareClip({
    ...options, includeAudio: false, profile: "standard_800kb",
  })).rejects.toThrow("grande demais");
  expect(worker.exec).toHaveBeenCalledTimes(3);
  expect(worker.exec.mock.calls[0]?.[0]).toContain("-an");
  expect(worker.exec.mock.calls[0]?.[0]).not.toContain("0:a:0?");
  expect(worker.deleteFile).toHaveBeenCalledTimes(2);
});

it("remove o callback e ambos os arquivos quando o encoder falha", async () => {
  worker.exec.mockResolvedValue(1);
  await expect(transcodeSquareClip(options)).rejects.toThrow("converter");
  expect(worker.off).toHaveBeenCalledWith("progress", worker.on.mock.calls[0]?.[1]);
  expect(worker.deleteFile).toHaveBeenCalledTimes(2);
  expect(worker.readFile).not.toHaveBeenCalled();
});

it("interrompe o Worker após 45 s e permite outra carga", async () => {
  await preloadEngine();
  vi.useFakeTimers();
  worker.exec.mockReturnValue(new Promise(() => {}));
  const stalled = expect(transcodeSquareClip(options)).rejects.toThrow("45 segundos");
  await vi.advanceTimersByTimeAsync(45_000);
  await stalled;
  expect(worker.terminate).toHaveBeenCalledOnce();
  await preloadEngine();
  expect(worker.load).toHaveBeenCalledTimes(2);
});
