import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateCsrf } from "@/lib/security/csrf";
import { logEvent } from "@/lib/security/logger";

const origin = "https://studio.example";
const request = (headers: Record<string, string>) => new Request(origin + "/api/extract", {
  method: "POST",
  headers: { "content-type": "application/json; charset=UTF-8", ...headers },
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("CSRF", () => {
  beforeEach(() => {
    vi.stubEnv("APP_ORIGIN", origin);
    vi.stubEnv("NODE_ENV", "production");
  });

  it("aceita Origin exata e usa Referer apenas se Origin estiver ausente", () => {
    expect(validateCsrf(request({ origin, "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(validateCsrf(request({ referer: origin + "/editor" }))).toBe(true);
    expect(validateCsrf(request({ origin: "null", referer: origin }))).toBe(false);
  });

  it("recusa cabeçalhos ausentes, conflitantes, malformados ou de terceiros", () => {
    const cases: Record<string, string>[] = [
      {}, { origin: origin + ".evil" }, { origin: origin + "/extra" }, { referer: "inválido" },
      { origin, referer: "https://attacker.evil/" }, { origin, "sec-fetch-site": "same-site" },
      { origin, "sec-fetch-site": "cross-site" }, { origin, "content-type": "text/plain" },
      { origin, "content-type": "application/jsonp" }, { origin: "https://attacker.evil", host: "attacker.evil" },
    ];
    for (const headers of cases) expect(validateCsrf(request(headers))).toBe(false);
  });

  it("falha fechada sem origem canônica HTTPS em produção", () => {
    vi.stubEnv("APP_ORIGIN", undefined);
    expect(validateCsrf(request({ origin }))).toBe(false);
    vi.stubEnv("APP_ORIGIN", "http://studio.example");
    expect(validateCsrf(request({ origin: "http://studio.example" }))).toBe(false);
  });
});

it("mantém os logs em uma linha, descarta PII, URL, campos extras e valores forjados", () => {
  const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const raw = {
    level: "warn", event: "extract_blocked", statusCode: 403,
    platform: 'x\r\n{"level":"info","forged":true}', clientIp: "10.0.0.1", rawUrl: origin,
    errorCode: "CSRF_REJECTED", latencyMs: 9.7,
  } as const;
  logEvent({ ...raw, platform: raw.platform as "x" });
  const [line] = spy.mock.calls[0] as [string];
  expect(line).not.toMatch(/[\r\n]|forged|10\.0\.0\.1|studio\.example/);
  expect(JSON.parse(line)).toEqual({
    ts: expect.any(String), event: "extract_blocked", statusCode: 403,
    level: "warn", errorCode: "CSRF_REJECTED", latencyMs: 10,
  });
});
