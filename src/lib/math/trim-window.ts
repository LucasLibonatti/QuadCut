export type TrimTarget = "start" | "end" | "window";

// Trabalhamos em décimos inteiros para que muitos cliques não acumulem erro.
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function trimWindow(duration: number, start: number, end: number) {
  const total = Math.max(5, Math.floor(duration * 10 + 1e-7));
  const from = clamp(Math.round(start * 10), 0, total - 5);
  const to = clamp(Math.round(end * 10), from + 5, Math.min(total, from + 100));
  return { total, from, to };
}

export function moveTrim(
  { total, from, to }: ReturnType<typeof trimWindow>,
  target: TrimTarget,
  ticks: number,
): [start: number, end: number, seek: number] {
  if (target === "window") {
    const delta = clamp(ticks, -from, total - to);
    from += delta;
    to += delta;
  } else if (target === "start") {
    from = clamp(from + ticks, 0, to - 5);
    to = Math.min(to, from + 100);
  } else {
    to = clamp(to + ticks, from + 5, total);
    from = Math.max(from, to - 100);
  }
  // Mostra o último décimo incluído no trecho, antes do ponto de retorno do loop.
  return [from / 10, to / 10, (target === "end" ? to - 1 : from) / 10];
}
