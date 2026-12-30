import Link from "next/link";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import ProspectsSync from "@/components/prospects-sync";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
import { mergeProspectSuivi, engagedProspectIds } from "@/lib/prospect-suivi";
import { isPeriodeKey, periodeRange, PERIODE_LABELS } from "@/lib/periode";

export type ProspectListItem = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  score: number | null;
  annee_construction: number | null;
  statut: string | null;
  latitude: number | null;
  longitude: number | null;
};

type PageProps = {
  searchParams: Promise<{ periode?: string; statut?: string }>;
};

export default async function ProspectsPage({ searchParams }: PageProps) {
  const { periode, statut } = await searchParams;
  const agenceId = await getCurrentAgenceId(await createClient());
  if (!agenceId) redirect("/login");
  const supabase = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);

  // Le statut vient du suivi par agence, plus d'une colonne directe sur prospects.
  // "découvert" n'est jamais écrit en base pour un prospect jamais touché (voir
  // prospect-suivi.ts) : on exclut donc les prospects déjà engagés plutôt que de
  // chercher une ligne explicite statut='découvert', qui n'existe presque jamais.
  let statutProspectIds: string[] | null = null;
  let excludeEngagedIds: string[] | null = null;

  if (statut === "découvert") {
    const { data: tracked, error: trackedError } = await supabase
      .from("agence_prospect_suivi")
      .select("prospect_id, statut")
      .eq("agence_id", agenceId);

    if (trackedError) console.error("Erreur lors du chargement du suivi des prospects:", trackedError);
    excludeEngagedIds = engagedProspectIds(tracked ?? []);
  } else if (statut) {
    const { data: matches, error: matchesError } = await supabase
      .from("agence_prospect_suivi")
      .select("prospect_id")
      .eq("agence_id", agenceId)
      .eq("statut", statut);

    if (matchesError) console.error("Erreur lors du chargement du suivi des prospects:", matchesError);
    statutProspectIds = (matches ?? []).map((m) => m.prospect_id);
  }

  let query = supabase
    .from("prospects")
    .select("id, adresse, code_postal, score, annee_construction, latitude, longitude")
    .order("score", { ascending: false })
    .limit(500);

  if (statut === "découvert") {
    if (excludeEngagedIds && excludeEngagedIds.length > 0) {
      query = query.not("id", "in", `(${excludeEngagedIds.join(",")})`);
    }
  } else if (statut) {
    query = query.in("id", statutProspectIds ?? []);
  }

  if (zoneFilters) query = query.or(zoneFilters.orFilter);

  const periodeInvalid = Boolean(periode) && !isPeriodeKey(periode ?? "");
  if (periode && isPeriodeKey(periode)) {
    const range = periodeRange(periode);
    if (range.gte != null) query = query.gte("annee_construction", range.gte);
    if (range.lte != null) query = query.lte("annee_construction", range.lte);
  }

  // .in("id", []) sur un tableau vide est rejeté par PostgREST — on court-circuite
  // avant d'exécuter la requête quand aucun prospect n'a ce statut pour l'agence.
  const { data, error } = statut && statut !== "découvert" && (statutProspectIds ?? []).length === 0
    ? { data: [], error: null }
    : await query;

  if (error) {
    Sentry.captureException(error);
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h1 className="text-xl font-semibold text-red-400">Prospects</h1>
        <p className="mt-2 text-sm text-red-400/80">Erreur de chargement, réessayer.</p>
        <p className="mt-1 text-xs text-red-400/60">{error.message}</p>
        <Link
          href="/prospects"
          className="mt-4 inline-block rounded-lg border border-red-500/40 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
        >
          Réessayer
        </Link>
      </div>
    );
  }

  const prospectIds = (data ?? []).map((p) => p.id);
  const { data: suiviData, error: suiviError } = prospectIds.length
    ? await supabase
        .from("agence_prospect_suivi")
        .select("prospect_id, statut, notes")
        .eq("agence_id", agenceId)
        .in("prospect_id", prospectIds)
    : { data: [], error: null };

  // Fail-open : on affiche les prospects avec le statut par défaut, mais l'erreur
  // reste visible dans les logs serveur et dans Sentry.
  if (suiviError) {
    console.error("Erreur lors du chargement du suivi des prospects:", suiviError);
    Sentry.captureException(suiviError);
  }

  const prospects = mergeProspectSuivi((data ?? []) as Omit<ProspectListItem, "statut" | "notes">[], suiviData ?? []);

  const activeFilter = periodeInvalid
    ? `Filtre de période inconnu : ${periode}`
    : periode
    ? `Période : ${PERIODE_LABELS[periode as keyof typeof PERIODE_LABELS]}`
    : statut
    ? `Statut : ${statut}`
    : null;

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Pipeline commercial</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Prospects</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#777]">
          Explore la liste, trie les opportunités et visualise les adresses sur la carte.
        </p>
      </section>

      {activeFilter && (
        <div className="flex items-center gap-3">
          <span className="rounded-full border border-[#C9A84C]/40 bg-[#C9A84C]/10 px-3 py-1 text-sm font-medium text-[#C9A84C]">
            {activeFilter}
          </span>
          <Link
            href="/prospects"
            className="text-sm text-[#777] underline underline-offset-2 hover:text-[#C9A84C]"
          >
            Effacer le filtre
          </Link>
          <span className="text-sm text-[#555]">
            {prospects.length} résultat{prospects.length > 1 ? "s" : ""}
          </span>
        </div>
      )}

      <section>
        <ProspectsSync prospects={prospects} />
      </section>
    </div>
  );
}
