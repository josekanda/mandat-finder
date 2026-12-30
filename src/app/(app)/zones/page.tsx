import type { Metadata } from "next";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed, isZoneLimitReached } from "@/lib/subscription";
import ConfirmSubmitButton from "@/components/confirm-submit-button";

export const metadata: Metadata = { title: "Zones" };

// Seules les régions effectivement couvertes par le pipeline de données (MAMH)
// sont proposées : offrir les 17 régions du Québec créerait des zones qui ne
// retourneront jamais aucun prospect (P1-8 de l'audit).
const REGIONS_QC = ["Montréal", "Laval", "Laurentides", "Montérégie"];

const ERROR_MESSAGES: Record<string, string> = {
  zone_limit_reached: "Limite de zones atteinte pour votre palier. Passez au palier Pro pour en ajouter davantage.",
  subscription_inactive: "Votre abonnement n'est plus actif. Mettez à jour votre moyen de paiement pour continuer.",
};

type ZoneRow = {
  id: string;
  code_postal: string | null;
  ville: string | null;
  region_administrative: string | null;
  actif: boolean | null;
  rayon_km: number | null;
};

async function addZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();

  const { count } = await supabaseAdmin
    .from("zones")
    .select("id", { count: "exact", head: true })
    .eq("agence_id", agenceId)
    .eq("actif", true);

  if (isZoneLimitReached(count ?? 0, billing!.zoneLimit)) {
    redirect("/zones?error=zone_limit_reached");
  }

  const code_postal = (formData.get("code_postal") as string ?? "").trim().toUpperCase() || null;
  const ville = (formData.get("ville") as string ?? "").trim() || null;
  const region = (formData.get("region_administrative") as string ?? "").trim();
  if (!region) return;

  await supabaseAdmin.from("zones").insert({
    agence_id: agenceId,
    code_postal,
    ville,
    region_administrative: region,
    actif: true,
  });

  revalidatePath("/zones");
}

async function deleteZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  if (!id) return;

  await supabaseAdmin.from("zones").delete().eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}

async function toggleZone(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) return;

  const billing = await getAgenceBillingInfo(agenceId);
  if (!billing || !isWriteAllowed(billing.subscriptionStatus)) {
    redirect("/zones?error=subscription_inactive");
  }

  const supabaseAdmin = createServiceClient();
  const id = formData.get("id") as string;
  const actif = formData.get("actif") === "true";
  if (!id) return;

  if (!actif) {
    const { count } = await supabaseAdmin
      .from("zones")
      .select("id", { count: "exact", head: true })
      .eq("agence_id", agenceId)
      .eq("actif", true);

    if (isZoneLimitReached(count ?? 0, billing!.zoneLimit)) {
      redirect("/zones?error=zone_limit_reached");
    }
  }

  await supabaseAdmin.from("zones").update({ actif: !actif }).eq("id", id).eq("agence_id", agenceId);
  revalidatePath("/zones");
}

type PageProps = { searchParams: Promise<{ error?: string }> };

