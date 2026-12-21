export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-live="polite">
      <div className="h-3 w-28 animate-pulse rounded-full bg-slate-200" />
      <div className="mt-3 h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
      <div className="mt-2 h-4 w-full max-w-xl animate-pulse rounded bg-slate-200/80" />

      <div className="mt-6 h-20 w-full animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80"
          />
        ))}
      </div>

      <div className="mt-8 h-80 w-full animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />

      <span className="sr-only">Carregando dados do monitoramento…</span>
    </div>
  );
}
