"use client";

import { useRef } from "react";
import { Icon, Mark } from "../icons";

export default function HeaderBar() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <header className="mast">
      <div className="topbar">
        <div className="brand"><Mark /><span>QUAD<span>CUT</span></span><small>1:1 AUDIO</small></div>
        <button className="privacy" onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
          <Icon name="lock" size={15} />100% LOCAL
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="privacy-title">
        <h2 id="privacy-title">Edição no seu aparelho</h2>
        <p>O vídeo da galeria fica no navegador. Ao buscar um link, enviamos o endereço público ao serviço de extração e podemos retransmitir o vídeo sem salvá-lo.</p>
        <button className="primary" onClick={() => dialog.current?.close()}>Entendi</button>
      </dialog>
    </header>
  );
}
