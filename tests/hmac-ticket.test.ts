import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signStreamTicket, verifyStreamTicket } from "@/lib/security/hmac-ticket";

const url = "https://video.twimg.com/ação.mp4?sig=abc%3D";

describe("Ticket HMAC-SHA256 do proxy", () => {
  beforeEach(() => {
    vi.stubEnv("STREAM_SIGNING_SECRET", "a".repeat(64));
    vi.setSystemTime(1_800_000_000_000);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("preserva a URL exata e expira em cinco minutos, inclusive no limite", async () => {
    const ticket = await signStreamTicket(url, "x");
    const exp = Date.now() + 300_000;
    expect(ticket).toMatch(/^[\w-]+\.[\w-]{43}$/);
    expect(await verifyStreamTicket(ticket)).toEqual({ u: url, p: "x", exp });
    vi.setSystemTime(exp - 1);
    expect(await verifyStreamTicket(ticket)).not.toBeNull();
    vi.setSystemTime(exp);
    expect(await verifyStreamTicket(ticket)).toBeNull();
    vi.setSystemTime(exp + 1);
    expect(await verifyStreamTicket(ticket)).toBeNull();
  });

  it("rejeita adulteração do payload, da assinatura e formas não canônicas", async () => {
    const token = await signStreamTicket(url, "x");
    const [payload, mac] = token.split(".") as [string, string];
    const altered = Buffer.from(Buffer.from(payload, "base64url").toString().replace("ação", "ações")).toString("base64url");
    const alternate = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const last = alternate.indexOf(mac.slice(-1));
    for (const invalid of [
      altered + "." + mac, payload + "." + (mac[0] === "a" ? "b" : "a") + mac.slice(1),
      token.slice(0, -1) + alternate[last + 1], token + "=", token + ".x", "invalido", "",
    ]) expect(await verifyStreamTicket(invalid)).toBeNull();
  });

  it("recusa chaves ausentes, fracas ou trocadas", async () => {
    const token = await signStreamTicket(url, "x");
    vi.stubEnv("STREAM_SIGNING_SECRET", "b".repeat(64));
    expect(await verifyStreamTicket(token)).toBeNull();
    for (const secret of [undefined, "curta"]) {
      vi.stubEnv("STREAM_SIGNING_SECRET", secret);
      await expect(signStreamTicket(url, "x")).rejects.toThrow();
      expect(await verifyStreamTicket(token)).toBeNull();
    }
  });

  it("bloqueia a emissão para destinos não confiáveis", async () => {
    await expect(signStreamTicket("https://127.0.0.1/a", "x")).rejects.toThrow();
  });
});
