import { describe, expect, it } from "vitest";
import { moveTrim, trimWindow } from "@/lib/math/trim-window";

describe("Linha do tempo em décimos", () => {
  it("delimita o último décimo disponível sem passar do vídeo", () => {
    expect(trimWindow(3.89, 0, 4)).toEqual({ total: 38, from: 0, to: 38 });
    expect(trimWindow(0.7 + 0.1, 0, 1).total).toBe(8);
  });

  it("preserva meio segundo mesmo com as alças no limite", () => {
    const clip = trimWindow(12, 4, 5);
    expect(moveTrim(clip, "end", -100)).toEqual([4, 4.5, 4.4]);
    expect(moveTrim(clip, "start", 100)).toEqual([4.5, 5, 4.5]);
  });

  it("desloca a outra alça quando o trecho atingiria mais de dez segundos", () => {
    const clip = trimWindow(60, 10, 20);
    expect(moveTrim(clip, "end", 5)).toEqual([10.5, 20.5, 20.4]);
    expect(moveTrim(clip, "start", -1)).toEqual([9.9, 19.9, 9.9]);
  });

  it("arrasta a seleção inteira até as duas pontas sem mudar a duração", () => {
    const clip = trimWindow(60, 20.7, 25.2);
    expect(moveTrim(clip, "window", -500)).toEqual([0, 4.5, 0]);
    expect(moveTrim(clip, "window", 500)).toEqual([55.5, 60, 55.5]);
  });
});
