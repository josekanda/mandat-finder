// src/lib/prospect-suivi.ts
export type SuiviRow = {
  prospect_id: string;
  statut: string;
  notes: string | null;
};

export function mergeProspectSuivi<T extends { id: string }>(
  prospects: T[],
  suivi: SuiviRow[]
): (T & { statut: string; notes: string | null })[] {
  const byId = new Map(suivi.map((s) => [s.prospect_id, s]));
  return prospects.map((p) => {
    const s = byId.get(p.id);
    return { ...p, statut: s?.statut ?? "découvert", notes: s?.notes ?? null };
  });
}
