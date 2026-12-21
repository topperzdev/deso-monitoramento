import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // As páginas que consultam o Supabase usam `export const dynamic = "force-dynamic"`.
  // O Cache Components do Next 16 é incompatível com essa configuração de rota, então
  // ele não é habilitado aqui.
  turbopack: {
    root: path.resolve(process.cwd()),
    rules: {
      // Loader do Tailwind CSS v4 no Turbopack (mesmo gerado pelo create-next-app).
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
