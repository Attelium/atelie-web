import { http } from "./http";
import { isDemo } from "./mode";
import { latency } from "./mock/db";
import type { Business, LoginInput, LoginResponse, Session } from "./types";

const DEMO_BUSINESS: Business = { id: "demo", name: "Studio Bella" };
const demoUser = (name = "Ana Paula") => ({ id: "demo-user", businessId: "demo", name, role: "owner" as const, email: "demo@atelie.app" });

export const authApi = {
  /** POST /api/auth/login */
  async login(input: LoginInput): Promise<LoginResponse> {
    if (isDemo()) {
      await latency(600, 1100);
      return { token: "demo-token", user: demoUser(), business: DEMO_BUSINESS };
    }
    return http<LoginResponse>("/api/auth/login", { method: "POST", body: input, auth: false });
  },

  /** GET /api/auth/me — confere o token e recarrega usuário + empresa. */
  async me(): Promise<Omit<Session, "token">> {
    if (isDemo()) return { user: demoUser(), business: DEMO_BUSINESS };
    return http("/api/auth/me");
  },

  /** PUT /api/business — renomeia a empresa (owner/admin). */
  async updateBusiness(name: string): Promise<Business> {
    if (isDemo()) return { id: "demo", name };
    return http<Business>("/api/business", { method: "PUT", body: { name } });
  },
};
