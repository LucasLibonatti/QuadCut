import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAllowedMediaCdnUrl, fetchSafeMediaStream } from "@/lib/security/ssrf-guard";

afterEach(() => vi.unstubAllGlobals());

describe("Allowlist exclusiva de CDNs HTTPS", () => {
  it.each([
    "127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254",
    "[::1]", "[fc00::1]", "[fe80::1]", "[::ffff:127.0.0.1]", "localhost", "app.local",
    "app.internal", "127.1", "2130706433", "0x7f000001", "0177.0.0.1",
    "evil-tiktokcdn.com", "tiktokcdn.com.evil.org", "tiktok.com", "video.twimg.com.",
    "video.twimg.com:8080", "user:pass@video.twimg.com", "video.twimg.com@localhost",
    "@video.twimg.com", "%76ideo.twimg.com", "a..twimg.com", "-x.twimg.com",
  ])("bloqueia %s", host => {
    expect(() => assertAllowedMediaCdnUrl("https://" + host + "/a.mp4")).toThrow();
  });

  it.each([
    "http://video.twimg.com/a", "file:///etc/passwd", "data:video/mp4;base64,AAAA",
    "https://video.twimg.com/%0d%0a", "https://video.twimg.com/\n", "https://video.twimg.com\\@host",
  ])("rejeita protocolo, controles ou sintaxe ambígua em %s", raw => {
    expect(() => assertAllowedMediaCdnUrl(raw)).toThrow();
  });

  it.each([
    "v16m.tiktokcdn.com", "video.twimg.com", "rr2---sn-abc.googlevideo.com",
    "v.redd.it", "scontent.cdninstagram.com", "img.kwai.net", "cdn.fbcdn.net:443",
  ])("aceita %s", host => {
    expect(() => assertAllowedMediaCdnUrl("https://" + host + "/v?sig=abc%2B123")).not.toThrow();
  });
});

describe("Redirecionamentos manuais", () => {
  const initial = "https://video.twimg.com/video";
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  it("recusa destino interno antes de iniciar o próximo salto", async () => {
    const network = vi.fn().mockResolvedValue(redirect("https://169.254.169.254/latest/meta-data/"));
    vi.stubGlobal("fetch", network);
    await expect(fetchSafeMediaStream(initial, new AbortController().signal)).rejects.toThrow();
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith(initial, expect.objectContaining({ redirect: "manual" }));
  });

  it("permite três saltos e resolve caminhos relativos", async () => {
    const end = new Response("ok");
    const network = vi.fn()
      .mockResolvedValueOnce(redirect("/step"))
      .mockResolvedValueOnce(redirect("https://v.redd.it/x/"))
      .mockResolvedValueOnce(redirect("end"))
      .mockResolvedValueOnce(end);
    vi.stubGlobal("fetch", network);
    await expect(fetchSafeMediaStream(initial, new AbortController().signal)).resolves.toBe(end);
    expect(network).toHaveBeenLastCalledWith("https://v.redd.it/x/end", expect.anything());
  });

  it("não segue um quarto redirecionamento", async () => {
    const network = vi.fn().mockResolvedValue(redirect("/loop"));
    vi.stubGlobal("fetch", network);
    await expect(fetchSafeMediaStream(initial, new AbortController().signal)).rejects.toThrow();
    expect(network).toHaveBeenCalledTimes(4);
  });
});
