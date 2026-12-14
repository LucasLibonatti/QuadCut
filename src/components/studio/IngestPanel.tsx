"use client";

import { useEffect, useRef, useState } from "react";
import { extractCleanSocialUrl } from "@/lib/url/social-url-parser";
import { Icon, networkNames, Networks } from "../icons";
import Turnstile from "./Turnstile";

interface Props {
  accepted: boolean;
  onAccepted: (value: boolean) => void;
  onVideo: (file: File) => void;
  onExtract: (url: string, token: string) => void;
  localOnly: boolean;
  mock: boolean;
  siteKey?: string;
  error: string;
  initialUrl: string;
  autoStart: boolean;
  onInput: () => void;
}

export default function IngestPanel(props: Props) {
  const { accepted, mock, localOnly, onExtract } = props;
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(props.initialUrl);
  const [hint, setHint] = useState("");
  const [token, setToken] = useState("");
  const [touched, setTouched] = useState(false);
  const auto = useRef(props.autoStart);
  const parsed = extractCleanSocialUrl(value);
  const proof = mock ? "mock-local-only" : token;
  const ready = Boolean(parsed && accepted && proof && !localOnly);

  useEffect(() => {
    if (auto.current && ready && parsed) {
      auto.current = false;
      onExtract(parsed.url, proof);
    }
  }, [ready, parsed, onExtract, proof]);

  function update(text: string, normalize: boolean) {
    props.onInput();
    auto.current = false;
    setHint("");
    setTouched(normalize);
    setValue(normalize ? extractCleanSocialUrl(text)?.url ?? text : text);
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) throw new Error();
      update(text, true);
    } catch {
      input.current?.focus();
      setHint("Cole o link diretamente no campo de texto.");
    }
  }

  return <>
    {!localOnly && <form onSubmit={e => {
      e.preventDefault();
      if (ready && parsed) onExtract(parsed.url, proof);
      else setTouched(true);
    }}>
      <div className="field-title">
        <label htmlFor="video-link">Link do vídeo</label>
        {parsed && <span className="detected"><Icon name="check" size={14}/>{networkNames[parsed.platform]} detectado</span>}
      </div>
      <div className="url-field">
        <Icon name="link" />
        <input id="video-link" ref={input} value={value} autoComplete="off" spellCheck={false}
          type="text" inputMode="url" autoCapitalize="none" maxLength={8192}
          placeholder="Cole o link do TikTok, X, Reels ou Shorts..."
          onChange={event => update(event.target.value, false)}
          onBlur={() => { setTouched(true); if (parsed) setValue(parsed.url); }}
          onPaste={event => { event.preventDefault(); update(event.clipboardData.getData("text"), true); }}/>
        {value
          ? <button type="button" aria-label="Limpar link" onClick={() => { update("", false); input.current?.focus(); }}><Icon name="close" /></button>
          : <button type="button" onClick={paste}><Icon name="paste" size={16} />Colar</button>}
      </div>
      <Networks />
      {hint && <p className="note" role="status">{hint}</p>}
      {touched && value && !parsed && <p className="alert" role="alert">
        Use um link HTTPS de uma das redes acima ou abra o vídeo da galeria.
      </p>}
      {parsed && !mock && <Turnstile siteKey={props.siteKey} onToken={setToken} />}
      {!accepted && <div className="consent">
        <label>
          <input type="checkbox" checked={accepted} onChange={event => props.onAccepted(event.target.checked)} />
          <span>Declaro ter autorização para usar o vídeo e aceito os <a href="/termos" target="_blank" rel="noopener">Termos de Uso</a>.</span>
        </label>
      </div>}
      {parsed && <button className="primary fetch-button" type="submit" disabled={!ready}>
        {accepted && !proof ? "Verificando acesso…" : "Buscar vídeo"}<Icon name="next"/>
      </button>}
    </form>}
    {props.error && <p role="alert" className={localOnly ? "note" : "alert"}>{props.error}</p>}
    {localOnly && !props.error && <p className="note" role="status">Busca por link em pausa. Você pode editar vídeos da galeria sem limite de cortes.</p>}
    {!localOnly && <div className="divider">ou sem usar internet</div>}
    <input hidden ref={picker} type="file" aria-label="Selecionar vídeo local"
      accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*,.mkv,.mov,.webm,.mp4"
      onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) props.onVideo(file);
      }} />
    <button type="button" className={parsed && !localOnly ? "secondary" : "primary"} onClick={() => picker.current?.click()}>
      <Icon name="gallery" size={22} />Escolher vídeo da galeria
    </button>
    <p className="formats">MP4 · MOV · WebM · MKV <span>/</span> até 120 MB</p>
  </>;
}
