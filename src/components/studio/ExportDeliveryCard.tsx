"use client";

import { useEffect, useRef, useState } from "react";
import "./delivery.css";

interface DeliveryProps {
  file: File | null;
  progress: number;
  duration: number;
  botCommand: string;
  onCommand: (value: string) => void;
  onCancel: () => void;
  onEdit: () => void;
  onReset: () => void;
}

const shortcuts = ["!som", "/f", "!fig", "!sticker"];
const glyphs = {
  check: "M4 12.5 9.2 18 20 6",
  send: "M3 4 21 12 3 20 6 12 3 4ZM6 12H21",
  copy: "M5 15H3V3H15V5 M8 8H20V20H8Z",
  download: "M12 3V15M7 10L12 15 17 10M4 15V20H20V15",
  edit: "M3 16 15 4 20 9 8 21 3 21ZM12 7 17 12M15 4 17 2 22 7 20 9",
  crop: "M6 3V17H21M3 7H17V21",
  again: "M3 4V10H9M4 9A8.5 8.5 0 1 1 4 16",
};

function Icon({ name }: { name: keyof typeof glyphs }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={glyphs[name]} />
  </svg>;
}

async function copyCommand(command: string) {
  try {
    await navigator.clipboard.writeText(command);
    return true;
  } catch {
    return false;
  }
}

function canShare(data: ShareData) {
  try {
    return typeof navigator.share === "function" && navigator.canShare?.(data) === true;
  } catch {
    return false;
  }
}

export async function shareStickerVideo(file: File, text: string, download: () => void) {
  const data = { files: [file], text };
  // Inicie as duas ações no clique. Aguardar o clipboard antes de share pode perder o gesto.
  const copied = copyCommand(text);
  let action: "shared" | "downloaded" | "cancelled" | "failed";
  try {
    if (canShare(data)) {
      await navigator.share(data);
      action = "shared";
    } else {
      download();
      action = "downloaded";
    }
  } catch (error) {
    action = error instanceof Error && error.name === "AbortError" ? "cancelled" : "failed";
  }
  return { action, copied: await copied };
}

function Encoding({ progress, onCancel }: Pick<DeliveryProps, "progress" | "onCancel">) {
  const value = Number.isFinite(progress) ? Math.min(100, Math.max(0, Math.floor(progress))) : 0;
  const status = value === 0 ? "Preparando o motor local…"
    : value < 96 ? "Recortando o vídeo em 1:1…" : "Removendo metadados e finalizando…";
  return <section className="delivery encoding">
    <h1>Processando seu corte</h1>
    <div className="encoding-value">{value}%</div>
    <div className="encoding-track" role="progressbar" aria-label="Progresso do corte"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <span style={{ transform: "scaleX(" + value / 100 + ")" }} />
    </div>
    <p role="status" aria-live="polite">{status}</p>
    <button type="button" className="secondary" onClick={onCancel}>Cancelar</button>
  </section>;
}

export default function ExportDeliveryCard(props: DeliveryProps) {
  const { file, progress, duration, botCommand, onCommand, onCancel, onEdit, onReset } = props;
  const [url, setUrl] = useState("");
  const [custom, setCustom] = useState(!shortcuts.includes(botCommand));
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const anchor = useRef<HTMLAnchorElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const command = botCommand.trim() || "!som";

  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    setNotice("");
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!file) return <Encoding progress={progress} onCancel={onCancel} />;

  const native = !!url && canShare({ files: [file], text: command });
  const size = (file.size / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
  function choose(value: string) {
    setNotice("");
    onCommand(value);
  }

  async function deliver() {
    if (!file || !url || busy) return;
    preview.current?.pause();
    setBusy(true);
    setNotice("");
    const result = await shareStickerVideo(file, command, () => anchor.current?.click());
    setBusy(false);
    if (result.action === "cancelled") {
      setNotice("Compartilhamento cancelado.");
      return;
    }
    if (result.action === "failed") {
      setNotice("Não foi possível compartilhar. Baixe o MP4 e envie pelo WhatsApp.");
      return;
    }
    const info = result.action === "downloaded" ? "Download iniciado. " : "";
    setNotice(info + (result.copied
      ? "Comando " + command + " copiado. Cole na legenda se precisar."
      : "Digite " + command + " na legenda. O navegador bloqueou a cópia."));
  }

  return <section className="delivery">
    <h1 aria-live="polite"><Icon name="check" /> Corte pronto</h1>
    <video ref={preview} aria-label="Prévia do MP4 final" src={url || undefined}
      playsInline controls loop preload="auto" width="380" height="380" />
    <div className="delivery-specs">
      <span>512×512</span>
      <span>{duration.toFixed(1).replace(".", ",")} s</span>
      <span>{size} KB</span>
    </div>
    <div className="delivery-label">
      <strong>Comando do bot</strong>
      <button type="button" aria-expanded={custom} onClick={() => {
        setCustom(!custom);
        if (!custom) requestAnimationFrame(() => input.current?.select());
      }}><Icon name="edit" />{custom ? "Concluir" : "Personalizar"}</button>
    </div>
    <div className="delivery-shortcuts" role="group" aria-label="Comandos rápidos">
      {shortcuts.map(value => <button type="button" key={value} aria-pressed={command === value}
        onClick={() => { choose(value); setCustom(false); }}>{value}</button>)}
    </div>
    {custom && <input ref={input} value={botCommand} aria-label="Comando personalizado" maxLength={32}
      placeholder="!som" autoComplete="off" autoCapitalize="off" spellCheck={false}
      onChange={event => choose(event.currentTarget.value)} onKeyDown={event => {
        if (event.key === "Enter") setCustom(false);
      }} />}
    <button className="primary delivery-send" type="button" disabled={busy || !url} onClick={deliver}>
      <Icon name={native ? "send" : "copy"} />
      {native
        ? <span>Enviar para o WhatsApp <small>(copia {command})</small></span>
        : <span>Copiar <small>{command}</small> e baixar MP4</span>}
    </button>
    <p className="delivery-notice" role="status" aria-live="polite">{notice}</p>
    <div className="delivery-actions">
      <a className="secondary" ref={anchor} href={url || undefined} download={file.name}>
        <Icon name="download" />{native ? "Baixar MP4" : "Só baixar MP4"}
      </a>
      <button type="button" className="secondary" onClick={onEdit}><Icon name="crop" />Ajustar corte</button>
    </div>
    <button type="button" onClick={onReset} className="delivery-reset"><Icon name="again" />Cortar outro vídeo</button>
  </section>;
}
