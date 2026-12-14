import "server-only";
import { ApiError } from "@/lib/validation/schemas";
import type { SocialPlatform } from "@/types/contracts";
import { MockExtractorAdapter } from "./mock-adapter";
import { QuotaExceeded, RapidApiSocialAdapter } from "./rapidapi-adapter";
import { turnstileConfigured, verifyTurnstile } from "./turnstile";
import type { SocialExtractorProvider } from "./types";

// Apenas o instante de reabertura. Instâncias serverless não compartilham memória.
let blockedUntil = 0;

export function isMock() {
  return process.env.NODE_ENV !== "production" && (process.env.EXTRACTOR_PROVIDER ?? "mock") === "mock";
}

export function isCircuitOpen() {
  if (process.env.EXTRACTOR_CIRCUIT_FORCE_OPEN === "true") return true;
  if (isMock()) return false;
  return Date.now() < blockedUntil ||
    (process.env.EXTRACTOR_PROVIDER ?? "rapidapi") !== "rapidapi" ||
    !process.env.APP_ORIGIN ||
    (process.env.STREAM_SIGNING_SECRET?.trim().length ?? 0) < 32 ||
    !turnstileConfigured() || !RapidApiSocialAdapter.configured();
}

export async function extractVideo(url: string, platform: SocialPlatform, token: string, signal: AbortSignal) {
  if (isCircuitOpen()) throw new ApiError("QUOTA_CIRCUIT_OPEN", 503);
  const mock = isMock();
  if (mock ? token !== "mock-local-only" : !await verifyTurnstile(token, signal)) {
    throw new ApiError("TURNSTILE_FAILED", 403);
  }
  // Outra requisição pode ter aberto o circuito durante a validação.
  if (isCircuitOpen()) throw new ApiError("QUOTA_CIRCUIT_OPEN", 503);
  const provider: SocialExtractorProvider = mock ? new MockExtractorAdapter() : new RapidApiSocialAdapter();
  try {
    return await provider.extract(url, platform, AbortSignal.any([signal, AbortSignal.timeout(8_000)]));
  } catch (error) {
    const failure = error instanceof ApiError ? error : new ApiError("UPSTREAM_UNAVAILABLE", 503);
    if (!mock && !signal.aborted) {
      if (error instanceof QuotaExceeded) {
        const seconds = Math.max(1, Math.min(error.retrySeconds, 31 * 86_400));
        blockedUntil = Math.max(blockedUntil, Date.now() + seconds * 1_000);
      } else if (failure.code === "UPSTREAM_UNAVAILABLE") {
        blockedUntil = Math.max(blockedUntil, Date.now() + 60_000);
      }
    }
    throw failure;
  }
}
