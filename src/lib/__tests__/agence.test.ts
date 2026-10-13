// src/lib/__tests__/agence.test.ts
import { describe, it, expect } from "vitest";
import { getCurrentAgenceId } from "../agence";
import type { SupabaseClient } from "@supabase/supabase-js";

function fakeClient(opts: { userId: string | null; agenceId?: string | null; queryError?: boolean }): SupabaseClient {
  return {
    auth: {
      getUser: async () => ({ data: { user: opts.userId ? { id: opts.userId } : null } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () =>
            opts.queryError
              ? { data: null, error: new Error("boom") }
              : { data: { agence_id: opts.agenceId ?? null }, error: null },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

describe("getCurrentAgenceId", () => {
  it("retourne l'agence_id de l'utilisateur connecté", async () => {
    const client = fakeClient({ userId: "u1", agenceId: "a1" });
    await expect(getCurrentAgenceId(client)).resolves.toBe("a1");
  });

  it("retourne null si personne n'est connecté", async () => {
    const client = fakeClient({ userId: null });
    await expect(getCurrentAgenceId(client)).resolves.toBeNull();
  });

  it("retourne null si la recherche dans users échoue", async () => {
    const client = fakeClient({ userId: "u1", queryError: true });
    await expect(getCurrentAgenceId(client)).resolves.toBeNull();
  });
});
