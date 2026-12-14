export const platforms = ["tiktok", "x", "youtube", "instagram", "kwai", "reddit"] as const;
export type SocialPlatform = (typeof platforms)[number];
export type MediaSourceKind = "remote_link" | "local_file";
export type SizeBudgetProfile = "standard_800kb" | "strict_480kb";
export type StudioState = "IDLE" | "EXTRACTING" | "LOADING_MEDIA" | "DEGRADED_LOCAL_ONLY"
  | "EDITING" | "TRANSCODING" | "READY" | "ERROR";

export interface ExtractRequestDTO {
  url: string;
  turnstileToken: string;
}

export interface NormalizedMediaDTO {
  platform: SocialPlatform;
  title?: string;
  durationHintSec?: number;
  contentLengthHint?: number;
  directMediaUrl: string;
  signedStreamUrl: string;
  mimeType: string;
}

export interface ExtractSuccessDTO {
  ok: true;
  media: NormalizedMediaDTO;
  meta: { lowQuotaNotice: boolean };
}

export interface SignedStreamTicketPayload {
  u: string;
  p: SocialPlatform;
  exp: number;
}

export type ApiErrorCode =
  | "INVALID_INPUT" | "UNSUPPORTED_PLATFORM" | "PRIVATE_OR_RESTRICTED_MEDIA"
  | "TURNSTILE_FAILED" | "CSRF_REJECTED" | "VIDEO_TOO_LARGE"
  | "QUOTA_CIRCUIT_OPEN" | "UPSTREAM_UNAVAILABLE" | "STREAM_TICKET_INVALID";

export interface ApiErrorEnvelope {
  ok: false;
  code: ApiErrorCode;
  message: string;
  suggestLocalFallback: boolean;
}

export interface PixelCropRect {
  w: number;
  h: number;
  x: number;
  y: number;
}

export interface LocalUserPrefsV1 {
  termsAcceptedVersion: number;
  botCommand: string;
  budgetProfile: SizeBudgetProfile;
}

export interface SafeOperationalLog {
  ts: string;
  level: "info" | "warn" | "error";
  event: "extract_ok" | "extract_blocked" | "turnstile_reject" | "quota_low"
    | "circuit_opened" | "stream_aborted_size" | "upstream_error";
  platform?: SocialPlatform | "unknown";
  statusCode: number;
  latencyMs?: number;
  quotaRemaining?: number;
  errorCode?: ApiErrorCode;
}
