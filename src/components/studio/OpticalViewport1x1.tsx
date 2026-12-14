"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { calculatePixelCrop } from "@/lib/math/crop-calculator";
import type { PixelCropRect } from "@/types/contracts";
import "./editor.css";

interface Props {
  src: string;
  width: number;
  height: number;
  start: number;
  end: number;
  hasAudio: boolean;
  includeAudio: boolean;
  onAudioChange: (enabled: boolean) => void;
  onTime: (time: number) => void;
  onCrop: (rect: PixelCropRect) => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  onError: () => void;
}

const centered = { x: 0, y: 0 };
const limit = (pan: number) => Math.min(1, Math.max(-1, pan));
const paths = {
  play: "M6 4 20 12 6 20Z",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  center: "M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5m5-3h8m-4-4v8",
  sound: "M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 6q6 6 0 12",
  muted: "M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5",
};

function ControlIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"
      fill={name === "play" || name === "pause" ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export default function OpticalViewport1x1({
  src, width, height, start, end, hasAudio, includeAudio, onAudioChange, onTime,
  onCrop, videoRef, onError,
}: Props) {
  const [pan, setPan] = useState(centered);
  const [zoom, setZoom] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState(true);
  const drag = useRef<{ id: number; x: number; y: number; pan: typeof pan } | null>(null);
  const crop = useMemo(
    () => calculatePixelCrop(width, height, zoom, pan.x, pan.y),
    [width, height, zoom, pan],
  );
  const reportCrop = useEffectEvent(onCrop);
  useEffect(() => { reportCrop(crop); }, [crop]);

  const reportTime = useEffectEvent(onTime);
  useEffect(() => {
    const video = videoRef.current;
    if (!playing || !video) return;
    let frame = 0;
    let lastFrame = -1;
    function tick() {
      if (!video || video.paused) return;
      if (!video.seeking && (video.currentTime >= end || video.currentTime < start)) {
        video.currentTime = start;
      }
      const current = Math.floor(video.currentTime * 20);
      if (current !== lastFrame) {
        reportTime(video.currentTime);
        lastFrame = current;
      }
      frame = requestAnimationFrame(tick);
    }
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, videoRef, start, end]);

  function play(video: HTMLVideoElement) {
    if (video.currentTime < start || video.currentTime >= end || video.ended) {
      video.currentTime = start;
    }
    video.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      onError();
    });
  }

  const sound = hasAudio && includeAudio;
  return (
    <div className="qc-optics">
      <div
        className="qc-optics-frame"
        tabIndex={0}
        role="group"
        aria-label="Enquadramento 1:1. Arraste ou use as setas para mover o vídeo."
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
        data-dragging={dragging}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pan };
          setDragging(true);
          setHint(false);
        }}
        onPointerMove={(e) => {
          const origin = drag.current;
          if (!origin || origin.id !== e.pointerId) return;
          const factor = 2 * crop.w / e.currentTarget.getBoundingClientRect().width;
          setPan({
            x: width > crop.w ? limit(origin.pan.x - (e.clientX - origin.x) * factor / (width - crop.w)) : 0,
            y: height > crop.h ? limit(origin.pan.y - (e.clientY - origin.y) * factor / (height - crop.h)) : 0,
          });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          const dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
          if (!dx && !dy) return;
          e.preventDefault();
          setHint(false);
          setPan({
            x: width > crop.w ? limit(pan.x + dx * 0.05) : 0,
            y: height > crop.h ? limit(pan.y + dy * 0.05) : 0,
          });
        }}
      >
        <video
          ref={videoRef}
          playsInline
          preload="auto"
          muted={!sound}
          src={src}
          onError={onError}
          onLoadedMetadata={(e) => { e.currentTarget.currentTime = start || 0.001; }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={(e) => onTime(e.currentTarget.currentTime)}
          onEnded={(e) => play(e.currentTarget)}
          style={{
            width: `${100 * width / crop.w}%`,
            height: `${100 * height / crop.h}%`,
            transform: `translate3d(${-100 * crop.x / width}%, ${-100 * crop.y / height}%, 0)`,
          }}
        />
        <div className="qc-optics-grid" />
        {[0, 90, 180, 270].map((angle) => (
          <svg key={angle} aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"
            className="qc-optics-corner" style={{ transform: `rotate(${angle}deg)` }}>
            <path d="M1 18V1H18" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        ))}
        {hint && <span className="qc-optics-hint">Arraste o vídeo para centralizar</span>}
      </div>
      <div className="qc-optics-controls">
        <button
          type="button"
          aria-label={playing ? "Pausar trecho" : "Reproduzir trecho"}
          onClick={() => {
            const video = videoRef.current;
            setHint(false);
            if (video) video.paused ? play(video) : video.pause();
          }}
        >
          <ControlIcon name={playing ? "pause" : "play"} />
        </button>
        <label>
          <input
            type="range" min="1" max="2.5" step="0.1" value={zoom}
            aria-label="Zoom" aria-valuetext={`${zoom.toFixed(1).replace(".", ",")} vezes`}
            onChange={(e) => {
              setHint(false);
              setZoom(e.currentTarget.valueAsNumber);
            }}
          />
          <span>{zoom.toFixed(1)}×</span>
        </label>
        <button
          type="button"
          aria-label="Centralizar e restaurar zoom"
          onClick={() => { setPan(centered); setZoom(1); }}
        >
          <ControlIcon name="center" />
        </button>
        <button
          type="button" disabled={!hasAudio} aria-label="Som" aria-pressed={sound}
          onClick={() => onAudioChange(!sound)}
        >
          <ControlIcon name={sound ? "sound" : "muted"} />
        </button>
      </div>
      {!hasAudio && <p role="status">Vídeo original sem faixa de áudio. O corte será mudo.</p>}
    </div>
  );
}
