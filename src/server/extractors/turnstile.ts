import "server-only";
import { readJson } from "./read-json";

export function turnstileConfigured() {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  // As chaves de teste públicas jamais devem liberar acesso à cota real.
  const testing = /^[123]x0{15,}/;
  return Boolean(secret && siteKey && !testing.test(secret) && !testing.test(siteKey));
}

export async function verifyTurnstile(token: string, signal: AbortSignal): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !turnstileConfigured() || token.length > 4096 || token === "mock-local-only") return false;

  try {
    const hostname = new URL(process.env.APP_ORIGIN ?? "").hostname;
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return false;
    }
    const body = await readJson(response, 16_384);
    const localAlias = process.env.NODE_ENV !== "production" && hostname === "localhost" &&
      typeof body === "object" && body !== null && "hostname" in body && body.hostname === "127.0.0.1";
    return typeof body === "object" && body !== null &&
      "success" in body && body.success === true &&
      ("hostname" in body && (body.hostname === hostname || localAlias));
  } catch {
    return false;
  }
}
