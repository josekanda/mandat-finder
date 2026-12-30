import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import DashboardCharts, { type PeriodeBar, type StatutBar } from "@/components/dashboard-charts";
import { getZoneFilters } from "@/lib/zones";
import { getCurrentAgenceId } from "@/lib/agence";
import { mergeProspectSuivi, groupIdsByEngagedStatut, formatStatut } from "@/lib/prospect-suivi";
import { PERIODE_BUCKETS, PERIODE_LABELS, periodeRange } from "@/lib/periode";
import { formatAdresse, formatCodePostal } from "@/lib/display-format";

export const metadata: Metadata = { title: "Tableau de bord" };

function formatNumber(value: number) {
  return new Intl.NumberFormat("fr-CA").format(value);
}

type ProspectRow = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  score: number | null;
  annee_construction: number | null;
};

function scoreBadge(score: number | null) {
  const s = score ?? 0;
  if (s >= 80) return "bg-[#C9A84C]/20 text-[#C9A84C] border border-[#C9A84C]/30";
  if (s >= 70) return "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25";
  return "bg-[#1C1C1C] text-[#777] border border-[#272727]";
}

// Compte exact de propriétés correspondant au filtre de zone + un filtre additionnel,
// sans jamais passer par un échantillon plafonné (P0-2 de l'audit : les KPI et le
// graphique doivent refléter le total réel, pas un sous-ensemble de 500 lignes).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function countProspects(supabase: SupabaseClient, zoneFilter: string | null, refine?: (q: any) => any) {
  let q = supabase.from("prospects").select("id", { count: "exact", head: true });
  if (zoneFilter) q = q.or(zoneFilter);
  if (refine) q = refine(q);
  const { count, error } = await q;
  if (error) {
    Sentry.captureException(error);
    return { count: 0, error };
  }
  return { count: count ?? 0, error: null as null | Error };
}

async function countProspectsByIds(supabase: SupabaseClient, zoneFilter: string | null, ids: string[]) {
  if (ids.length === 0) return { count: 0, error: null as null | Error };
  return countProspects(supabase, zoneFilter, (q) => q.in("id", ids));
}

