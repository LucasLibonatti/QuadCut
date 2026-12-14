import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { calculateBitrateBudget } from "@/lib/math/bitrate-budget";
import { MAX_LOCAL_VIDEO_BYTES, validateClip } from "@/lib/validation/schemas";
import type { PixelCropRect, SizeBudgetProfile } from "@/types/contracts";

export interface VideoInfo {
  width: number;
  height: number;
  duration: number;
  hasAudio: boolean;
  hdr: boolean;
}

interface ClipOptions {
  file: Blob;
  startSec: number;
  durationSec: number;
  crop: PixelCropRect;
  profile: SizeBudgetProfile;
  includeAudio: boolean;
  hdr: boolean;
  onProgress: (percent: number) => void;
}

const WATCHDOG_MS = 45_000;
const PREVIEW_LIMIT = 48 * 1024 * 1024;
// Apenas contêineres locais. Impede playlists, concat, protocolos de rede e pipes.
const localInput = [
  "-protocol_whitelist", "file",
  "-format_whitelist", "mov,mp4,m4a,3gp,3g2,mj2,matroska,webm",
];
const invalidVideo = "Não foi possível ler o vídeo. Tente outro MP4, MOV, WebM ou MKV.";
const failedExport = "Não foi possível converter este vídeo. Tente um trecho menor ou outro arquivo.";
export class VideoError extends Error {}

let engine: FFmpeg | undefined;
let loading: Promise<FFmpeg> | undefined;
let generation = 0;
let activeJob: number | undefined;
let sequence = 0;

export function terminateEngine() {
  generation++;
  engine?.terminate();
  engine = undefined;
  loading = undefined;
  activeJob = undefined;
}

