import { describe, expect, it } from "vitest";
import { calculatePixelCrop } from "@/lib/math/crop-calculator";

describe("Recorte óptico 1:1", () => {
  it.each([
    [1080, 1920, 1, 0, 0, 1080, 0, 420],
    [1080, 1920, 1, 0, -1, 1080, 0, 0],
    [1080, 1920, 1, 0, 1, 1080, 0, 840],
    [1920, 1080, 1, 0, 0, 1080, 420, 0],
    [1080, 1350, 1, 0, 0, 1080, 0, 134],
    [512, 512, 1, 1, -1, 512, 0, 0],
    [721, 1283, 1, 0, 0, 720, 0, 280],
    [1920, 1080, 2.5, 1.5, -2, 432, 1488, 0],
    [1080, 1920, 20, -2, 1, 432, 0, 1488],
    [1080, 1920, NaN, NaN, Infinity, 1080, 0, 420],
    [2, 3, 2.5, 0, 0, 2, 0, 0],
  ])("%i × %i, zoom %f, pan (%f, %f)", (vw, vh, zoom, px, py, side, x, y) => {
    expect(calculatePixelCrop(vw, vh, zoom, px, py)).toEqual({ w: side, h: side, x, y });
  });

  it("mantém o quadro par, quadrado e dentro do vídeo ímpar", () => {
    for (const zoom of [0, 1, 1.33, 2.5, 3]) {
      for (const pan of [-1.5, -1, -0.05, 0, 0.05, 1, 1.5]) {
        const { w, h, x, y } = calculatePixelCrop(721, 1283, zoom, pan, -pan);
        expect([w, h, x, y].every((n) => n >= 0 && n % 2 === 0)).toBe(true);
        expect(w).toBe(h);
        expect(w).toBeGreaterThanOrEqual(2);
        expect(x + w).toBeLessThanOrEqual(721);
        expect(y + h).toBeLessThanOrEqual(1283);
      }
    }
  });

  it.each([0, 1, -2, 2.5, Infinity, NaN])("recusa dimensão inválida %s", (n) => {
    expect(() => calculatePixelCrop(n, 1080, 1, 0, 0)).toThrow(RangeError);
    expect(() => calculatePixelCrop(1080, n, 1, 0, 0)).toThrow(RangeError);
  });
});
