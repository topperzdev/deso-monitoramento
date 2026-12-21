import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "DESO · Monitoramento Iguá",
    template: "%s · Monitoramento Iguá",
  },
  description:
    "Painel de acompanhamento dos macromedidores e pontos de pressão do RUN Iguá (DESO) — dados públicos coletados a cada 5 minutos.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR" className="h-full">
      <body className="flex min-h-screen flex-col bg-slate-50 text-slate-800 antialiased">
        <a
          href="#conteudo"
          className="sr-only z-[1300] rounded-md bg-white px-4 py-2 text-sm font-semibold text-petrol-800 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Pular para o conteúdo
        </a>
        <SiteHeader />
        <main id="conteudo" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
