const ALLOWED_MEDIA_CDN_SUFFIXES = [
  "tiktokcdn.com", "tiktokcdn-us.com", "tiktokv.com", "byteoversea.com",
  "ibytedtos.com", "muscdn.com", "twimg.com", "googlevideo.com",
  "cdninstagram.com", "fbcdn.net", "kwai.net", "yximgs.com", "kwaicdn.com",
  "redd.it", "redditmedia.com",
] as const;

export const MAX_CDN_URL_LENGTH = 8192;
const MAX_REDIRECTS = 3;

export function assertAllowedMediaCdnUrl(raw: string): void {
  // Restringe a autoridade antes que URL normalize IPs numéricos, escapes e barras.
  if (
    typeof raw !== "string" || raw.length > MAX_CDN_URL_LENGTH ||
    /[\s\\\x00-\x1f\x7f]|%(?:25)*(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(raw) ||
    !/^https:\/\/[a-z0-9.-]+(?::443)?(?:[/?#]|$)/i.test(raw)
  ) throw new Error("URL de mídia inválida");

  const url = new URL(raw);
  const host = url.hostname;
  if (
    url.protocol !== "https:" || url.port || url.username || url.password ||
    host.length > 253 || /^\d+(\.\d+){3}$/.test(host) ||
    host.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    !ALLOWED_MEDIA_CDN_SUFFIXES.some(suffix => host === suffix || host.endsWith("." + suffix))
  ) throw new Error("CDN não permitida");
}

export async function fetchSafeMediaStream(raw: string, signal: AbortSignal): Promise<Response> {
  let current = raw;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertAllowedMediaCdnUrl(current);
    const res = await fetch(current, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; QuadCutMediaRouter/1.0)" },
      signal,
    });
    if (res.status < 300 || res.status >= 400) return res;

    void res.body?.cancel().catch(() => undefined);
    const location = res.headers.get("location");
    if (!location || hop === MAX_REDIRECTS) break;
    current = new URL(location, current).href;
  }
  throw new Error("Redirecionamento inválido");
}
