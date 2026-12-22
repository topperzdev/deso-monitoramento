import Image from "next/image";
import Link from "next/link";

import { NavLinks } from "./NavLinks";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-[1200] border-b border-white/10 bg-[#0b3b4d] text-white shadow-lg shadow-slate-900/10">
      <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400" />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="DESO — Monitoramento Iguá, ir para a visão geral"
          className="group flex items-center gap-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          <Image
            src="/deso-logo-branco.png"
            alt="DESO — Companhia de Saneamento de Sergipe"
            width={664}
            height={177}
            priority
            className="h-9 w-auto sm:h-10"
          />
          <span className="hidden h-9 w-px bg-white/20 sm:block" aria-hidden="true" />
          <span className="flex flex-col leading-tight">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-200">
              Painel de acompanhamento
            </span>
            <span className="text-base font-semibold tracking-tight text-white sm:text-lg">
              Monitoramento Iguá
            </span>
          </span>
        </Link>

        <NavLinks />
      </div>
    </header>
  );
}
