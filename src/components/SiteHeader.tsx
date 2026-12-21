import Link from "next/link";

import { NavLinks } from "./NavLinks";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-[1200] border-b border-white/10 bg-[#0b3b4d] text-white shadow-lg shadow-slate-900/10">
      <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400" />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/30 transition-colors group-hover:bg-cyan-400/25">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3.2c3.2 3.7 6 6.9 6 10.3a6 6 0 0 1-12 0c0-3.4 2.8-6.6 6-10.3Z" />
              <path d="M8.6 14.3c.6 1.3 1.8 2.1 3.4 2.1 1.5 0 2.6-.6 3.3-1.7" />
            </svg>
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-cyan-200">
              DESO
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
