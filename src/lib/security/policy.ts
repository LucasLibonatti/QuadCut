// Next injeta seu bootstrap inline com o nonce exclusivo da resposta HTML.
export function contentSecurityPolicy(nonce?: string) {
  const development = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com" +
      (nonce ? " 'nonce-" + nonce + "'" : "") + (development ? " 'unsafe-eval'" : ""),
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: https:",
    "connect-src 'self' blob: https://challenges.cloudflare.com https:" + (development ? " ws://localhost:*" : ""),
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(!development ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
