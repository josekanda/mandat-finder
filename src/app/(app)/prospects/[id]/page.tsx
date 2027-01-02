import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed } from "@/lib/subscription";
import { mergeProspectSuivi } from "@/lib/prospect-suivi";
import ProspectStatusSelect from "@/components/prospect-status-select";
import ProspectMap from "@/components/prospect-map";
import GeocodeButton from "@/components/geocode-button";
import CopyButton from "@/components/copy-button";
import ProspectSocieteForm, { type ProprietaireSociete } from "@/components/prospect-societe-form";
import { scoreBreakdown } from "@/lib/score-breakdown";
import { formatAdresse, formatCodePostal, toSentenceCase } from "@/lib/display-format";
import { formatStatut } from "@/lib/prospect-suivi";
import { ROLE_EVALUATION_URLS } from "@/lib/role-evaluation-urls";
import { validateProprietaireInput, type ProprietaireFormState } from "@/lib/proprietaire-societe";

type ProspectDetail = {
  id: string;
  adresse: string | null;
  code_postal: string | null;
  municipalite: string | null;
  region_administrative: string | null;
  mrc: string | null;
  score: number | null;
  annee_construction: number | null;
  annees_detention: number | null;
  evaluation_municipale: number | null;
  type_immeuble: string | null;
  nb_logements: number | null;
  is_societe: boolean | null;
  statut: string | null;
  notes: string | null;
  source: string | null;
  type_bien: string | null;
  matricule: string | null;
  latitude: number | null;
  longitude: number | null;
};

type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> };

export async function generateMetadata({ params }: Pick<PageProps, "params">): Promise<Metadata> {
  const { id } = await params;
  const supabase = createServiceClient();
  const { data } = await supabase.from("prospects").select("adresse").eq("id", id).maybeSingle();
  return { title: data?.adresse ? formatAdresse(data.adresse) : "Fiche prospect" };
}

const ERROR_MESSAGES: Record<string, string> = {
  update_failed: "Impossible de mettre à jour le statut.",
  notes_failed: "Impossible d'enregistrer les notes.",
  subscription_inactive: "Votre abonnement n'est plus actif. Mettez à jour votre moyen de paiement pour continuer.",
  ne_pas_contacter: "Ce prospect est marqué « Ne pas contacter ». Impossible de passer à Contacté ou RDV.",
};

function googleMapsUrl(p: Pick<ProspectDetail, "latitude" | "longitude" | "adresse" | "municipalite" | "code_postal">) {
  const query =
    p.latitude != null && p.longitude != null
      ? `${p.latitude},${p.longitude}`
      : [p.adresse, p.municipalite, p.code_postal].filter(Boolean).join(", ");
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function scoreBadge(score: number | null) {
  const s = score ?? 0;
  if (s >= 80) return "border-[#C9A84C]/40 bg-[#C9A84C]/15 text-[#C9A84C]";
  if (s >= 70) return "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
  return "border-[#272727] bg-[#1C1C1C] text-[#777]";
}

async function updateProspectStatus(formData: FormData) {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");
  const nextStatus = String(formData.get("statut") ?? "");
  const allowed    = ["découvert", "contacté", "rdv", "mandat signé"];
  if (!prospectId || !allowed.includes(nextStatus)) return;

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect(`/prospects/${prospectId}?error=subscription_inactive`);
  }

  if (["contacté", "rdv"].includes(nextStatus)) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: proprietaire } = await supabase
        .from("prospect_proprietaires")
        .select("ne_pas_contacter")
        .eq("prospect_id", prospectId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (proprietaire?.ne_pas_contacter) {
        redirect(`/prospects/${prospectId}?error=ne_pas_contacter`);
      }
    }
  }

  const { error } = await supabase
    .from("agence_prospect_suivi")
    .upsert(
      { agence_id: agenceId, prospect_id: prospectId, statut: nextStatus, updated_at: new Date().toISOString() },
      { onConflict: "agence_id,prospect_id" }
    );
  if (error) redirect(`/prospects/${prospectId}?error=update_failed`);
  revalidatePath("/dashboard");
  revalidatePath("/prospects");
  revalidatePath(`/prospects/${prospectId}`);
}

async function updateProspectNotes(formData: FormData) {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");
  const notes      = String(formData.get("notes") ?? "");
  if (!prospectId) return;

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect(`/prospects/${prospectId}?error=subscription_inactive`);
  }

  const { error } = await supabase
    .from("agence_prospect_suivi")
    .upsert(
      { agence_id: agenceId, prospect_id: prospectId, notes, updated_at: new Date().toISOString() },
      { onConflict: "agence_id,prospect_id" }
    );
  if (error) redirect(`/prospects/${prospectId}?error=notes_failed`);
  revalidatePath(`/prospects/${prospectId}`);
}