export default async function DashboardPage() {
  const agenceId = await getCurrentAgenceId(await createClient());
  if (!agenceId) redirect("/login");
  const supabase = createServiceClient();
  const zoneFilters = await getZoneFilters(agenceId);
  const zoneFilter = zoneFilters?.orFilter ?? null;
  const fsaPrefixes = zoneFilters?.fsaPrefixes ?? null;
  const zoneActive = zoneFilters !== null;

  const { data: suiviRows, error: suiviError } = await supabase
    .from("agence_prospect_suivi")
    .select("prospect_id, statut")
    .eq("agence_id", agenceId);

  if (suiviError) {
    console.error("Erreur lors du chargement du suivi des prospects:", suiviError);
    Sentry.captureException(suiviError);
  }

  const byStatut = groupIdsByEngagedStatut(suiviRows ?? []);

  const periodeCounts = await Promise.all(
    PERIODE_BUCKETS.map(({ key }) => {
      const range = periodeRange(key);
      return countProspects(supabase, zoneFilter, (q) => {
        let query = q;
        if (range.gte != null) query = query.gte("annee_construction", range.gte);
        if (range.lte != null) query = query.lte("annee_construction", range.lte);
        return query;
      });
    })
  );
  const anneeInconnueCount = await countProspects(supabase, zoneFilter, (q) => q.is("annee_construction", null));

  // "Jamais contacté" = exclure les prospects déjà engagés (même logique que
  // prospects/page.tsx pour le statut "découvert", qui n'existe jamais en base).
  const allEngagedIds = [...byStatut["contacté"], ...byStatut["rdv"], ...byStatut["mandat signé"]];
  function excludeEngaged<T>(q: T) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return allEngagedIds.length > 0 ? (q as any).not("id", "in", `(${allEngagedIds.join(",")})`) : q;
  }

  const [
    totalResult, hotResult, pre1960Result, contactedResult, rdvResult, signeResult,
    hotDecouvertResult, pre1960DecouvertResult, topResult,
  ] =
    await Promise.all([
      countProspects(supabase, zoneFilter),
      countProspects(supabase, zoneFilter, (q) => q.gte("score", 70)),
      countProspects(supabase, zoneFilter, (q) => q.lte("annee_construction", 1960)),
      countProspectsByIds(supabase, zoneFilter, byStatut["contacté"]),
      countProspectsByIds(supabase, zoneFilter, byStatut["rdv"]),
      countProspectsByIds(supabase, zoneFilter, byStatut["mandat signé"]),
      countProspects(supabase, zoneFilter, (q) => excludeEngaged(q.gte("score", 70))),
      countProspects(supabase, zoneFilter, (q) => excludeEngaged(q.lte("annee_construction", 1960))),
      (async () => {
        let q = supabase
          .from("prospects")
          .select("id, adresse, code_postal, score, annee_construction")
          .order("score", { ascending: false })
          .limit(5);
        if (zoneFilter) q = q.or(zoneFilter);
        return q;
      })(),
    ]);

  if (topResult.error) {
    Sentry.captureException(topResult.error);
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h1 className="text-xl font-semibold text-red-400">Tableau de bord</h1>
        <p className="mt-2 text-sm text-red-400/80">Erreur de chargement, réessayer.</p>
        <p className="mt-1 text-xs text-red-400/60">{topResult.error.message}</p>
        <Link
          href="/dashboard"
          className="mt-4 inline-block rounded-lg border border-red-500/40 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
        >
          Réessayer
        </Link>
      </div>
    );
  }

  const totalProspects = totalResult.count;
  const hotProspects = hotResult.count;
  const pre1960 = pre1960Result.count;
  const contactedCount = contactedResult.count + rdvResult.count + signeResult.count;

  const topProspects = mergeProspectSuivi(
    (topResult.data ?? []) as ProspectRow[],
    (suiviRows ?? []).map((s) => ({ prospect_id: s.prospect_id, statut: s.statut }))
  );

  const periodeData: PeriodeBar[] = PERIODE_BUCKETS.map(({ key, color }, i) => ({
    param: key,
    label: PERIODE_LABELS[key],
    color,
    count: periodeCounts[i].count,
  }));
  if (anneeInconnueCount.count > 0) {
    periodeData.push({ param: "", label: "Année inconnue", color: "#9CA3AF", count: anneeInconnueCount.count });
  }

  const decouvertCount = Math.max(0, totalProspects - contactedCount);
  const statutData: StatutBar[] = [
    { statut: "découvert", label: "Découvert", count: decouvertCount },
    { statut: "contacté", label: "Contacté", count: contactedResult.count },
    { statut: "rdv", label: "RDV", count: rdvResult.count },
    { statut: "mandat signé", label: "Signé", count: signeResult.count },
  ];

  return (
    <div className="space-y-8">

      {/* Titre */}
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Vue d&apos;ensemble</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Tableau de bord</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#777]">
          Suis les opportunités prioritaires, les bâtiments pré-1960 et les prospects déjà engagés.
        </p>
      </section>

      {/* Filtre zone actif */}
      {zoneActive && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
          <p className="min-w-0 flex-1 break-words text-sm text-emerald-400">
            Filtré par zones actives : <span className="font-semibold">{fsaPrefixes!.join(", ")}</span>
          </p>
          <Link href="/zones" className="shrink-0 text-xs text-emerald-400/70 underline underline-offset-2">
            Gérer les zones
          </Link>
        </div>
      )}

      {/* KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Propriétés visibles",  value: formatNumber(totalProspects), sub: "Correspondant à vos zones" },
          { label: "Prospects ≥ 70 pts",   value: formatNumber(hotProspects),   sub: "Score fort", gold: true },
          { label: "Bâtiments pré-1960",   value: formatNumber(pre1960),        sub: "Signal pré-1960 (voir grille de score)" },
          { label: "Déjà engagés",         value: formatNumber(contactedCount), sub: "Contactés, RDV ou signé" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-2xl border p-5 shadow-sm ${kpi.gold ? "border-[#C9A84C]/40 bg-[#C9A84C]/10" : "border-[#272727] bg-[#141414]"}`}
          >
            <p className="text-sm text-[#777]">{kpi.label}</p>
            <p className={`mt-3 text-3xl font-bold ${kpi.gold ? "text-[#C9A84C]" : "text-[#F0F0F0]"}`}>
              {kpi.value}
            </p>
            <p className="mt-2 text-xs text-[#555]">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {/* Top prospects + lecture rapide */}
      <section className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="rounded-2xl border border-[#272727] bg-[#141414] shadow-sm">
          <div className="flex items-center justify-between border-b border-[#272727] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#F0F0F0]">Top prospects</h2>
              <p className="mt-1 text-sm text-[#777]">Les opportunités les plus prometteuses</p>
            </div>
            <Link
              href="/prospects"
              className="rounded-lg border border-[#272727] px-3 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
            >
              Voir tout
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-[#0C0C0C] text-left">
                <tr>
                  {["Adresse", "Code postal", "Score", "Construit en", "Pipeline"].map((h) => (
                    <th key={h} className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#555]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {topProspects.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[#555]">
                      Aucun prospect disponible.
                    </td>
                  </tr>
                ) : (
                  topProspects.map((p) => (
                    <tr key={p.id} className="border-t border-[#1C1C1C] hover:bg-[#1A1A1A]">
                      <td className="px-5 py-4">
                        <Link href={`/prospects/${p.id}`} className="font-medium text-[#F0F0F0] hover:text-[#C9A84C]">
                          {p.adresse ? formatAdresse(p.adresse) : "Adresse inconnue"}
                        </Link>
                      </td>
                      <td className="px-5 py-4 text-[#777]">{formatCodePostal(p.code_postal)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${scoreBadge(p.score)}`}>
                          {p.score ?? "—"}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-[#777]">{p.annee_construction ?? "—"}</td>
                      <td className="px-5 py-4 text-[#777]">{formatStatut(p.statut)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#F0F0F0]">À faire aujourd&apos;hui</h2>
          <div className="mt-4 space-y-3 text-sm">
            {[
              {
                title: "Prospects chauds jamais contactés",
                count: hotDecouvertResult.count,
                body: "Score ≥ 70, aucune prise de contact enregistrée — le signal le plus fort.",
                href: "/prospects?statut=découvert&scoreMin=70",
              },
              {
                title: "Bâtiments pré-1960 jamais contactés",
                count: pre1960DecouvertResult.count,
                body: "Détention probable la plus longue, jamais relancés.",
                href: "/prospects?statut=découvert&periode=pre1960",
              },
              {
                title: "RDV en attente de suivi",
                count: rdvResult.count,
                body: "Un rendez-vous a été pris — à faire avancer vers un mandat.",
                href: "/prospects?statut=rdv",
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="block rounded-xl border border-[#272727] bg-[#1C1C1C] p-4 transition hover:border-[#C9A84C]"
              >
                <p className="font-medium text-[#F0F0F0]">
                  <span className="text-[#C9A84C]">{formatNumber(item.count)}</span> — {item.title}
                </p>
                <p className="mt-1 text-[#777]">{item.body}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section>
        <DashboardCharts periodeData={periodeData} statutData={statutData} />
      </section>
    </div>
  );
}
