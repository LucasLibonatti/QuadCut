import { describe, expect, it } from "vitest";
import { validateClip, validateExtractRequest } from "@/lib/validation/schemas";

describe("Validação dos contratos", () => {
  const turnstileToken = "verificacao-local";
  it.each([
    "olhe https://tiktok.com/abc", "https://x.com/a%0Aforged",
    "https://x.com/a%250D", "https://x.com/a b", "https://x.com/" + "A".repeat(2048),
    "https://a@x.com/test", "https://x.com/💡\t",
  ])("recusa entrada bruta ou host inválido #%#", url => {
    expect(() => validateExtractRequest({ url, turnstileToken })).toThrow();
  });
  it("normaliza somente URLs permitidas, sem parâmetros de rastreamento", () => {
    expect(validateExtractRequest({url: "https://youtu.be/abc?si=123", turnstileToken}))
      .toEqual({url: "https://youtu.be/abc", turnstileToken});
  });
  it("recusa valores não finitos, negativos ou ímpares no crop", () => {
    const rect = { w: 512, h: 512, x: 0, y: 0 };
    for (const x of [Infinity, NaN, -2, 1, 0.5, 65536]) {
      expect(() => validateClip(1, 4, { ...rect, x })).toThrow();
    }
    expect(() => validateClip(NaN, 4, rect)).toThrow();
    expect(() => validateClip(0, Infinity, rect)).toThrow();
    expect(validateClip(-1, 12, rect)).toEqual({ start: 0, duration: 10, crop: rect });
  });
});
