import Link from "next/link";
import type { ReactNode } from "react";

export function LegalContact() {
  const email = process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim();
  if (!email || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
    return <p>O e-mail institucional ainda não foi configurado nesta instalação.</p>;
  }
  return <a href={`mailto:${email}`}>{email}</a>;
}

export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal-page">
      <Link href="/">← Voltar ao estúdio</Link>
      <article>
        <h1>{title}</h1>
        <time dateTime="2026-12-14">Atualizado em 14 de dezembro de 2026</time>
        {children}
      </article>
    </main>
  );
}
