import { createServiceClient } from "@/lib/supabase/server";

type ZoneFilter = {
  orFilter: string;       // filtre Supabase .or(...)
  fsaPrefixes: string[];  // pour l'affichage dans le badge
};

export type ZoneRow = {
  code_postal: string | null;
  region_administrative: string | null;
  ville: string | null;
};

/**
 * Construit le filtre OR pour un ensemble de zones.
 *
 * Chaque zone doit matcher sur SES PROPRES critères combinés en ET, pas sur
 * n'importe quel critère de n'importe quelle zone en OR à plat : sinon une
 * zone "J8H, Lachute" (region=Laurentides + code_postal=J8H) finit par
 * matcher toute la région Laurentides dès qu'une autre partie du OR contient
 * `region_administrative.eq.Laurentides` (P0-1 de l'audit).
 *
 * Un prospect non géocodé n'a pas de vrai code postal (voir pipeline
 * d'ingestion), donc une zone avec code_postal ne le matchera qu'une fois
 * géocodé — c'est voulu : mieux vaut un zone trop stricte qu'un faux positif.
 */
export function buildZoneFilter(zones: ZoneRow[]): ZoneFilter | null {
  const clauses: string[] = [];
  const fsaPrefixes: string[] = [];

  for (const z of zones) {
    const conds: string[] = [];
    if (z.code_postal) {
      conds.push(`code_postal.ilike.${z.code_postal}%`);
      fsaPrefixes.push(z.code_postal);
    }
    if (z.region_administrative) {
      conds.push(`region_administrative.eq.${z.region_administrative}`);
    }
    if (z.ville) {
      conds.push(`municipalite.eq.${z.ville}`);
    }
    if (conds.length === 0) continue;
    clauses.push(conds.length === 1 ? conds[0] : `and(${conds.join(",")})`);
  }

  if (clauses.length === 0) return null;

  return {
    orFilter: [...new Set(clauses)].join(","),
    fsaPrefixes: [...new Set(fsaPrefixes)],
  };
}

/**
 * Construit le filtre OR pour les zones actives de l'agence donnée.
 * agenceId doit provenir de getCurrentAgenceId() pour l'utilisateur authentifié.
 * Retourne null si l'agence n'a aucune zone active → pas de filtre, tout s'affiche.
 */
export async function getZoneFilters(agenceId: string): Promise<ZoneFilter | null> {
  const supa = createServiceClient();
  const { data } = await supa
    .from("zones")
    .select("code_postal, region_administrative, ville")
    .eq("actif", true)
    .eq("agence_id", agenceId);

  if (!data || data.length === 0) return null;

  return buildZoneFilter(data);
}
