// src/lib/prospect-suivi.ts
export type SuiviRow = {
  prospect_id: string;
  statut: string;
  notes?: string | null;
};

// "découvert" n'est jamais écrit en base pour un prospect jamais touché : c'est
// uniquement la valeur par défaut d'affichage (voir mergeProspectSuivi). Filtrer
// par statut = 'découvert' doit donc exclure les prospects déjà engagés, plutôt
// que chercher une ligne explicite qui n'existe presque jamais (P0-3 de l'audit).
export const ENGAGED_STATUTS = ["contacté", "rdv", "mandat signé"];

export function engagedProspectIds(suivi: SuiviRow[]): string[] {
  return suivi.filter((s) => ENGAGED_STATUTS.includes(s.statut)).map((s) => s.prospect_id);
}

export type EngagedStatut = (typeof ENGAGED_STATUTS)[number];

export function groupIdsByEngagedStatut(suivi: SuiviRow[]): Record<EngagedStatut, string[]> {
  const result: Record<EngagedStatut, string[]> = { "contacté": [], "rdv": [], "mandat signé": [] };
  for (const s of suivi) {
    if (s.statut in result) result[s.statut as EngagedStatut].push(s.prospect_id);
  }
  return result;
}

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
