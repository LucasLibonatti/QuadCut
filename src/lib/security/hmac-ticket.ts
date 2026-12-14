import "server-only";
import { platforms, type SignedStreamTicketPayload, type SocialPlatform } from "@/types/contracts";
import { assertAllowedMediaCdnUrl, MAX_CDN_URL_LENGTH } from "./ssrf-guard";

const TTL_MS = 5 * 60 * 1000;
const encoder = new TextEncoder();
const MAX_TOKEN_LENGTH = MAX_CDN_URL_LENGTH * 2;

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(part: string) {
  const bytes = Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  // Rejeita formas alternativas com bits de preenchimento adulterados.
  if (base64Url(bytes) !== part) throw new Error("Base64URL inválido");
  return bytes;
}

async function mac(payload: string) {
  const secret = encoder.encode(process.env.STREAM_SIGNING_SECRET ?? "");
  if (secret.byteLength < 32) throw new Error("Assinatura indisponível");
  const key = await crypto.subtle.importKey(
    "raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function signStreamTicket(url: string, platform: SocialPlatform): Promise<string> {
  assertAllowedMediaCdnUrl(url);
  if (!platforms.includes(platform)) throw new Error("Plataforma inválida");
  const data: SignedStreamTicketPayload = { u: url, p: platform, exp: Date.now() + TTL_MS };
  const payload = base64Url(encoder.encode(JSON.stringify(data)));
  const token = payload + "." + base64Url(await mac(payload));
  if (token.length > MAX_TOKEN_LENGTH) throw new Error("Ticket muito longo");
  return token;
}

export async function verifyStreamTicket(token: string): Promise<SignedStreamTicketPayload | null> {
  try {
    if (token.length > MAX_TOKEN_LENGTH || !/^[\w-]+\.[\w-]{43}$/.test(token)) return null;
    const [payload, signature] = token.split(".");
    if (!payload || !signature) return null;
    const supplied = decode(signature);
    const expected = await mac(payload);
    if (expected.byteLength !== supplied.byteLength) return null;
    let diff = 0;
    for (let i = 0; i < expected.byteLength; i++) diff |= expected[i]! ^ supplied[i]!;
    if (diff !== 0) return null;

    const ticket: SignedStreamTicketPayload = JSON.parse(new TextDecoder().decode(decode(payload)));
    const now = Date.now();
    if (
      !platforms.includes(ticket.p) || !Number.isSafeInteger(ticket.exp) ||
      ticket.exp <= now || ticket.exp > now + TTL_MS
    ) return null;
    assertAllowedMediaCdnUrl(ticket.u);
    return ticket;
  } catch {
    return null;
  }
}