async function upsertProprietaireSociete(
  _prevState: ProprietaireFormState,
  formData: FormData
): Promise<ProprietaireFormState> {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");

  const validation = validateProprietaireInput({
    nomSociete: String(formData.get("nomSociete") ?? ""),
    adressePostale: String(formData.get("adressePostale") ?? ""),
    neq: String(formData.get("neq") ?? ""),
    source: String(formData.get("source") ?? ""),
    dateConsultation: String(formData.get("dateConsultation") ?? ""),
    nePasContacter: formData.get("nePasContacter") === "on",
  });

  if (!prospectId) {
    return { status: "error", message: "Requête invalide.", values: validation.values };
  }
  if (!validation.valid) {
    return { status: "error", message: validation.message, neqError: validation.neqError, values: validation.values };
  }

  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) {
    return { status: "error", message: "Session expirée. Rechargez la page.", values: validation.values };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Session expirée. Rechargez la page.", values: validation.values };
  }

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect(`/prospects/${prospectId}?error=subscription_inactive`);
  }

  const { error } = await supabase.from("prospect_proprietaires").upsert(
    {
      prospect_id: prospectId,
      user_id: user.id,
      nom_societe: validation.values.nomSociete,
      adresse_postale: validation.values.adressePostale || null,
      neq: validation.values.neq || null,
      source: validation.values.source,
      date_consultation: validation.values.dateConsultation,
      ne_pas_contacter: validation.values.nePasContacter,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "prospect_id,user_id" }
  );
  if (error) {
    return { status: "error", message: "Impossible d'enregistrer les informations de la société.", values: validation.values };
  }

  revalidatePath(`/prospects/${prospectId}`);
  return { status: "success", message: "Enregistré" };
}

async function deleteProprietaireSociete(formData: FormData) {
  "use server";
  const prospectId = String(formData.get("prospectId") ?? "");
  if (!prospectId) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase.from("prospect_proprietaires").delete().eq("prospect_id", prospectId).eq("user_id", user.id);
  revalidatePath(`/prospects/${prospectId}`);
}

