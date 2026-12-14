"use client";

import { useRef, type PointerEvent } from "react";
import { moveTrim, trimWindow, type TrimTarget } from "@/lib/math/trim-window";
import "./editor.css";

interface Props {
  duration: number;
  start: number;
  end: number;
  current: number;
  onChange: (start: number, end: number, seek: number) => void;
}

function timecode(ticks: number) {
  const mm = String(Math.floor(ticks / 600)).padStart(2, "0");
  const ss = String(Math.floor(ticks / 10) % 60).padStart(2, "0");
  return `${mm}:${ss}.${ticks % 10}`;
}

// Reserva 48 px para cada alvo e 8 px entre eles mesmo em vídeos longos.
// A agulha percorre também a largura extra entre as alças.
const margins = 48 + 56;
function position(fraction: number, between: number) {
  return `calc(${100 * fraction}% + ${24 + 56 * between - margins * fraction}px)`;
}

interface Drag {
  id: number;
  target: TrimTarget;
  origin: number;
  pixelsPerTick: number;
  clip: ReturnType<typeof trimWindow>;
}

export default function PrecisionTimeline({ duration, start, end, current, onChange }: Props) {
  const drag = useRef<Drag | null>(null);
  const clip = trimWindow(duration, start, end);
  const { from, to, total } = clip;
  const length = to - from;
  const left = position(from / total, 0);
  const right = position(to / total, 1);
  const cursor = Math.max(from, Math.min(to, current * 10));
  const markers = [
    { target: "start", label: "Início", value: from, min: 0, max: to - 5, x: left },
    { target: "end", label: "Fim", value: to, min: from + 5, max: total, x: right },
  ] as const;

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const rail = event.currentTarget;
    const bounds = rail.getBoundingClientRect();
    const pixelsPerTick = Math.max(1, bounds.width - margins) / total;
    const first = bounds.left + 24 + from * pixelsPerTick;
    const last = bounds.left + 80 + to * pixelsPerTick;
    const target: TrimTarget = event.clientX <= first + 24 ? "start"
      : event.clientX >= last - 24 ? "end" : "window";
    const center = target === "end" ? last : first;
    const outside = target !== "window" && Math.abs(center - event.clientX) > 24;
    drag.current = {
      id: event.pointerId, target, origin: outside ? center : event.clientX, pixelsPerTick, clip,
    };
    rail.setPointerCapture(event.pointerId);
    if (target !== "window") {
      rail.querySelector<HTMLElement>(`[data-marker="${target}"]`)?.focus({ preventScroll: true });
      move(event);
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const ticks = Math.round((event.clientX - active.origin) / active.pixelsPerTick);
    onChange(...moveTrim(active.clip, active.target, ticks));
  }

  return (
    <section className="qc-trim" aria-label="Duração do corte">
      <div className="qc-trim-labels">
        {markers.map(({ target, label, value }) => (
          <span key={target}>{label} <b>{timecode(value)}</b></span>
        ))}
      </div>
      <div
        className="qc-trim-rail"
        onPointerDown={begin}
        onPointerMove={move}
        onLostPointerCapture={() => { drag.current = null; }}
      >
        <div className="qc-trim-selection" style={{ left, right: `calc(100% - ${right})` }} />
        <div className="qc-trim-playhead" style={{ left: position(cursor / total, (cursor - from) / length) }} />
        {markers.map(({ target, label, min, max, value, x }) => (
          <div
            key={target}
            role="slider"
            tabIndex={0}
            className="qc-trim-marker"
            data-marker={target}
            style={{ left: x }}
            aria-label={`${label} do corte em segundos`}
            aria-valuemin={min / 10}
            aria-valuemax={max / 10}
            aria-valuenow={value / 10}
            aria-valuetext={`${Math.floor(value / 10)} vírgula ${value % 10} segundos`}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 5 : 1;
              const delta: Record<string, number> = {
                ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step,
                Home: min - value, End: max - value,
              };
              const ticks = delta[event.key];
              if (typeof ticks !== "number") return;
              event.preventDefault();
              onChange(...moveTrim(clip, target, ticks));
            }}
          />
        ))}
      </div>
      <div className="qc-trim-steps">
        {markers.map(({ target, label, min, max, value }) => (
          <div role="group" aria-label={label} key={target}>
            {[-1, 1].map((step) => (
              <button
                key={step}
                type="button"
                aria-label={`${step < 0 ? "Recuar" : "Avançar"} ${label.toLowerCase()} em 0,1 segundo`}
                disabled={step < 0 ? value === min : value === max}
                onClick={() => onChange(...moveTrim(clip, target, step))}
              >
                {step < 0 ? "−" : "+"}0.1s
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="qc-trim-feedback" data-long={length > 60} role="status">
        <b>{(length / 10).toFixed(1)}s</b>
        {length > 60
          ? "Acima de 6 s, o bot pode comprimir ou recusar o vídeo."
          : "Ideal para figurinha com som"}
      </p>
    </section>
  );
}
