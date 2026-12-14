import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT, POST } from "@/app/api/extract/route";
import { GET as healthStatus } from "@/app/api/health/route";
import { verifyStreamTicket } from "@/lib/security/hmac-ticket";
import { normalizeRapidResponse } from "@/server/extractors/rapidapi-adapter";

const origin = "https://studio.example.com";
const mediaUrl = "https://video.twimg.com/example.mp4";
const source = "https://x.com/user/status/101?s=46&t=abc";
const clientToken = "token-from-client";
const valid = { url: source, turnstileToken: clientToken };
const rapidHost = "example.p.rapidapi.com";
const siteverify = { success: true, hostname: "studio.example.com" };
const fetchStub = vi.fn<typeof fetch>();

function request(data: unknown, from = origin) {
  return new Request(origin + "/api/extract", {
    method: "POST",
    headers: { "content-type": "application/json", origin: from, "sec-fetch-site": "same-origin" },
    body: typeof data === "string" ? data : JSON.stringify(data),
  });
}

function post(data: unknown = valid, from = origin) {
  return POST(request(data, from));
}

function health() {
  return healthStatus().json();
}

// Isola o circuito entre casos sem expor um reset administrativo no servidor.
let clock = Date.UTC(2026, 0, 1);
beforeEach(() => {
  clock += 32 * 86_400_000;
  vi.useFakeTimers({ toFake: ["Date"], now: clock });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("fetch", fetchStub.mockReset());
  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("EXTRACTOR_PROVIDER", "rapidapi");
  vi.stubEnv("EXTRACTOR_CIRCUIT_FORCE_OPEN", "false");
  vi.stubEnv("QUOTA_RESERVE_FLOOR", "2");
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "test-public");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "test-siteverify");
  vi.stubEnv("RAPIDAPI_KEY", "test-rapid");
  vi.stubEnv("RAPIDAPI_HOST", rapidHost);
  vi.stubEnv("RAPIDAPI_ENDPOINT_URL", "https://" + rapidHost + "/extract");
  vi.stubEnv("RAPIDAPI_BODY_FORMAT", "json");
  vi.stubEnv("STREAM_SIGNING_SECRET", "a".repeat(64));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Adaptador multi-rede", () => {
  it("prioriza MP4 muxado de 480–720p, recusa host inválido e remove HTML", () => {
    const media = normalizeRapidResponse({ data: {
      title: "<img src=x onerror=alert(1)>Título",
      duration: "4.5",
      medias: [
        { url: "https://bad.example/video", height: 720 },
        { url: mediaUrl + "?hd", quality: "1080p" },
        { url: mediaUrl + "?silent", quality: "720p", audioAvailable: false },
        { url: mediaUrl + "?large", height: 720, size: 45 * 1024 * 1024 },
        { url: mediaUrl + "?audio", type: "audio", quality: "720p" },
        { url: mediaUrl, height: 480, size: "12800", extension: "mp4" },
      ],
    } }, "x");
    expect(media).toMatchObject({
      mediaUrl, title: "Título", durationSec: 4.5, contentLengthBytes: 12800, mimeType: "video/mp4",
    });
  });

  it("preserva um vídeo mudo se for a única opção", () => {
    expect(normalizeRapidResponse({ formats: [{ url: mediaUrl, hasAudio: false }] }, "x").mediaUrl).toBe(mediaUrl);
  });

  it("aceita URL direta em campo media string ou array de strings", () => {
    const igUrl = "https://scontent.cdninstagram.com/v/reel.mp4";
    expect(normalizeRapidResponse({ media: igUrl }, "instagram").mediaUrl).toBe(igUrl);
    expect(normalizeRapidResponse({ media: [igUrl] }, "instagram").mediaUrl).toBe(igUrl);
  });

  it.each([
    { isPrivate: true }, { login_required: true }, { isLive: true },
    { status: "age_restricted" }, { drm: true }, { message: "Please sign in" },
  ])("rejeita mídia privada ou restrita %#", (fields) => {
    expect(() => normalizeRapidResponse({ ...fields, url: mediaUrl }, "x")).toThrow(
      expect.objectContaining({ code: "PRIVATE_OR_RESTRICTED_MEDIA" }),
    );
  });

  it("distingue tamanho excessivo de uma URL bloqueada", () => {
    expect(() => normalizeRapidResponse({ mediaUrl, size: 36_700_161 }, "x")).toThrow(
      expect.objectContaining({ code: "VIDEO_TOO_LARGE" }),
    );
    expect(() => normalizeRapidResponse({ mediaUrl: "https://localhost/video" }, "x")).toThrow();
  });
});

