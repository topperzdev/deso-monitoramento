import Image from "next/image";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-[#083344] text-cyan-50/80">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 md:grid-cols-[1.5fr_1fr] lg:px-8">
        <div>
          <div className="flex items-center gap-2 text-white">
            <Image
              src="/deso-simbolo.png"
              alt=""
              width={28}
              height={28}
              className="h-7 w-auto"
            />
            <span className="text-sm font-semibold tracking-tight">DESO · Monitoramento Iguá</span>
          </div>
          <p className="mt-3 text-sm font-medium text-cyan-100">
            Dados: RUN Iguá · coleta a cada 5 min
          </p>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-cyan-100/65">
            Os valores são provenientes da fonte pública RUN Iguá (TagoIO) e podem apresentar atrasos,
            lacunas ou inconsistências. Este painel de acompanhamento não substitui os sistemas
            oficiais da DESO.
          </p>
        </div>
        <div className="text-xs leading-relaxed text-cyan-100/60 md:text-right">
          <p className="font-medium text-cyan-100/85">Leitura pública via Supabase</p>
          <p className="mt-1">Macromedidores e pontos de pressão do RUN Iguá</p>
          <p className="mt-1">Horários exibidos em America/Sao_Paulo</p>
        </div>
      </div>
    </footer>
  );
}
