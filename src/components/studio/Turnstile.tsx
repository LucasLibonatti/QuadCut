"use client";

import { useEffect, useRef, useState } from "react";

interface TurnstileApi {
  render(container: HTMLElement, options: {
    sitekey: string;
    appearance: "interaction-only";
    size: "flexible";
    language: string;
    theme: "dark";
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": () => void;
  }): string;
  remove(id: string): void;
  reset(id: string): void;
}

declare global {
  interface Window { turnstile?: TurnstileApi }
}

let loader: Promise<TurnstileApi> | null = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loader) return loader;
  loader = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      loader = null;
      reject(new Error("Verificação indisponível"));
    };
    const timer = setTimeout(fail, 12000);
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    document.head.appendChild(script);
  });
  return loader;
}

export default function Turnstile({ onToken, siteKey }: { onToken: (token: string) => void; siteKey?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const resolvedKey = (siteKey || process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();

  useEffect(() => {
    let disposed = false;
    let widget: string | undefined;
    function fail() {
      if (disposed) return;
      setFailed(true);
      onToken("");
    }
    loadTurnstile().then(api => {
      if (disposed || !container.current || !resolvedKey) return;
      widget = api.render(container.current, {
        sitekey: resolvedKey,
        appearance: "interaction-only", size: "flexible", language: "pt-br", theme: "dark",
        callback: token => { if (!disposed) { onToken(token); setFailed(false); } },
        "error-callback": fail,
        "expired-callback": () => {
          if (!disposed && widget) { onToken(""); api.reset(widget); }
        },
      });
    }).catch(fail);
    return () => {
      disposed = true;
      if (widget) window.turnstile?.remove(widget);
      onToken("");
    };
  }, [onToken, resolvedKey, retry]);

  return <>
    <div ref={container} className="turnstile" />
    {failed && <button type="button" className="retry" onClick={() => { setFailed(false); setRetry(retry + 1); }}>
      Falha na verificação. Tentar novamente
    </button>}
  </>;
}
