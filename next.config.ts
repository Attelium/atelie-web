import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // API_URL não tem o prefixo NEXT_PUBLIC_: este "env" é que leva o valor para o navegador (fixado no build).
  // Aceita o nome antigo para não quebrar ambientes que ainda usam NEXT_PUBLIC_API_URL.
  env: {
    API_URL: process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
