import type { Metadata } from "next";

import { MetasDashboard } from "@/components/MetasDashboard";

export const metadata: Metadata = {
  title: "Metas ISP",
  description:
    "Acompanhamento das Metas ISP (Índice de Satisfação) da DESO em 2026: ISP global, por regional, evolução mensal, distribuição por faixa, ranking de desvios, heatmap e tabela dos 152 itens com a meta de 98%.",
};

export default function MetasPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <MetasDashboard />
    </div>
  );
}
