import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/media/stream/route";
import { signStreamTicket } from "@/lib/security/hmac-ticket";
import { MAX_STREAM_VIDEO_BYTES } from "@/lib/validation/schemas";

const endpoint = "https://studio.example/api/media/stream?token=";
const MiB = 1024 * 1024;
const mime = { "content-type": "video/mp4" };

async function request() {
  return new Request(endpoint + await signStreamTicket("https://video.twimg.com/movie.mp4", "x"));
}

describe("Streaming limitado no Edge", () => {
  beforeEach(() => {
    vi.stubEnv("STREAM_SIGNING_SECRET", "a".repeat(64));
    vi.stubEnv("MAX_STREAM_VIDEO_BYTES", undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejeita proxy aberto antes de qualquer fetch", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await GET(new Request(endpoint + "invalido&url=https://video.twimg.com/"));
    expect(result.status).toBe(401);
    expect(await result.json()).toMatchObject({ ok: false, code: "STREAM_TICKET_INVALID" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("recusa 45 MB declarados sem ler o corpo", async () => {
    vi.stubEnv("MAX_STREAM_VIDEO_BYTES", String(1024 * MiB));
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, {
      headers: { ...mime, "content-length": String(45 * MiB) },
    })));
    const result = await GET(await request());
    expect(result.status).toBe(413);
    expect(await result.json()).toMatchObject({ code: "VIDEO_TOO_LARGE", suggestLocalFallback: true });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("aceita um limite operacional menor que o teto absoluto", async () => {
    vi.stubEnv("MAX_STREAM_VIDEO_BYTES", "2");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array(3), { headers: mime })));
    const result = await GET(await request());
    await expect(result.arrayBuffer()).rejects.toThrow("VIDEO_TOO_LARGE");
  });

  it.each([null, "4"])("interrompe stream infinito mesmo com Content-Length %s", async length => {
    const cancel = vi.fn();
    const packet = new Uint8Array(MiB);
    const body = new ReadableStream({ pull(ctrl) { ctrl.enqueue(packet); }, cancel });
    const headers = new Headers(mime);
    if (length) headers.set("content-length", length);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { headers })));
    const result = await GET(await request());
    const reader = result.body!.getReader();
    expect(MAX_STREAM_VIDEO_BYTES).toBe(35 * MiB);
    for (let i = 0; i < 35; i++) {
      const { value } = await reader.read();
      expect(value?.byteLength).toBe(MiB);
    }
    await expect(reader.read()).rejects.toThrow("VIDEO_TOO_LARGE");
    await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce(), { interval: 1 });
  });

  it("retorna o vídeo sem cache, tamanho remoto não confiável, CORS aberto ou cookies", async () => {
    const payload = new Uint8Array([1, 2, 3]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(payload, {
      headers: { ...mime, "content-length": "1", "set-cookie": "x=y", "access-control-allow-origin": "*" },
    })));
    const result = await GET(await request());
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(result.headers.get("content-type")).toBe("video/mp4");
    for (const name of ["set-cookie", "access-control-allow-origin", "content-length"]) {
      expect(result.headers.has(name)).toBe(false);
    }
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(payload);
  });

  it("cancela a origem quando o consumidor encerra a transferência", async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { headers: mime })));
    const result = await GET(await request());
    await result.body?.cancel();
    await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce(), { interval: 1 });
  });

  it("descarta HTML e erros da origem sem expor detalhes", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("<body>privado", { headers: { "content-type": "text/html" } }))
      .mockRejectedValueOnce(new Error("privado")));
    for (let i = 0; i < 2; i++) {
      const result = await GET(await request());
      expect(result.status).toBe(502);
      expect(await result.text()).not.toContain("privado");
    }
  });
});
