import { validateCsrf } from "@/lib/security/csrf";
import { signStreamTicket } from "@/lib/security/hmac-ticket";
import { logEvent } from "@/lib/security/logger";
import { assertAllowedMediaCdnUrl } from "@/lib/security/ssrf-guard";
import { extractCleanSocialUrl } from "@/lib/url/social-url-parser";
import { ApiError, apiError, MAX_STREAM_VIDEO_BYTES, validateExtractRequest } from "@/lib/validation/schemas";
import { extractVideo, isMock } from "@/server/extractors";
import { readJson } from "@/server/extractors/read-json";
import type { ExtractSuccessDTO, SocialPlatform } from "@/types/contracts";

function methodNotAllowed() {
  const error = apiError("INVALID_INPUT", 405);
  error.headers.set("Allow", "POST");
  return error;
}

export {
  methodNotAllowed as GET,
  methodNotAllowed as PUT,
  methodNotAllowed as PATCH,
  methodNotAllowed as DELETE,
  methodNotAllowed as OPTIONS,
};

export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  let platform: SocialPlatform | undefined;
  try {
    if (!validateCsrf(request)) throw new ApiError("CSRF_REJECTED", 403);
    const input = await readJson(request, 12_288).catch((error) => {
      throw new ApiError("INVALID_INPUT", error instanceof RangeError ? 413 : 400);
    });
    const dto = validateExtractRequest(input);
    const clean = extractCleanSocialUrl(dto.url);
    if (!clean) throw new ApiError("UNSUPPORTED_PLATFORM", 400);
    platform = clean.platform;
    const media = await extractVideo(clean.url, platform, dto.turnstileToken, request.signal);
    if ((media.contentLengthBytes ?? 0) > MAX_STREAM_VIDEO_BYTES) throw new ApiError("VIDEO_TOO_LARGE", 413);
    let signedStreamUrl: string;
    if (isMock()) {
      signedStreamUrl = media.mediaUrl;
    } else {
      assertAllowedMediaCdnUrl(media.mediaUrl);
      const ticket = await signStreamTicket(media.mediaUrl, platform);
      signedStreamUrl = "/api/media/stream?token=" + encodeURIComponent(ticket);
    }
    const lowQuotaNotice = media.quotaRemaining !== undefined && media.quotaRemaining < 15;
    logEvent({
      event: lowQuotaNotice ? "quota_low" : "extract_ok",
      level: lowQuotaNotice ? "warn" : "info",
      platform, statusCode: 200, latencyMs: Date.now() - started, quotaRemaining: media.quotaRemaining,
    });
    return Response.json({
      ok: true,
      media: {
        platform, title: media.title, mimeType: media.mimeType,
        durationHintSec: media.durationSec, contentLengthHint: media.contentLengthBytes,
        directMediaUrl: media.mediaUrl, signedStreamUrl,
      },
      meta: { lowQuotaNotice },
    } satisfies ExtractSuccessDTO, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const { code, status } = error instanceof ApiError ? error : new ApiError("UPSTREAM_UNAVAILABLE", 503);
    logEvent({
      event: code === "TURNSTILE_FAILED" ? "turnstile_reject"
        : code === "QUOTA_CIRCUIT_OPEN" ? "circuit_opened"
        : code === "UPSTREAM_UNAVAILABLE" ? "upstream_error" : "extract_blocked",
      level: "warn", platform, errorCode: code, statusCode: status, latencyMs: Date.now() - started,
    });
    return apiError(code, status);
  }
}
