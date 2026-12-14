"use client";

import { useEffect, useRef, useState } from "react";
import type { ApiErrorEnvelope, ExtractSuccessDTO, LocalUserPrefsV1, PixelCropRect, StudioState } from "@/types/contracts";
import { MAX_LOCAL_VIDEO_BYTES } from "@/lib/validation/schemas";
import { calculatePixelCrop } from "@/lib/math/crop-calculator";
import { defaults, readPreferences, savePreferences } from "@/lib/video/preferences";
import { fetchRemoteMedia } from "@/lib/video/remote-media";
import { readSharedLink } from "@/lib/url/share-target";
import {
  preloadEngine, probeVideo, terminateEngine, transcodePreview, transcodeSquareClip, VideoError, type VideoInfo,
} from "@/lib/video/ffmpeg-engine";
import { Icon } from "../icons";
import IngestPanel from "./IngestPanel";
import OpticalViewport1x1 from "./OpticalViewport1x1";
import PrecisionTimeline from "./PrecisionTimeline";
import ExportDeliveryCard from "./ExportDeliveryCard";
import Signal from "./Signal";

interface Source {
  file: Blob;
  info: VideoInfo;
  url: string;
  converted: boolean;
}

function Steps({ step }: { step: number }) {
  return <ol className="steps" aria-label="Etapas do estúdio">
    {["Vídeo", "Corte", "Envio"].map((name, i) => (
      <li key={name} aria-current={step === i ? "step" : undefined} className={step > i ? "visited" : ""}>
        <span>{step > i ? <Icon name="check" size={16}/> : "0" + (i + 1)}</span>{name}
      </li>
    ))}
  </ol>;
}

const unreadable = "Não foi possível abrir este vídeo. Confira o formato ou tente outro arquivo.";

