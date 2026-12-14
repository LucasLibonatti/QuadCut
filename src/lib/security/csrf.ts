import "server-only";

/** Valida a origem configurada sem confiar em Host ou X-Forwarded-Host. */
export function validateCsrf(req: Request): boolean {
  const contentType = req.headers.get("content-type")?.split(";", 1)[0]?.trim();
  if (contentType?.toLowerCase() !== "application/json") return false;

  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;

  try {
    const prod = process.env.NODE_ENV === "production";
    const expected = new URL(process.env.APP_ORIGIN || (prod ? "" : "http://localhost:3000"));
    if (expected.protocol !== "https:" && (prod || expected.protocol !== "http:")) return false;
    if (expected.username || expected.password || expected.href !== expected.origin + "/") return false;

    const origin = req.headers.get("origin");
    const referer = req.headers.get("referer");
    if (origin !== null && origin !== expected.origin) return false;
    if (referer !== null) {
      const source = new URL(referer);
      if (source.username || source.password || source.origin !== expected.origin) return false;
    }
    return origin !== null || referer !== null;
  } catch {
    return false;
  }
}
