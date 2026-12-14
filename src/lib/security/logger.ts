import type { SafeOperationalLog } from "@/types/contracts";

function label(value: unknown, pattern: RegExp) {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/[\x00-\x1f\x7f]/g, " ").slice(0, 120);
  return pattern.test(clean) ? clean : undefined;
}

function count(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value) : undefined;
}

export function logEvent(log: Omit<SafeOperationalLog, "ts">): void {
  // Reconstrói o registro sem copiar campos extras de um objeto recebido em runtime.
  console.log(JSON.stringify({
    ts: new Date().toISOString(),
    level: label(log.level, /^(info|warn|error)$/) ?? "error",
    event: label(log.event, /^(extract_ok|extract_blocked|turnstile_reject|quota_low|circuit_opened|stream_aborted_size|upstream_error)$/) ?? "upstream_error",
    platform: label(log.platform, /^(tiktok|x|youtube|instagram|kwai|reddit|unknown)$/),
    statusCode: count(log.statusCode),
    latencyMs: count(log.latencyMs),
    quotaRemaining: count(log.quotaRemaining),
    errorCode: label(log.errorCode, /^[A-Z][A-Z_]{1,50}$/),
  }));
}