export default function StudioShell({ mock, localOnly, turnstileSiteKey = "" }: { mock: boolean; localOnly: boolean; turnstileSiteKey?: string }) {
  const [state, setState] = useState<StudioState>(localOnly ? "DEGRADED_LOCAL_ONLY" : "IDLE");
  const [prefs, setPrefs] = useState(defaults);
  const [error, setError] = useState("");
  const [degraded, setDegraded] = useState(localOnly);
  const [lastUrl, setLastUrl] = useState("");
  const [shared, setShared] = useState(false);
  const [source, setSource] = useState<Source | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [audio, setAudio] = useState(true);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [time, setTime] = useState(0);
  const [progress, setProgress] = useState(0);
  const [output, setOutput] = useState<File | null>(null);
  const crop = useRef<PixelCropRect>({ x: 0, y: 0, w: 2, h: 2 });
  const video = useRef<HTMLVideoElement>(null);
  const pending = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    setPrefs(readPreferences());
    const link = readSharedLink(window.location, window.history);
    if (link && !localOnly) {
      setLastUrl(link);
      setShared(true);
    }
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
    return () => {
      pending.current?.abort();
      terminateEngine();
    };
  }, [localOnly]);

  useEffect(() => {
    const url = source?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [source?.url]);

  const busy = state === "EXTRACTING" || state === "LOADING_MEDIA";
  const delivery = state === "TRANSCODING" || state === "READY";
  const step = delivery ? 2 : state === "EDITING" ? 1 : 0;
  useEffect(() => {
    if (step || busy) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [step, busy]);

  function prefer(update: Partial<LocalUserPrefsV1>) {
    const next = { ...prefs, ...update };
    setPrefs(next);
    savePreferences(next);
  }

  function startJob() {
    pending.current?.abort();
    pending.current = new AbortController();
    setError("");
    return pending.current.signal;
  }

  function reset() {
    pending.current?.abort();
    terminateEngine();
    setSource(null);
    setOutput(null);
    setPreviewLoading(false);
    setLastUrl("");
    setError("");
    setShared(false);
    setState(degraded ? "DEGRADED_LOCAL_ONLY" : "IDLE");
  }

  function fail(message: string, pause = false) {
    terminateEngine();
    setError(message);
    setSource(null);
    if (pause) setDegraded(true);
    setState(pause ? "DEGRADED_LOCAL_ONLY" : "ERROR");
  }

  async function open(file: Blob, signal: AbortSignal) {
    setState("LOADING_MEDIA");
    if (file.size > MAX_LOCAL_VIDEO_BYTES) return fail("Escolha um arquivo de até 120 MB.");
    if (!file.size) return fail(unreadable);
    const info = await probeVideo(file);
    if (signal.aborted) return;
    const duration = Math.floor(info.duration * 10) / 10;
    if (!Number.isFinite(duration) || duration < 0.5) return fail("Escolha um vídeo com pelo menos 0,5 segundo.");
    crop.current = calculatePixelCrop(info.width, info.height, 1, 0, 0);
    setTrim({ start: 0, end: Math.min(duration, 5) });
    setTime(0);
    setAudio(info.hasAudio);
    setSource({ file, url: URL.createObjectURL(file), info: { ...info, duration }, converted: false });
    setState("EDITING");
    setLastUrl("");
  }

  function openLocal(file: File) {
    const signal = startJob();
    open(file, signal).catch(e => { if (!signal.aborted) fail(e instanceof VideoError ? e.message : unreadable); });
  }

  async function extract(url: string, turnstileToken: string) {
    const signal = startJob();
    setLastUrl(url);
    setShared(false);
    setState("EXTRACTING");
    void preloadEngine().catch(() => undefined);
    try {
      const res = await fetch("/api/extract", {
        method: "POST", headers: { "Content-Type": "application/json" },
        referrerPolicy: "strict-origin", body: JSON.stringify({ url, turnstileToken }), signal,
      });
      const result: ExtractSuccessDTO | ApiErrorEnvelope = await res.json();
      if (signal.aborted) return;
      if (!result.ok) return fail(result.message, ["QUOTA_CIRCUIT_OPEN", "UPSTREAM_UNAVAILABLE"].includes(result.code));
      setState("LOADING_MEDIA");
      const file = await fetchRemoteMedia(result.media, signal);
      if (signal.aborted) return;
      await open(file, signal).catch(e => { if (!signal.aborted) fail(e instanceof VideoError ? e.message : unreadable); });
    } catch (e) {
      if (!signal.aborted) fail(e instanceof Error && !(e instanceof TypeError || e instanceof SyntaxError)
        ? e.message : "Conexão instável ao buscar o link. Tente novamente ou use a galeria.");
    }
  }

  // Alguns navegadores não decodificam MKV ou HEVC. Só a prévia é substituída.
  async function fallbackPreview() {
    if (!source || previewLoading || state !== "EDITING") return;
    if (source.converted) return fail(unreadable);
    const signal = startJob();
    setPreviewLoading(true);
    setState("LOADING_MEDIA");
    try {
      const preview = await transcodePreview(source.file, source.info);
      if (signal.aborted) return;
      setSource({ ...source, url: URL.createObjectURL(preview), converted: true });
      setState("EDITING");
    } catch (e) {
      if (!signal.aborted) fail(e instanceof VideoError ? e.message : unreadable);
    } finally {
      if (!signal.aborted) setPreviewLoading(false);
    }
  }

  async function generate() {
    if (!source || state !== "EDITING") return;
    video.current?.pause();
    const signal = startJob();
    setProgress(0);
    setState("TRANSCODING");
    try {
      const result = await transcodeSquareClip({
        file: source.file, startSec: trim.start, durationSec: trim.end - trim.start,
        includeAudio: audio, crop: crop.current, profile: prefs.budgetProfile, hdr: source.info.hdr,
        onProgress: percent => { if (!signal.aborted) setProgress(percent); },
      });
      if (signal.aborted) return;
      setOutput(result);
      setState("READY");
    } catch (e) {
      if (signal.aborted) return;
      setError(e instanceof VideoError ? e.message : "Não foi possível concluir o corte. Tente um trecho menor ou outro perfil de tamanho.");
      setState("EDITING");
    }
  }

  function adjust() {
    if (state === "TRANSCODING") {
      pending.current?.abort();
      terminateEngine();
    }
    setOutput(null);
    setState("EDITING");
  }

  return <main className="studio" ref={main} tabIndex={-1}>
    {step === 0 && <div className="intro">
      <Signal />
      <h1>Corte <span>1:1</span> com som.</h1>
      <p>Seu vídeo quadrado, pronto para compartilhar.</p>
    </div>}
    <div className="studio-card">
      <Steps step={step}/>
      {busy ? <div role="status" className="waiting">
        <span className="pulse-mark"><Icon name="movie" size={34}/></span>
        <p>{previewLoading ? "Convertendo a prévia no aparelho…" : state === "EXTRACTING" ? "Buscando vídeo…" : "Preparando vídeo no aparelho…"}</p>
        <button className="secondary" onClick={reset}>Cancelar</button>
      </div> : step === 0 && <IngestPanel key={lastUrl} accepted={prefs.termsAcceptedVersion === 1}
        onAccepted={value => prefer({ termsAcceptedVersion: value ? 1 : 0 })}
        onVideo={openLocal} onExtract={extract} localOnly={degraded} mock={mock} siteKey={turnstileSiteKey}
        error={error} initialUrl={lastUrl} autoStart={shared} onInput={() => { setShared(false); setError(""); }} />}
      {source && !busy && <section hidden={delivery} className="editor">
        <div className="editor-heading">
          <button aria-label="Escolher outro vídeo" onClick={reset}><Icon name="back"/></button>
          <h1>Enquadrar e cortar</h1>
          <span>1:1</span>
        </div>
        <OpticalViewport1x1 src={source.url} width={source.info.width} height={source.info.height}
          start={trim.start} end={trim.end} hasAudio={source.info.hasAudio} includeAudio={audio}
          onAudioChange={setAudio} onTime={setTime} onCrop={rect => { crop.current = rect; }}
          videoRef={video} onError={fallbackPreview} />
        <PrecisionTimeline duration={source.info.duration} start={trim.start} end={trim.end}
          current={time} onChange={(start, end, seek) => {
            setTrim({ start, end });
            if (video.current) video.current.currentTime = seek;
            setTime(seek);
          }}/>
        <fieldset className="budget">
          <legend>Tamanho do MP4</legend>
          <div>{(["standard_800kb", "strict_480kb"] as const).map((profile, index) =>
            <button key={profile} aria-pressed={prefs.budgetProfile === profile}
              onClick={() => prefer({ budgetProfile: profile })}>
              {index ? "Ultra-leve" : "Padrão"} <span>{index ? "< 480 KB" : "< 800 KB"}</span>
            </button>)}</div>
        </fieldset>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="primary" onClick={generate}><Icon name="crop" />Gerar corte 1x1</button>
      </section>}
      {delivery && <ExportDeliveryCard file={output} progress={progress} duration={trim.end - trim.start}
        botCommand={prefs.botCommand} onCommand={botCommand => prefer({ botCommand })}
        onEdit={adjust} onCancel={adjust} onReset={reset}/>}
    </div>
  </main>;
}