export default async function ZonesPage({ searchParams }: PageProps) {
  const { error: errorCode } = await searchParams;
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const { data, error } = await supabaseAdmin
    .from("zones")
    .select("id, code_postal, ville, region_administrative, actif, rayon_km")
    .eq("agence_id", agenceId)
    .order("region_administrative", { ascending: true })
    .limit(200);

  if (error) {
    Sentry.captureException(error);
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h1 className="text-xl font-semibold text-red-400">Zones</h1>
        <p className="mt-2 text-sm text-red-400/80">Erreur de chargement, réessayer.</p>
        <p className="mt-1 text-xs text-red-400/60">{error.message}</p>
        <Link
          href="/zones"
          className="mt-4 inline-block rounded-lg border border-red-500/40 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
        >
          Réessayer
        </Link>
      </div>
    );
  }

  const zones = (data ?? []) as ZoneRow[];
  const actives = zones.filter((z) => z.actif);

  const byRegion: Record<string, ZoneRow[]> = {};
  for (const z of zones) {
    const r = z.region_administrative ?? "Sans région";
    if (!byRegion[r]) byRegion[r] = [];
    byRegion[r].push(z);
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Périmètre commercial</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Zones</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#777]">
          Définissez les secteurs surveillés par l&apos;agence de courtage : région administrative, préfixe postal (FSA 3 caractères) et ville.
        </p>
      </section>

      {errorCode && ERROR_MESSAGES[errorCode] && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
          {ERROR_MESSAGES[errorCode]}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
          <p className="text-sm text-[#777]">Zones configurées</p>
          <p className="mt-3 text-3xl font-semibold text-[#F0F0F0]">{zones.length}</p>
          <p className="mt-2 text-xs text-[#777]">{Object.keys(byRegion).length} région{Object.keys(byRegion).length > 1 ? "s" : ""}</p>
        </div>
        <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
          <p className="text-sm text-[#777]">Zones actives</p>
          <p className="mt-3 text-3xl font-semibold text-[#F0F0F0]">{actives.length}</p>
          <p className="mt-2 text-xs text-[#777]">Périmètre actuellement exploité</p>
        </div>
        <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
          <p className="text-sm text-[#777]">Régions couvertes</p>
          <p className="mt-3 text-3xl font-semibold text-[#F0F0F0]">{Object.keys(byRegion).length}</p>
          <p className="mt-2 text-xs text-[#777]">Régions administratives</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {zones.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#272727] bg-[#141414] p-10 text-center text-sm text-[#777]">
              Aucune zone configurée — ajoutez votre première zone ci-contre.
            </div>
          ) : (
            Object.entries(byRegion).map(([region, regionZones]) => (
              <div key={region} className="overflow-hidden rounded-2xl border border-[#272727] bg-[#141414] shadow-sm">
                <div className="border-b border-[#272727] bg-[#1C1C1C] px-5 py-3">
                  <h2 className="text-sm font-semibold text-[#F0F0F0]">{region}</h2>
                </div>
                <table className="min-w-full text-sm">
                  <thead className="text-left text-[#777]">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Préfixe postal</th>
                      <th className="px-5 py-2.5 font-medium">Ville</th>
                      <th className="px-5 py-2.5 font-medium">Statut</th>
                      <th className="px-5 py-2.5 font-medium"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {regionZones.map((zone) => (
                      <tr key={zone.id} className="border-t border-[#1C1C1C]">
                        <td className="px-5 py-3">
                          <span className="rounded bg-[#1C1C1C] px-2 py-0.5 font-mono text-sm font-semibold text-[#F0F0F0]">
                            {zone.code_postal ?? "—"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-[#777]">{zone.ville ?? "—"}</td>
                        <td className="px-5 py-3">
                          <form action={toggleZone}>
                            <input type="hidden" name="id" value={zone.id} />
                            <input type="hidden" name="actif" value={String(zone.actif)} />
                            <button
                              type="submit"
                              role="switch"
                              aria-checked={zone.actif ?? false}
                              aria-label={zone.actif ? "Désactiver la zone" : "Activer la zone"}
                              title={zone.actif ? "Désactiver la zone" : "Activer la zone"}
                              className="group inline-flex items-center gap-2"
                            >
                              <span
                                className={`relative h-5 w-9 rounded-full transition ${
                                  zone.actif ? "bg-emerald-500" : "bg-[#272727]"
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                                    zone.actif ? "left-[18px]" : "left-0.5"
                                  }`}
                                />
                              </span>
                              <span className={`text-xs font-medium ${zone.actif ? "text-emerald-400" : "text-[#777]"}`}>
                                {zone.actif ? "Active" : "Inactive"}
                              </span>
                            </button>
                          </form>
                        </td>
                        <td className="px-5 py-3">
                          <form action={deleteZone}>
                            <input type="hidden" name="id" value={zone.id} />
                            <ConfirmSubmitButton
                              confirmMessage={`Supprimer cette zone (${zone.code_postal ?? zone.ville ?? zone.region_administrative}) ? Cette action est irréversible.`}
                              className="text-xs text-[#777] hover:text-red-500 transition"
                            >
                              Supprimer
                            </ConfirmSubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-6 shadow-sm">
            <h2 className="text-base font-semibold text-[#F0F0F0]">Ajouter une zone</h2>
            <p className="mt-1 text-sm text-[#777]">
              Le préfixe postal FSA correspond aux 3 premiers caractères (ex&nbsp;: H2S, H1S, G1K).
            </p>

            <form action={addZone} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-[#999]">Région administrative</label>
                <select
                  name="region_administrative"
                  required
                  className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none focus:border-[#C9A84C]"
                >
                  <option value="">— Choisir —</option>
                  {REGIONS_QC.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-[#999]">
                  Préfixe postal FSA (3 car.) <span className="font-normal text-[#777]">(optionnel)</span>
                </label>
                <input
                  type="text"
                  name="code_postal"
                  maxLength={3}
                  placeholder="ex : H2S  (optionnel)"
                  className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 font-mono text-sm uppercase text-[#F0F0F0] outline-none focus:border-[#C9A84C]"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-[#999]">
                  Ville / Arrondissement <span className="font-normal text-[#777]">(optionnel)</span>
                </label>
                <input
                  type="text"
                  name="ville"
                  placeholder="ex : Rosemont, Plateau-Mont-Royal"
                  className="w-full rounded-lg border border-[#272727] bg-[#1C1C1C] px-3 py-2 text-sm text-[#F0F0F0] outline-none focus:border-[#C9A84C]"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#C9A84C] px-4 py-2.5 text-sm font-medium text-[#141414] transition hover:bg-[#dbbb5c]"
              >
                Ajouter la zone
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[#272727] bg-[#141414] p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-[#F0F0F0]">Exemples de FSA Montréal</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#999]">
              {[
                ["H2S", "Rosemont"], ["H1S", "Saint-Léonard"], ["H2J", "Plateau-Mont-Royal"],
                ["H3H", "Ville-Marie"], ["H4E", "Ville-Émard / Côte-Saint-Paul"], ["H8R", "LaSalle"],
              ].map(([fsa, nom]) => (
                <div key={fsa} className="rounded-lg bg-[#1C1C1C] px-3 py-2">
                  <span className="font-mono font-semibold text-[#F0F0F0]">{fsa}</span>
                  <span className="ml-2 text-[#777]">{nom}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