async function withWatchdog<T>(operation: () => Promise<T>) {
  const current = generation;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new VideoError("O processamento levou mais de 45 segundos. Tente um vídeo menor."));
      if (generation === current) terminateEngine();
    }, WATCHDOG_MS);
  });
  try {
    return await Promise.race([operation(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export function preloadEngine(): Promise<FFmpeg> {
  if (loading) return loading;
  const current = generation;
  loading = withWatchdog(async () => {
    // O Worker do pacote usa import.meta.url dinâmico. Deixe o navegador resolver o ESM local.
    const { FFmpeg } = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ "/ffmpeg/classes.js");
    if (generation !== current) throw new VideoError("Carregamento cancelado.");
    const instance = new FFmpeg();
    engine = instance;
    const base = location.origin + "/ffmpeg/";
    await instance.load({
      classWorkerURL: base + "worker.js",
      coreURL: base + "ffmpeg-core.js",
      wasmURL: base + "ffmpeg-core.wasm",
    });
    return instance;
  }).catch(error => {
    if (generation === current) terminateEngine();
    if (error instanceof VideoError) throw error;
    throw new VideoError("Não foi possível carregar o editor local. Verifique a conexão e tente novamente.");
  });
  return loading;
}

// Um trabalho por Worker evita misturar callbacks e mantém no MEMFS só um vídeo por vez.
async function withFiles<T>(
  file: Blob,
  extension: "json" | "mp4",
  operation: (ffmpeg: FFmpeg, input: string, output: string) => Promise<T>,
): Promise<T> {
  if (!file.size) throw new VideoError(invalidVideo);
  if (file.size > MAX_LOCAL_VIDEO_BYTES) throw new VideoError("Escolha um vídeo de até 120 MB.");
  if (activeJob !== undefined) throw new VideoError("Aguarde o processamento atual.");
  const job = ++sequence;
  activeJob = job;
  const input = "in_" + job + ".media";
  const output = "out_" + job + "." + extension;
  try {
    const ffmpeg = await preloadEngine();
    return await withWatchdog(async () => {
      try {
        await ffmpeg.writeFile(input, new Uint8Array(await file.arrayBuffer()));
        return await operation(ffmpeg, input, output);
      } finally {
        await Promise.all([
          ffmpeg.deleteFile(input).catch(() => undefined),
          ffmpeg.deleteFile(output).catch(() => undefined),
        ]);
      }
    });
  } catch (error) {
    if (error instanceof VideoError) throw error;
    throw new VideoError(extension === "json" ? invalidVideo : failedExport);
  } finally {
    if (activeJob === job) activeJob = undefined;
  }
}

interface ProbedStream {
  codec_type?: string;
  width?: number;
  height?: number;
  duration?: string;
  color_transfer?: string;
  tags?: { rotate?: string };
  side_data_list?: { rotation?: number }[];
}

export async function probeVideo(file: Blob): Promise<VideoInfo> {
  return withFiles(file, "json", async (ffmpeg, input, output) => {
    // O core 0.12.10 pode devolver -1 mesmo ao concluir. O JSON é a fonte de verdade.
    await ffmpeg.ffprobe([
      "-v", "error", ...localInput,
      "-show_entries", "format=duration:stream=codec_type,width,height,duration,color_transfer:stream_tags=rotate:stream_side_data=rotation",
      "-of", "json", input, "-o", output,
    ]);
    const data = await ffmpeg.readFile(output, "utf8");
    if (typeof data !== "string") throw new VideoError(invalidVideo);
    const info: { streams?: ProbedStream[]; format?: { duration?: string } } = JSON.parse(data);
    const video = info.streams?.find(track => track.codec_type === "video");
    const { width, height } = video ?? {};
    if (!video || !width || !height || ![width, height].every(n => Number.isSafeInteger(n) && n >= 2 && n <= 16384)) {
      throw new VideoError(invalidVideo);
    }
    const rotation = video.side_data_list?.find(item => item.rotation != null)?.rotation ?? video.tags?.rotate;
    const swap = Math.abs(Number(rotation)) % 180 === 90;
    const duration = Number(video.duration) || Number(info.format?.duration);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 86400) throw new VideoError(invalidVideo);
    if (duration < 0.5) throw new VideoError("Escolha um vídeo com pelo menos 0,5 segundo.");
    return {
      width: swap ? height : width,
      height: swap ? width : height,
      duration,
      hasAudio: info.streams?.some(track => track.codec_type === "audio") ?? false,
      hdr: video.color_transfer === "smpte2084" || video.color_transfer === "arib-std-b67",
    };
  });
}

function filters(scale: string, hdr: boolean, crop?: PixelCropRect) {
  return [
    ...(crop ? ["crop=" + [crop.w, crop.h, crop.x, crop.y].join(":")] : []),
    "fps=20", scale, "setsar=1",
    ...(hdr ? [
      "zscale=matrixin=bt2020nc:primariesin=bt2020:transfer=linear:npl=100",
      "format=gbrpf32le", "zscale=primaries=bt709",
      "tonemap=tonemap=hable:desat=1",
      "zscale=transfer=bt709:matrix=bt709:range=limited",
    ] : []),
    "format=yuv420p",
  ].join(",");
}

type Budget = ReturnType<typeof calculateBitrateBudget>;

function encodeArgs(input: string, output: string, vf: string, budget: Budget, clip?: { start: number; duration: number }) {
  return [
    "-hide_banner", "-loglevel", "warning",
    ...(clip ? ["-ss", clip.start.toFixed(2)] : []),
    ...localInput, "-i", input,
    ...(clip ? ["-t", clip.duration.toFixed(2)] : ["-fs", String(PREVIEW_LIMIT)]),
    "-avoid_negative_ts", "make_zero", "-map", "0:v:0",
    ...(budget.audioKbps ? ["-map", "0:a:0?"] : ["-an"]),
    "-vf", vf, "-c:v", "libx264", "-preset", "veryfast",
    "-profile:v", "baseline", "-level", "3.0", "-pix_fmt", "yuv420p",
    "-crf", String(budget.crf), "-maxrate", budget.maxrateKbps + "k", "-bufsize", budget.bufsizeKbps + "k",
    ...(budget.audioKbps ? [
      "-c:a", "aac", "-b:a", budget.audioKbps + "k", "-ac", "1", "-ar", "44100", "-flags:a", "+bitexact",
    ] : []),
    "-map_metadata", "-1", "-map_metadata:s", "-1", "-map_chapters", "-1",
    "-fflags", "+bitexact", "-flags:v", "+bitexact",
    // Um valor vazio reativa a marca automática de libx264. O filtro remove também o SEI do encoder.
    "-metadata:s:v", "encoder= ", "-bsf:v", "filter_units=remove_types=6",
    "-movflags", "+faststart", "-y", output,
  ];
}

async function encode(ffmpeg: FFmpeg, args: string[], output: string) {
  if (await ffmpeg.exec(args) !== 0) throw new VideoError(failedExport);
  const data = await ffmpeg.readFile(output);
  if (typeof data === "string" || !data.byteLength) throw new VideoError(failedExport);
  return data;
}

function makeVideo(data: Uint8Array) {
  return new File([data.slice()], "quadcut-" + Date.now() + ".mp4", { type: "video/mp4" });
}

export async function transcodeSquareClip(options: ClipOptions): Promise<File> {
  const { file, startSec, durationSec, crop, profile, includeAudio, hdr, onProgress } = options;
  const clip = validateClip(startSec, durationSec, crop);
  const limit = profile === "strict_480kb" ? 480_000 : 800_000;
  const budget = calculateBitrateBudget(clip.duration, profile, includeAudio);
  const vf = filters("scale=512:512:flags=lanczos", hdr, clip.crop);
  onProgress(0);
  const result = await withFiles(file, "mp4", async (ffmpeg, input, output) => {
    let last = 0;
    const report = ({ time }: { time: number }) => {
      const percent = Math.min(99, Math.floor(time / (clip.duration * 10_000)));
      if (percent > last) onProgress(last = percent);
    };
    ffmpeg.on("progress", report);
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = await encode(ffmpeg, encodeArgs(input, output, vf, budget, clip), output);
        if (data.byteLength < limit) return makeVideo(data);
        // VBV limita a taxa de pico, mas pode gastar a reserva inicial inteira em cenas muito densas.
        const ratio = Math.min(0.75, 0.85 * limit / data.byteLength);
        budget.maxrateKbps = Math.max(90, Math.floor(budget.maxrateKbps * ratio));
        budget.bufsizeKbps = budget.maxrateKbps;
        budget.crf += 3;
      }
      throw new VideoError("O arquivo ficou grande demais. Selecione um trecho menor.");
    } finally {
      ffmpeg.off("progress", report);
    }
  });
  onProgress(100);
  return result;
}

/** Prévia temporária para navegadores sem decodificador nativo. O corte usa o original. */
export async function transcodePreview(file: Blob, info: VideoInfo): Promise<File> {
  const vf = filters("scale=512:512:force_original_aspect_ratio=decrease:force_divisible_by=2", info.hdr);
  const budget = calculateBitrateBudget(10, "standard_800kb", info.hasAudio);
  return withFiles(file, "mp4", async (ffmpeg, input, output) => {
    const data = await encode(ffmpeg, encodeArgs(input, output, vf, budget), output);
    if (data.byteLength >= PREVIEW_LIMIT) throw new VideoError("Escolha um vídeo menor para gerar a prévia.");
    return makeVideo(data);
  });
}
