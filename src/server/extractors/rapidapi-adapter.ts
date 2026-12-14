import "server-only";
import { assertAllowedMediaCdnUrl } from "@/lib/security/ssrf-guard";
import { ApiError, MAX_STREAM_VIDEO_BYTES } from "@/lib/validation/schemas";
import type { SocialPlatform } from "@/types/contracts";
import { readJson } from "./read-json";
import type { RawExtractedVideo, SocialExtractorProvider } from "./types";

type Fields = Record<string, unknown>;
function object(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function number(value: unknown): number | undefined {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+(\.\d+)?$/.test(value))) return;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

const enabled = new Set<unknown>([true, 1, "1", "true"]);
function restricted(fields: Fields) {
  const flags = [
    "private", "isPrivate", "is_private", "live", "isLive", "is_live",
    "requiresLogin", "loginRequired", "login_required", "restricted", "isRestricted",
    "drm", "hasDrm", "isDrm", "isPaid", "paywall", "ageRestricted",
  ];
  const reason = [fields.status, fields.error, fields.message, fields.availability];
  return flags.some((key) => enabled.has(fields[key])) ||
    reason.some((s) => typeof s === "string" && /\b(private|login|restricted|live|drm|paywall|members.only|sign.in)\b/i.test(s.replaceAll("_", " ")));
}

