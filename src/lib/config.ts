/** Configuração lida das variáveis de ambiente (veja .env.example). */
export const API_URL = (process.env.API_URL ?? "http://localhost:3333").replace(/\/+$/, "");

/** Quando true, o login aceita qualquer credencial e tudo roda com dados de exemplo. */
export const DEMO_MODE_ENV = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
