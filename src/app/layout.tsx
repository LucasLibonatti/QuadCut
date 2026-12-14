import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import HeaderBar from "@/components/layout/HeaderBar";
import LegalFooter from "@/components/layout/LegalFooter";
import "./globals.css";

const display = localFont({ src: "./fonts/syne.woff2", weight: "400 800", variable: "--font-display", adjustFontFallback: false });
const ui = localFont({ src: "./fonts/plusjakartasans.woff2", weight: "400 800", variable: "--font-ui", adjustFontFallback: false });
const mono = localFont({ src: "./fonts/jetbrainsmono.woff2", weight: "400 800", variable: "--font-mono", adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: "QuadCut · Corte 1:1 com som", template: "%s · QuadCut" },
  description: "Enquadre e recorte vídeos em 1:1 com áudio. Gere um MP4 de 512 × 512 no seu navegador, sem cadastro.",
  applicationName: "QuadCut",
};
export const viewport: Viewport = { themeColor: "#090A0D", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="pt-BR" className={[display.variable, ui.variable, mono.variable].join(" ")}>
      <body>
        <HeaderBar />
        {children}
        <LegalFooter />
      </body>
    </html>
  );
}
