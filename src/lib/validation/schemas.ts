import type { ApiErrorCode, ApiErrorEnvelope, ExtractRequestDTO, PixelCropRect } from "@/types/contracts";
import { extractCleanSocialUrl } from "@/lib/url/social-url-parser";

export const MAX_STREAM_VIDEO_BYTES = 36_700_160;
export const MAX_LOCAL_VIDEO_BYTES = 120 * 1024 * 1024;

const messages: Record<ApiErrorCode, string> = {
  INVALID_INPUT: "Confira o link e tente novamente.",
  UNSUPPORTED_PLATFORM: "Rede ainda não suportada por link. Abra o vídeo da sua galeria.",
  PRIVATE_OR_RESTRICTED_MEDIA: "Este vídeo parece privado ou restrito. O QuadCut processa apenas links públicos.",
  TURNSTILE_FAILED: "Falha na verificação de segurança. Tente novamente ou use a galeria.",
  CSRF_REJECTED: "Origem não autorizada. Acesse o site diretamente e tente de novo.",
  VIDEO_TOO_LARGE: "Este vídeo passa de 35 MB. Use um clipe menor ou abra um arquivo da sua galeria.",
  QUOTA_CIRCUIT_OPEN: "Busca por link em pausa temporária. O corte pela galeria continua grátis e ilimitado.",
  UPSTREAM_UNAVAILABLE: "O serviço de links está indisponível. Tente novamente mais tarde ou use a galeria.",
  STREAM_TICKET_INVALID: "Link de vídeo inválido ou expirado. Faça uma nova busca.",
};

export class ApiError extends Error {
  constructor(readonly code: ApiErrorCode, readonly status: number) {
    super(messages[code]);
  }
}

export function apiError(code: ApiErrorCode, status: number): Response {
  const body: ApiErrorEnvelope = {
    ok: false, code, message: messages[code],
    suggestLocalFallback: !["CSRF_REJECTED", "INVALID_INPUT"].includes(code),
  };
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function validateExtractRequest(value: unknown): ExtractRequestDTO {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError("INVALID_INPUT", 400);
  const { url, turnstileToken } = value as Partial<ExtractRequestDTO>;
  if (typeof url !== "string" || url.length < 12 || url.length > 2048 ||
      !/^https:\/\/[^/]/i.test(url) || /[\s\x00-\x1f\x7f\\<>"']|%(?:25)*(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(url)) {
    throw new ApiError("INVALID_INPUT", 400);
  }
  const clean = extractCleanSocialUrl(url);
  if (!clean) throw new ApiError("UNSUPPORTED_PLATFORM", 400);
  if (typeof turnstileToken !== "string" || turnstileToken.length < 10 ||
      turnstileToken.length > 4096 || /[\s\x00-\x1f\x7f]/.test(turnstileToken)) {
    throw new ApiError("TURNSTILE_FAILED", 403);
  }
  return { url: clean.url, turnstileToken };
}

export function validateClip(start: number, duration: number, crop: PixelCropRect) {
  const { w, h, x, y } = crop;
  if (![start, duration, w, h, x, y].every(Number.isFinite) ||
      ![w, h, x, y].every(n => Number.isSafeInteger(n) && n >= 0 && n % 2 === 0) ||
      w !== h || w < 2 || x + w > 16384 || y + h > 16384) {
    throw new RangeError("Enquadramento inválido. Centralize o vídeo e tente novamente.");
  }
  return {
    start: Math.max(0, Math.min(start, 86400)),
    duration: Math.max(0.5, Math.min(10, duration)),
    crop: { w, h, x, y },
  };
}
