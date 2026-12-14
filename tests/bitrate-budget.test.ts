import { describe, expect, it } from "vitest";
import { calculateBitrateBudget } from "@/lib/math/bitrate-budget";

describe("Orçamento de bitrate", () => {
  it("prioriza qualidade no perfil padrão de 3 s", () => {
    expect(calculateBitrateBudget(3, "standard_800kb", true)).toEqual({
      maxrateKbps: 950, bufsizeKbps: 1900, audioKbps: 64, crf: 26,
    });
  });

  it("ajusta vídeo e áudio no perfil estrito de 9,5 s", () => {
    expect(calculateBitrateBudget(9.5, "strict_480kb", true)).toEqual({
      maxrateKbps: 300, bufsizeKbps: 600, audioKbps: 48, crf: 28,
    });
    expect(calculateBitrateBudget(10, "strict_480kb", true).crf).toBe(30);
    expect(calculateBitrateBudget(6, "strict_480kb", true).audioKbps).toBe(64);
    expect(calculateBitrateBudget(6.1, "strict_480kb", true).audioKbps).toBe(48);
  });

  it("realoca para o vídeo a verba do áudio desativado", () => {
    const silent = calculateBitrateBudget(10, "standard_800kb", false);
    const voiced = calculateBitrateBudget(10, "standard_800kb", true);
    expect(silent.audioKbps).toBe(0);
    expect(silent.maxrateKbps).toBe(voiced.maxrateKbps + 64);
  });

  it.each([0, -5, NaN, 999])("limita a duração %s", (value) => {
    expect(calculateBitrateBudget(value, "strict_480kb", true)).toEqual(
      calculateBitrateBudget(value > 10 ? 10 : 0.5, "strict_480kb", true),
    );
  });

  it.each(["standard_800kb", "strict_480kb"] as const)("respeita o teto %s em cada décimo", (profile) => {
    for (let ticks = 5; ticks <= 100; ticks++) {
      for (const audio of [true, false]) {
        const { maxrateKbps, audioKbps } = calculateBitrateBudget(ticks / 10, profile, audio);
        const estimatedKB = ((maxrateKbps + audioKbps) * ticks) / 10 / 8 / 0.92;
        expect(estimatedKB).toBeLessThan(profile === "strict_480kb" ? 480 : 800);
      }
    }
  });
});
