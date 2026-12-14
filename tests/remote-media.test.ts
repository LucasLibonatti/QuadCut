import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_STREAM_VIDEO_BYTES } from "@/lib/validation/schemas";
import { fetchRemoteMedia } from "@/lib/video/remote-media";
import type { NormalizedMediaDTO } from "@/types/contracts";

const media: NormalizedMediaDTO = {
  platform: "x",
  directMediaUrl: "https://video.twimg.com/example.mp4",
  signedStreamUrl: "/api/media/stream?token=header.signature",
  mimeType: "video/mp4",
};
const video = () => new Response(new Uint8Array([1, 2, 3]), {
  headers: { "Content-Type": "video/mp4; charset=binary" },
});
const read = (overrides?: Partial<NormalizedMediaDTO>) =>
  fetchRemoteMedia({ ...media, ...overrides }, new AbortController().signal);

afterEach(() => vi.unstubAllGlobals());

describe("Carregamento do vídeo remoto", () => {
  it("prioriza a CDN sem cookies, referenciador ou redirects", async () => {
    const fetcher = vi.fn().mockResolvedValue(video());
    vi.stubGlobal("fetch", fetcher);
    const blob = await read();
    expect(blob.type).toBe("video/mp4");
    expect(blob.size).toBe(3);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(media.directMediaUrl, expect.objectContaining({
      mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", redirect: "error",
    }));
  });

  it("recupera um erro CORS exclusivamente pelo ticket local", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(video());
    vi.stubGlobal("fetch", fetcher);
    expect((await read()).size).toBe(3);
    expect(fetcher).toHaveBeenNthCalledWith(2, media.signedStreamUrl, expect.objectContaining({
      mode: "same-origin", redirect: "error",
    }));
  });

  it("não aceita uma origem alheia nem como CDN nem como proxy", async () => {
    const fetcher = vi.fn().mockRejectedValue(new TypeError());
    vi.stubGlobal("fetch", fetcher);
    const unsafe = "https://example.net/file";
    await expect(read({ directMediaUrl: unsafe })).rejects.toThrow(/galeria/);
    expect(fetcher).not.toHaveBeenCalled();
    await expect(read({ signedStreamUrl: unsafe })).rejects.toThrow(/galeria/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("interrompe antes de transferir quando a dica ou Content-Length excede o limite", async () => {
    const tooBig = MAX_STREAM_VIDEO_BYTES + 1;
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { headers: { "content-length": String(tooBig) } }));
    vi.stubGlobal("fetch", fetcher);
    await expect(read({ contentLengthHint: tooBig })).rejects.toThrow(/35 MB/);
    expect(fetcher).not.toHaveBeenCalled();
    await expect(read()).rejects.toThrow(/35 MB/);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each(["direto", "proxy"])("aborta um stream infinito no caminho %s", async path => {
    const cancel = vi.fn();
    const chunk = new Uint8Array(1024 * 1024);
    const stream = new ReadableStream({ pull(c) { c.enqueue(chunk); }, cancel });
    const fetcher = vi.fn();
    if (path === "proxy") fetcher.mockRejectedValueOnce(new TypeError());
    fetcher.mockResolvedValueOnce(new Response(stream, { headers: { "content-length": "1" } }));
    vi.stubGlobal("fetch", fetcher);
    await expect(read()).rejects.toThrow(/35 MB/);
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledTimes(path === "proxy" ? 2 : 1);
  });

  it("não tenta o proxy quando o usuário cancela o download", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn(() => {
      controller.abort();
      return video();
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(fetchRemoteMedia(media, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([[413, "35 MB"], [401, "expirado"], [502, "galeria"]] as const)(
    "explica em português a falha de proxy HTTP %i", async (status, reason) => {
      const fetcher = vi.fn().mockRejectedValueOnce(new TypeError()).mockResolvedValueOnce(new Response(null, { status }));
      vi.stubGlobal("fetch", fetcher);
      await expect(read()).rejects.toThrow(reason);
    },
  );
});