describe("Extração e FinOps", () => {
  it("limita o método HTTP", async () => {
    for (const handler of [GET, PUT]) expect(handler().status).toBe(405);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("bloqueia CSRF, JSON grande, tokens curtos e injeção antes de chamar qualquer serviço", async () => {
    expect((await post(valid, "https://attacker.example")).status).toBe(403);
    expect((await post({ filler: "a".repeat(100 * 1024) })).status).toBe(413);
    expect((await post("not json")).status).toBe(400);
    expect((await post({ ...valid, turnstileToken: "fake" })).status).toBe(403);
    expect((await post({ ...valid, url: "https://x.com/%0d%0afoo" })).status).toBe(400);
    expect(fetchStub).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.log).mock.calls)).not.toMatch(/attacker|x\.com|%0d/i);
  });

  it.each([{ success: false }, { success: true, hostname: "wrong.example" }, { success: "true" }])(
    "nega falha no Turnstile ou hostname incorreto %#", async (result) => {
      fetchStub.mockResolvedValueOnce(Response.json(result));
      const response = await post();
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: "TURNSTILE_FAILED" });
      expect(fetchStub).toHaveBeenCalledTimes(1);
    },
  );

  it("valida Turnstile antes do provedor, limpa a URL e emite ticket assinado", async () => {
    fetchStub.mockResolvedValueOnce(Response.json(siteverify))
      .mockResolvedValueOnce(Response.json({ mediaUrl }, { headers: { "x-ratelimit-requests-remaining": "8" } }));
    const response = await post();
    expect(fetchStub).toHaveBeenCalledTimes(2);
    const [[verification, form] = [], [endpoint, adapter] = []] = fetchStub.mock.calls;
    expect(verification).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(Object.fromEntries(form?.body as URLSearchParams)).toEqual({ secret: "test-siteverify", response: clientToken });
    expect(String(endpoint)).toBe("https://" + rapidHost + "/extract");
    expect(adapter).toMatchObject({
      body: JSON.stringify({ url: "https://x.com/user/status/101" }), redirect: "error", cache: "no-store",
    });
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, media: { directMediaUrl: mediaUrl }, meta: { lowQuotaNotice: true } });
    const url = new URL(body.media.signedStreamUrl, origin);
    expect(url.pathname).toBe("/api/media/stream");
    expect(await verifyStreamTicket(url.searchParams.get("token")!)).toMatchObject({ p: "x", u: mediaUrl });
    expect(JSON.stringify(body)).not.toMatch(/test-rapid|test-siteverify|quotaRemaining/);
  });

  it("suporta provedores RapidAPI que exigem GET com query param url", async () => {
    vi.stubEnv("RAPIDAPI_BODY_FORMAT", "query");
    fetchStub.mockResolvedValueOnce(Response.json(siteverify))
      .mockResolvedValueOnce(Response.json({ media: mediaUrl }, { headers: { "x-ratelimit-requests-remaining": "20" } }));
    const response = await post();
    expect(response.status).toBe(200);
    const [, [endpoint, adapter] = []] = fetchStub.mock.calls;
    expect(String(endpoint)).toBe("https://" + rapidHost + "/extract?url=" + encodeURIComponent("https://x.com/user/status/101"));
    expect(adapter).toMatchObject({ method: "GET", redirect: "error", cache: "no-store" });
  });

  it.each([
    ["EXTRACTOR_CIRCUIT_FORCE_OPEN", "true"], ["RAPIDAPI_KEY", ""],
    ["RAPIDAPI_ENDPOINT_URL", "https://untrusted.example/"],
    ["NEXT_PUBLIC_TURNSTILE_SITE_KEY", "1x00000000000000000000AA"],
  ])("falha fechada quando %s impede o uso real", async (key, value) => {
    vi.stubEnv(key, value);
    expect((await post()).status).toBe(503);
    expect(await health()).toMatchObject({ circuitOpen: true, status: "DEGRADED_LOCAL_ONLY" });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it.each([402, 403, 429, 200])("abre circuito por reserva ou HTTP %s, depois respeita reset", async status => {
    const headers = { "x-ratelimit-requests-remaining": status === 200 ? "2" : "100", "x-ratelimit-requests-reset": "120" };
    fetchStub.mockResolvedValueOnce(Response.json(siteverify)).mockResolvedValueOnce(Response.json({ mediaUrl }, { status, headers }));
    const response = await post();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "QUOTA_CIRCUIT_OPEN", suggestLocalFallback: true });
    expect((await post()).status).toBe(503);
    expect(fetchStub).toHaveBeenCalledTimes(2);
    expect(await health()).toMatchObject({ circuitOpen: true });
    vi.setSystemTime(Date.now() + 121_000);
    expect(await health()).toMatchObject({ circuitOpen: false });
  });

  it("oculta detalhes de falha externa e mantém a galeria disponível", async () => {
    fetchStub.mockResolvedValueOnce(Response.json(siteverify)).mockRejectedValueOnce(new Error("never expose this"));
    const response = await post();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({ code: "UPSTREAM_UNAVAILABLE", suggestLocalFallback: true });
    expect(JSON.stringify(body)).not.toContain("never expose");
    expect(await health()).toMatchObject({ status: "DEGRADED_LOCAL_ONLY" });
  });

  it("isola o mock offline do modo de produção", async () => {
    vi.stubEnv("EXTRACTOR_PROVIDER", "mock");
    const dto = { url: source, turnstileToken: "mock-local-only" };
    expect(await (await post(dto)).json()).toMatchObject({ media: { directMediaUrl: "/api/mock-video" } });
    expect((await post(valid)).status).toBe(403);
    for (const [path, code] of [["quota", 503], ["private", 403], ["oversize", 413], ["offline", 503]]) {
      expect((await post({ ...dto, url: "https://x.com/" + path })).status).toBe(code);
    }
    vi.stubEnv("NODE_ENV", "production");
    expect((await post(dto)).status).toBe(503);
    expect(fetchStub).not.toHaveBeenCalled();
  });
});