export default async function ProspectDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { error: errorCode } = await searchParams;
  const supabaseUser = await createClient();
  const agenceId = await getCurrentAgenceId(supabaseUser);
  if (!agenceId) redirect("/login");

  const {
    data: { user },
  } = await supabaseUser.auth.getUser();

  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from("prospects")
    .select(`id, adresse, code_postal, municipalite, region_administrative, mrc, score,
             annee_construction, annees_detention, evaluation_municipale, type_immeuble,
             nb_logements, is_societe, source, type_bien, matricule, latitude, longitude`)
    .eq("id", id)
    .single();

  if (error) notFound();

  const { data: suiviRow } = await supabase
    .from("agence_prospect_suivi")
    .select("prospect_id, statut, notes")
    .eq("agence_id", agenceId)
    .eq("prospect_id", id)
    .maybeSingle();

  const [p] = mergeProspectSuivi([data as Omit<ProspectDetail, "statut" | "notes">], suiviRow ? [suiviRow] : []);

  let proprietaire: ProprietaireSociete | null = null;
  if (p.is_societe && user) {
    const { data: proprietaireRow } = await supabase
      .from("prospect_proprietaires")
      .select("nom_societe, adresse_postale, neq, source, date_consultation, ne_pas_contacter")
      .eq("prospect_id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    proprietaire = proprietaireRow as ProprietaireSociete | null;
  }

  const roleUrl = p.municipalite ? ROLE_EVALUATION_URLS[p.municipalite] : undefined;

  const timeline = [
    { label: "Prospect détecté",      value: "Ligne créée dans la base",          done: true },
    { label: "Analyse du potentiel",  value: `Score actuel : ${p.score ?? "—"}`,   done: (p.score ?? 0) > 0 },
    { label: "Premier contact",       value: p.statut === "découvert" ? "À lancer" : "Engagé",
      done: ["contacté", "rdv", "mandat signé"].includes((p.statut ?? "").toLowerCase()) },
    { label: "Avancement commercial", value: formatStatut(p.statut),
      done: ["rdv", "mandat signé"].includes((p.statut ?? "").toLowerCase()) },
  ];

  return (
    <div className="space-y-6">

      {/* Breadcrumb + badges */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/prospects"
          className="rounded-lg border border-[#272727] px-3 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
        >
          ← Retour à la liste
        </Link>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-medium ${scoreBadge(p.score)}`}>
          Score {p.score ?? "—"}
        </span>
        {p.annee_construction && (
          <span className="rounded-full border border-[#272727] bg-[#1C1C1C] px-2.5 py-1 text-xs font-medium text-[#777]">
            Construit en {p.annee_construction}
          </span>
        )}
      </div>

      {errorCode && ERROR_MESSAGES[errorCode] && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
          {ERROR_MESSAGES[errorCode]}
        </div>
      )}

      {proprietaire?.ne_pas_contacter && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          Ne pas contacter — le passage aux statuts Contacté et RDV est bloqué pour ce prospect.
        </div>
      )}

      {/* En-tête */}
      <section className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Fiche prospect</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">
              {p.adresse ? formatAdresse(p.adresse) : "Adresse inconnue"}
            </h1>
            <p className="mt-2 text-sm text-[#777]">
              {formatCodePostal(p.code_postal)} · {p.type_bien ?? "—"} · Source : {p.source ?? "—"}
            </p>
          </div>
          {googleMapsUrl(p) && (
            <a
              href={googleMapsUrl(p)!}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg border border-[#272727] px-3 py-2 text-sm font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
            >
              Ouvrir dans Google Maps ↗
            </a>
          )}
        </div>
      </section>

      {/* Carte GPS */}
      {p.latitude != null && p.longitude != null && (
        <section className="rounded-2xl border border-[#272727] bg-[#141414] p-4 shadow-sm">
          <p className="mb-3 text-sm font-medium text-[#777]">
            Localisation · {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
          </p>
          <ProspectMap latitude={p.latitude} longitude={p.longitude} adresse={p.adresse} />
        </section>
      )}

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-6">

          {/* Couche 1 — Géographique */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Couche 1 · Géographique</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Municipalité</p>
                <p className="mt-1 font-semibold text-[#F0F0F0]">{p.municipalite ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Code postal</p>
                <div className="mt-1 flex items-center gap-2 flex-wrap font-semibold text-[#F0F0F0]">
                  {p.latitude != null ? (
                    <span>{formatCodePostal(p.code_postal)}</span>
                  ) : (
                    <>
                      <span className="text-sm italic text-[#777]">Non géocodé</span>
                      <GeocodeButton prospectId={p.id} />
                    </>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Région administrative</p>
                <p className="mt-1 font-semibold text-[#F0F0F0]">{p.region_administrative ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">MRC</p>
                <p className="mt-1 font-semibold text-[#F0F0F0]">{p.mrc ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Matricule (rôle d&apos;évaluation)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F0F0F0]">{p.matricule ?? "—"}</p>
                {p.matricule && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <CopyButton text={p.matricule} label="Copier le matricule" />
                    {roleUrl ? (
                      <a
                        href={roleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#777] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
                      >
                        Ouvrir le rôle ↗
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="cursor-not-allowed rounded-lg border border-[#272727] px-3 py-1.5 text-xs font-medium text-[#555]"
                      >
                        Lien non disponible
                      </button>
                    )}
                  </div>
                )}
                {roleUrl && (
                  <p className="mt-2 text-xs text-[#555]">
                    Vérifiez les conditions d&apos;utilisation du site. Un compte professionnel peut être requis.
                  </p>
                )}
              </div>
              {p.latitude != null && (
                <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4 sm:col-span-2">
                  <p className="text-sm text-[#777]">Coordonnées GPS</p>
                  <p className="mt-1 font-mono text-sm text-[#F0F0F0]">
                    {p.latitude.toFixed(5)}, {p.longitude?.toFixed(5)}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Couche 2 — Foncière */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Couche 2 · Foncière</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Type d&apos;immeuble</p>
                <p className="mt-1 font-semibold text-[#F0F0F0]">{p.type_immeuble ? toSentenceCase(p.type_immeuble) : "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Nombre de logements</p>
                <p className="mt-1 text-2xl font-semibold text-[#F0F0F0]">{p.nb_logements ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Année de construction</p>
                <p className="mt-1 text-2xl font-semibold text-[#F0F0F0]">{p.annee_construction ?? "—"}</p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Évaluation municipale</p>
                <p className={`mt-1 text-xl font-semibold ${(p.evaluation_municipale ?? 0) >= 500_000 ? "text-[#C9A84C]" : "text-[#F0F0F0]"}`}>
                  {p.evaluation_municipale
                    ? new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(p.evaluation_municipale)
                    : "—"}
                </p>
                {(p.evaluation_municipale ?? 0) >= 500_000 && (
                  <p className="mt-1 text-xs text-[#C9A84C]">Deal &gt; 500k$ — commission élevée</p>
                )}
              </div>
            </div>
          </div>

          {/* Couche 3 — Signaux */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Couche 3 · Signaux</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4 sm:col-span-2">
                <p className="text-sm text-[#777]">Score global</p>
                <p className="mt-1 text-3xl font-bold text-[#C9A84C]">
                  {p.score ?? "—"}<span className="text-base font-normal text-[#555]"> /100</span>
                </p>
                {(() => {
                  const b = scoreBreakdown(p);
                  const rows: Array<[string, number, number]> = [
                    ["Durée de détention", b.detention, 40],
                    ["Âge du bâtiment (vs secteur)", b.age, 20],
                    ["2 à 6 logements", b.logements, 15],
                    ["Évaluation municipale", b.evaluation, 15],
                    ["Propriétaire société", b.societe, 10],
                  ];
                  return (
                    <ul className="mt-3 space-y-1.5 text-xs text-[#777]">
                      {rows.map(([label, pts, max]) => (
                        <li key={label} className="flex items-center justify-between gap-3">
                          <span>{label}</span>
                          <span className={pts > 0 ? "font-medium text-[#F0F0F0]" : ""}>
                            {pts} / {max}
                          </span>
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Durée de détention</p>
                <p className={`mt-1 text-2xl font-semibold ${(p.annees_detention ?? 0) > 15 ? "text-emerald-400" : "text-[#F0F0F0]"}`}>
                  {p.annees_detention != null ? `${Math.round(p.annees_detention)} ans` : "—"}
                </p>
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Évaluation municipale</p>
                <p className={`mt-1 text-2xl font-semibold ${(p.evaluation_municipale ?? 0) >= 500_000 ? "text-[#C9A84C]" : "text-[#F0F0F0]"}`}>
                  {p.evaluation_municipale != null
                    ? new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(p.evaluation_municipale)
                    : "—"}
                </p>
                {(p.evaluation_municipale ?? 0) >= 500_000 && (
                  <p className="mt-1 text-xs text-[#C9A84C]">Deal &gt; 500k$ — commission élevée</p>
                )}
              </div>
              <div className="rounded-xl border border-[#272727] bg-[#1C1C1C] p-4">
                <p className="text-sm text-[#777]">Type de propriétaire</p>
                <p className="mt-1 font-semibold text-[#F0F0F0]">
                  {p.is_societe ? "Société (personne morale)" : "Personne physique"}
                </p>
                {p.is_societe && (
                  <a
                    href="https://www.registreentreprises.gouv.qc.ca/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs text-[#C9A84C] underline underline-offset-2"
                  >
                    Vérifier au Registre des entreprises du Québec (REQ) ↗
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Propriétaire (société) */}
          {p.is_societe && (
            <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
              <h2 className="text-base font-semibold text-[#F0F0F0]">Propriétaire (société)</h2>
              <p className="mt-2 text-sm text-[#777]">
                Notez ici le nom et l&apos;adresse de la société une fois consultés sur le rôle d&apos;évaluation. Ces informations
                sont privées à votre compte.
              </p>
              <div className="mt-4">
                <ProspectSocieteForm
                  prospectId={p.id}
                  proprietaire={proprietaire}
                  saveAction={upsertProprietaireSociete}
                  deleteAction={deleteProprietaireSociete}
                />
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#F0F0F0]">Notes</h2>
            <form action={updateProspectNotes} className="mt-4 space-y-3">
              <input type="hidden" name="prospectId" value={p.id} />
              <textarea
                name="notes"
                defaultValue={p.notes ?? ""}
                rows={5}
                placeholder="Commentaires commerciaux, objections, contexte, historique des échanges…"
                className="w-full resize-none rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none transition placeholder:text-[#555] focus:border-[#C9A84C]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#C9A84C] px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#E5C97A]"
              >
                Enregistrer
              </button>
            </form>
          </div>
        </div>

        <div className="space-y-6">
          {/* Pipeline */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#F0F0F0]">Pipeline</h2>
            <p className="mt-2 text-sm text-[#777]">Faites évoluer le prospect dans le tunnel commercial.</p>
            <div className="mt-4">
              <ProspectStatusSelect
                prospectId={p.id}
                currentStatus={p.statut ?? "découvert"}
                action={updateProspectStatus}
              />
            </div>
            <p className="mt-4 text-xs text-[#777]">
              Rappel : toute prise de contact doit respecter le code de déontologie de l&apos;
              <a
                href="https://www.oaciq.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-[#C9A84C]"
              >
                OACIQ ↗
              </a>
              .
            </p>
          </div>

          {/* Timeline */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#F0F0F0]">Timeline</h2>
            <ol className="mt-4 space-y-4">
              {timeline.map((item) => (
                <li key={item.label} className="flex gap-3">
                  <div className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.done ? "bg-[#C9A84C]" : "bg-[#272727]"}`} />
                  <div>
                    <p className="text-sm font-medium text-[#F0F0F0]">{item.label}</p>
                    <p className="mt-0.5 text-sm text-[#777]">{item.value}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Métadonnées */}
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#F0F0F0]">Métadonnées</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[#777]">ID</dt>
                <dd className="max-w-[60%] break-all text-right text-[#AAA]">{p.id}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[#777]">Statut actuel</dt>
                <dd className="text-right text-[#F0F0F0]">{formatStatut(p.statut)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}
