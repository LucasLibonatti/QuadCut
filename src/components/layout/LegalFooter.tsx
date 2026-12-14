import Link from "next/link";

export default function LegalFooter() {
  return (
    <footer className="legal-footer">
      <nav aria-label="Informações legais">
        <Link href="/termos">Termos de Uso</Link>
        <Link href="/privacidade">Privacidade</Link>
        <Link href="/dmca">Aviso Legal e DMCA</Link>
      </nav>
      <p>
        QuadCut é um editor local independente, sem vínculo com WhatsApp, Meta, TikTok,
        ByteDance, X Corp., Instagram, YouTube, Google, Kwai ou Reddit.
      </p>
    </footer>
  );
}
