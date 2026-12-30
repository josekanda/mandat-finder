import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import ProspectsSync from "@/components/prospects-sync";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
import { mergeProspectSuivi, engagedProspectIds } from "@/lib/prospect-suivi";
import { isPeriodeKey, periodeRange, PERIODE_LABELS } from "@/lib/periode";

export const metadata: Metadata = { title: "Prospects" };

export type ProspectListItem = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  municipalite: string | null;
  score: number | null;
  annee_construction: number | null;
  annees_detention: number | null;
  nb_logements: number | null;
  evaluation_municipale: number | null;
  is_societe: boolean | null;
  statut: string | null;
  latitude: number | null;
  longitude: number | null;
};

const PAGE_SIZE = 50;

type PageProps = {
  searchParams: Promise<{ periode?: string; statut?: string; q?: string; page?: string; scoreMin?: string }>;
};

export default async function ProspectsPage({ searchParams }: PageProps) {
  const { periode, statut, q: qRaw, page: pageRaw, scoreMin: scoreMinRaw } = await searchParams;
  const q = qRaw?.trim() ?? "";
  const scoreMin = scoreMinRaw ? Number.parseInt(scoreMinRaw, 10) : null;
  const page = Math.max(1, Number.parseInt(pageRaw ?? "1", 10) || 1);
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

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function applyFilters(query: any) {
    if (statut === "découvert") {
      if (excludeEngagedIds && excludeEngagedIds.length > 0) {
        query = query.not("id", "in", `(${excludeEngagedIds.join(",")})`);
      }
    } else if (statut) {
      query = query.in("id", statutProspectIds ?? []);
    }
    if (zoneFilters) query = query.or(zoneFilters.orFilter);
    if (periode && isPeriodeKey(periode)) {
      const range = periodeRange(periode);
      if (range.gte != null) query = query.gte("annee_construction", range.gte);
      if (range.lte != null) query = query.lte("annee_construction", range.lte);
    }
    if (q) query = query.ilike("adresse", `%${q}%`);
    if (scoreMin != null && Number.isFinite(scoreMin)) query = query.gte("score", scoreMin);
    return query;
  }

  const periodeInvalid = Boolean(periode) && !isPeriodeKey(periode ?? "");

  // .in("id", []) sur un tableau vide est rejeté par PostgREST — on court-circuite
  // avant d'exécuter la requête quand aucun prospect n'a ce statut pour l'agence.
  const noResultsPossible = Boolean(statut) && statut !== "découvert" && (statutProspectIds ?? []).length === 0;

  let total = 0;
  let data: ProspectListItem[] = [];

  if (!noResultsPossible) {
    const [countResult, dataResult] = await Promise.all([
      applyFilters(supabase.from("prospects").select("id", { count: "exact", head: true })),
      applyFilters(
        supabase
          .from("prospects")
          .select(
            "id, adresse, code_postal, municipalite, score, annee_construction, annees_detention, nb_logements, evaluation_municipale, is_societe, latitude, longitude"
          )
          .order("score", { ascending: false })
      ).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    ]);

    if (countResult.error || dataResult.error) {
      const error = countResult.error ?? dataResult.error;
      Sentry.captureException(error);
      return (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <h1 className="text-xl font-semibold text-red-400">Prospects</h1>
          <p className="mt-2 text-sm text-red-400/80">Erreur de chargement, réessayer.</p>
          <p className="mt-1 text-xs text-red-400/60">{error?.message}</p>
          <Link
            href="/prospects"
            className="mt-4 inline-block rounded-lg border border-red-500/40 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
          >
            Réessayer
          </Link>
        </div>
      );
    }

    total = countResult.count ?? 0;
    data = (dataResult.data ?? []) as ProspectListItem[];
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const prospectIds = data.map((p) => p.id);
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

  const prospects = mergeProspectSuivi(data, suiviData ?? []);

  const activeFilter = periodeInvalid
    ? `Filtre de période inconnu : ${periode}`
    : periode
    ? `Période : ${PERIODE_LABELS[periode as keyof typeof PERIODE_LABELS]}`
    : statut
    ? `Statut : ${statut}`
    : null;

  function pageUrl(targetPage: number) {
    const params = new URLSearchParams();
    if (periode) params.set("periode", periode);
    if (statut) params.set("statut", statut);
    if (scoreMinRaw) params.set("scoreMin", scoreMinRaw);
    if (q) params.set("q", q);
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return qs ? `/prospects?${qs}` : "/prospects";
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Pipeline commercial</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Prospects</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#777]">
          Explorez la liste, triez les opportunités et visualisez les adresses sur la carte.
        </p>
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <form action="/prospects" method="get" className="flex items-center gap-2">
          {periode && <input type="hidden" name="periode" value={periode} />}
          {statut && <input type="hidden" name="statut" value={statut} />}
          {scoreMinRaw && <input type="hidden" name="scoreMin" value={scoreMinRaw} />}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Rechercher une adresse…"
            className="w-64 rounded-lg border border-[#272727] bg-[#141414] px-3 py-2 text-sm text-[#F0F0F0] placeholder:text-[#555] focus:border-[#C9A84C] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg border border-[#272727] px-3 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
          >
            Rechercher
          </button>
        </form>

        {activeFilter && (
          <>
            <span className="rounded-full border border-[#C9A84C]/40 bg-[#C9A84C]/10 px-3 py-1 text-sm font-medium text-[#C9A84C]">
              {activeFilter}
            </span>
            <Link
              href="/prospects"
              className="text-sm text-[#777] underline underline-offset-2 hover:text-[#C9A84C]"
            >
              Effacer le filtre
            </Link>
          </>
        )}

        <span className="text-sm text-[#777]">
          {total.toLocaleString("fr-CA")} résultat{total > 1 ? "s" : ""}
        </span>
      </section>

      <section>
        <ProspectsSync prospects={prospects} />
      </section>

      {totalPages > 1 && (
        <section className="flex items-center justify-center gap-4 pb-6 text-sm">
          <Link
            href={pageUrl(Math.max(1, page - 1))}
            aria-disabled={page <= 1}
            className={`rounded-lg border border-[#272727] px-3 py-2 ${
              page <= 1 ? "pointer-events-none text-[#444]" : "text-[#777] hover:border-[#C9A84C] hover:text-[#C9A84C]"
            }`}
          >
            ← Précédent
          </Link>
          <span className="text-[#777]">
            Page {page} / {totalPages}
          </span>
          <Link
            href={pageUrl(Math.min(totalPages, page + 1))}
            aria-disabled={page >= totalPages}
            className={`rounded-lg border border-[#272727] px-3 py-2 ${
              page >= totalPages ? "pointer-events-none text-[#444]" : "text-[#777] hover:border-[#C9A84C] hover:text-[#C9A84C]"
            }`}
          >
            Suivant →
          </Link>
        </section>
      )}
    </div>
  );
}
