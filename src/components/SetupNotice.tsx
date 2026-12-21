import { truncateText } from "@/lib/format";

interface SetupNoticeProps {
  reason?: "missing-env" | "error";
  detail?: string;
}

const codeClass =
  "rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.82em] text-petrol-800 ring-1 ring-slate-200";

export function SetupNotice({ reason = "missing-env", detail }: SetupNoticeProps) {
  const isError = reason === "error";
  const title = isError ? "Não foi possível carregar os dados" : "Conecte o painel ao Supabase";
  const intro = isError
    ? "As variáveis públicas estão presentes, mas a consulta ao banco falhou. Confira a migration e as chaves configuradas."
    : "Este painel ainda não está configurado neste ambiente. Siga os passos abaixo para ativar a leitura dos dados do RUN Iguá.";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_24px_60px_-36px_rgba(8,51,68,0.35)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-300" />
        <div className="p-6 sm:p-9">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span
              className={[
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1",
                isError
                  ? "bg-amber-50 text-amber-700 ring-amber-200"
                  : "bg-cyan-50 text-petrol-700 ring-cyan-200",
              ].join(" ")}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3.2c3.2 3.7 6 6.9 6 10.3a6 6 0 0 1-12 0c0-3.4 2.8-6.6 6-10.3Z" />
                <path d="M12 11v4" />
                <path d="M12 17.5h.01" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-petrol-600">
                Configuração necessária
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-petrol-900 sm:text-3xl">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">{intro}</p>
            </div>
          </div>

          <ol className="mt-7 space-y-5">
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-petrol-800 text-xs font-bold text-white">
                1
              </span>
              <div className="min-w-0 text-sm leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">Rode a migration no Supabase</p>
                <p className="mt-1">
                  No painel do Supabase, abra o <strong>SQL Editor</strong> e execute o arquivo{" "}
                  <code className={codeClass}>supabase/migrations/20261221000000_init.sql</code>.
                  Ele cria as tabelas, a leitura pública (RLS) e os grants do robô.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-petrol-800 text-xs font-bold text-white">
                2
              </span>
              <div className="min-w-0 text-sm leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">Configure as variáveis públicas do app</p>
                <p className="mt-1">
                  Copie <code className={codeClass}>.env.example</code> para{" "}
                  <code className={codeClass}>.env.local</code> e preencha{" "}
                  <code className={codeClass}>NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
                  <code className={codeClass}>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (Publishable key ou
                  anon key). Nunca use a Secret key no app.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-petrol-800 text-xs font-bold text-white">
                3
              </span>
              <div className="min-w-0 text-sm leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">Ative a coleta dos dados</p>
                <p className="mt-1">
                  Cadastre os secrets <code className={codeClass}>SUPABASE_URL</code> e{" "}
                  <code className={codeClass}>SUPABASE_SERVICE_ROLE_KEY</code> no GitHub
                  (Settings → Secrets and variables → Actions) e execute o workflow{" "}
                  <strong>Ingest Iguá → Supabase</strong> na aba Actions. Para testar localmente, rode{" "}
                  <code className={codeClass}>node scripts/ingest.mjs</code>.
                </p>
              </div>
            </li>
          </ol>

          {detail ? (
            <details className="mt-7 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-600">
              <summary className="cursor-pointer select-none font-semibold text-slate-700">
                Detalhe técnico
              </summary>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-slate-600">
                {truncateText(detail, 600)}
              </pre>
            </details>
          ) : null}

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            O passo a passo completo (incluindo GitHub Actions, Vercel e metas) está no{" "}
            <code className={codeClass}>README.md</code> do repositório.
          </p>
        </div>
      </section>
    </div>
  );
}