function normalizeSource(fields: Fields) {
  const url = fields.url ?? fields.link ?? fields.downloadUrl ?? fields.download_url ??
    fields.mediaUrl ?? fields.video_url ?? fields.hdplay ?? fields.play ??
    (typeof fields.video === "string" ? fields.video : undefined) ??
    (typeof fields.media === "string" ? fields.media : undefined);
  if (typeof url !== "string" || restricted(fields)) return;
  const kind = String(fields.type ?? "");
  const format = String(fields.mimeType ?? fields.mime_type ?? fields.extension ?? fields.ext ?? fields.format ?? "");
  if (/audio|image|photo|thumbnail|playlist|m3u8/i.test(kind + format) || /\.(?:m3u8|mpd|mp3|m4a|jpe?g|webp|png)(?:$|[?#])/i.test(url)) return;
  try {
    assertAllowedMediaCdnUrl(url);
  } catch {
    return;
  }
  const quality = String(fields.quality ?? fields.label ?? fields.resolution ?? "");
  const height = number(fields.height) ?? Number(quality.match(/(\d{3,4})p?\b/i)?.[1] ?? 0);
  const size = number(fields.size ?? fields.contentLength ?? fields.filesize ?? fields.fileSize);
  const hasAudio = fields.audioAvailable !== false && fields.hasAudio !== false &&
    fields.acodec !== "none" && !/mute|no.?audio|video.?only/i.test(quality + " " + kind);
  const mimeType = /webm/i.test(format + url.split("?")[0]) ? "video/webm" : "video/mp4";
  // Prioridade lexicográfica: áudio integrado, 480–720p, MP4, distância de 720p.
  const score = (hasAudio ? 100 : 0) + (height >= 480 && height <= 720 ? 20 : 0) +
    (mimeType === "video/mp4" ? 10 : 0) - Math.min(9, Math.abs(720 - height) / 200);
  return { url, mimeType, size, score };
}

export function normalizeRapidResponse(payload: unknown, platform: SocialPlatform): RawExtractedVideo {
  if (!object(payload)) throw new ApiError("UPSTREAM_UNAVAILABLE", 503);
  const data = object(payload.data) ? payload.data : object(payload.result) ? payload.result : payload;
  if (restricted(payload) || restricted(data)) throw new ApiError("PRIVATE_OR_RESTRICTED_MEDIA", 403);

  const formats: Fields[] = [data.medias, data.formats, data.videos, data.links, data.media, data.video, payload.data]
    .filter(Array.isArray).flat()
    .flatMap((item) => typeof item === "string" ? [{ url: item }] : object(item) ? [item] : []);
  if (!formats.length) formats.push(data);
  const choices = formats.map(normalizeSource).filter((choice) => choice !== undefined);
  const selected = choices
    .filter((choice) => choice.size === undefined || choice.size <= MAX_STREAM_VIDEO_BYTES)
    .sort((a, b) => b.score - a.score)[0];
  if (!selected) {
    if (choices.length) throw new ApiError("VIDEO_TOO_LARGE", 413);
    if (formats.some(restricted)) throw new ApiError("PRIVATE_OR_RESTRICTED_MEDIA", 403);
    throw new ApiError("UPSTREAM_UNAVAILABLE", 503);
  }
  const title = data.title ?? payload.title;
  return {
    platform,
    mediaUrl: selected.url,
    mimeType: selected.mimeType,
    contentLengthBytes: selected.size,
    durationSec: number(data.duration ?? data.durationSec),
    title: typeof title === "string"
      ? title.slice(0, 512).replace(/<[^>]*>|[<>\x00-\x1f\x7f]/g, "").trim().slice(0, 120) || undefined
      : undefined,
  };
}

export class QuotaExceeded extends ApiError {
  constructor(readonly retrySeconds: number) {
    super("QUOTA_CIRCUIT_OPEN", 503);
  }
}

function readQuota(headers: Headers) {
  const counters = [
    "x-ratelimit-requests", "x-rate-limit-rapid-free-plans-hard-limit", "x-ratelimit",
  ].map((prefix) => ({
    remaining: number(headers.get(prefix + "-remaining")),
    reset: number(headers.get(prefix + "-reset")),
  })).filter((counter) => counter.remaining !== undefined);
  return counters.sort((a, b) => Number(a.remaining) - Number(b.remaining))[0];
}

function credentials() {
  const host = process.env.RAPIDAPI_HOST?.trim().toLowerCase();
  const key = process.env.RAPIDAPI_KEY?.trim();
  if (!host || !key || !/^[a-z0-9-]+\.p\.rapidapi\.com$/.test(host)) return;
  try {
    const endpoint = new URL(process.env.RAPIDAPI_ENDPOINT_URL ?? "");
    if (endpoint.protocol === "https:" && endpoint.host === host && !endpoint.username && !endpoint.password) {
      return { host, key, endpoint };
    }
  } catch {
    return;
  }
}

export class RapidApiSocialAdapter implements SocialExtractorProvider {
  readonly name = "rapidapi";

  static configured() {
    return Boolean(credentials());
  }

  async extract(cleanUrl: string, platform: SocialPlatform, signal: AbortSignal): Promise<RawExtractedVideo> {
    const config = credentials();
    if (!config) throw new ApiError("QUOTA_CIRCUIT_OPEN", 503);
    const mode = process.env.RAPIDAPI_BODY_FORMAT?.trim().toLowerCase();
    const callRapid = (asQuery: boolean) => {
      if (asQuery) {
        const target = new URL(config.endpoint);
        target.searchParams.set("url", cleanUrl);
        return fetch(target, {
          method: "GET",
          cache: "no-store",
          redirect: "error",
          signal,
          headers: {
            "x-rapidapi-key": config.key,
            "x-rapidapi-host": config.host,
          },
        });
      }
      const form = mode === "form";
      const body = { url: cleanUrl };
      return fetch(config.endpoint, {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal,
        headers: {
          "x-rapidapi-key": config.key,
          "x-rapidapi-host": config.host,
          "content-type": form ? "application/x-www-form-urlencoded" : "application/json",
        },
        body: form ? new URLSearchParams(body) : JSON.stringify(body),
      });
    };
    let response = await callRapid(mode === "query" || mode === "get");
    if (response.status === 405 && mode !== "query" && mode !== "get") {
      await response.body?.cancel().catch(() => undefined);
      response = await callRapid(true);
    }
    const quota = readQuota(response.headers);
    const floor = number(process.env.QUOTA_RESERVE_FLOOR) ?? 2;
    if ([402, 403, 429].includes(response.status) || (quota?.remaining !== undefined && quota.remaining <= floor)) {
      await response.body?.cancel().catch(() => undefined);
      throw new QuotaExceeded(quota?.reset || number(response.headers.get("retry-after")) || 86_400);
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 404) throw new ApiError("PRIVATE_OR_RESTRICTED_MEDIA", 403);
      throw new ApiError("UPSTREAM_UNAVAILABLE", 503);
    }
    const media = normalizeRapidResponse(await readJson(response, 1_048_576), platform);
    return { ...media, quotaRemaining: quota?.remaining };
  }
}
