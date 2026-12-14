import { assertAllowedMediaCdnUrl } from "@/lib/security/ssrf-guard";
import { ApiError, MAX_STREAM_VIDEO_BYTES } from "@/lib/validation/schemas";
import type { NormalizedMediaDTO } from "@/types/contracts";

const mediaTypes = new Set(["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"]);
const tooLarge = () => new ApiError("VIDEO_TOO_LARGE", 413);
const cancelled = () => new DOMException("Carregamento do vídeo cancelado.", "AbortError");

async function download(url: string, mimeHint: string, signal: AbortSignal, proxy: boolean): Promise<Blob> {
  const response = await fetch(url, {
    signal,
    mode: proxy ? "same-origin" : "cors",
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });

  const length = Number(response.headers.get("content-length"));
  const mime = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (response.status === 413 || length > MAX_STREAM_VIDEO_BYTES) {
    void response.body?.cancel().catch(() => undefined);
    throw tooLarge();
  }
  if (response.status !== 200 || !response.body || (mime && mime !== "application/octet-stream" && !mediaTypes.has(mime))) {
    void response.body?.cancel().catch(() => undefined);
    if (proxy && response.status === 401) throw new ApiError("STREAM_TICKET_INVALID", 401);
    throw new Error("Resposta de vídeo inválida.");
  }

  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (signal.aborted) throw cancelled();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_STREAM_VIDEO_BYTES) throw tooLarge();
      parts.push(chunk.value);
    }
    if (!bytes) throw new Error("Vídeo vazio.");
    const fallback = mediaTypes.has(mimeHint) ? mimeHint : "video/mp4";
    return new Blob(parts, { type: mime && mediaTypes.has(mime) ? mime : fallback });
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function fetchRemoteMedia(media: NormalizedMediaDTO, signal: AbortSignal): Promise<Blob> {
  if (signal.aborted) throw cancelled();
  if ((media.contentLengthHint ?? 0) > MAX_STREAM_VIDEO_BYTES) throw tooLarge();
  const direct = media.directMediaUrl;
  const proxy = media.signedStreamUrl;
  const mock = direct === "/api/mock-video" && proxy === direct;
  try {
    if (!mock) assertAllowedMediaCdnUrl(direct);
    try {
      return await download(direct, media.mimeType, signal, false);
    } catch (error) {
      // CORS, redirecionamento ou erro da CDN. Nunca repetir um download grande ou cancelado.
      if (signal.aborted || error instanceof ApiError || mock) throw error;
      if (!/^\/api\/media\/stream\?token=[\w.-]+$/.test(proxy)) throw error;
      return await download(proxy, media.mimeType, signal, true);
    }
  } catch (error) {
    if (signal.aborted) throw cancelled();
    if (error instanceof ApiError) throw error;
    throw new Error("Não foi possível carregar o vídeo. Confira a conexão e o limite de 35 MB ou abra o arquivo da galeria.");
  }
}
