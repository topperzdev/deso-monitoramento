import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
      <span className="font-mono text-xs font-semibold uppercase tracking-[0.24em] text-petrol-600">
        Erro 404
      </span>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-petrol-900 sm:text-4xl">
        Não encontramos esta página
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base">
        O endereço pode estar incorreto ou o medidor ainda não foi coletado no banco. Volte para a
        visão geral, veja os pontos no mapa ou consulte os pontos de pressão.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-petrol-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-petrol-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" />
            <path d="m11 18-6-6 6-6" />
          </svg>
          Visão geral
        </Link>
        <Link
          href="/mapa"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
        >
          Mapa
        </Link>
        <Link
          href="/pressao"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-cyan-300 hover:text-petrol-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petrol-600"
        >
          Pressão
        </Link>
      </div>
    </div>
  );
}
