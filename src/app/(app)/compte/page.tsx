import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isWriteAllowed } from "@/lib/subscription";
import { getPlanConfig, isValidPlan } from "@/lib/plans";
import { logout, openBillingPortal } from "./actions";

export const metadata: Metadata = { title: "Mon compte" };

const STATUT_LABELS: Record<string, string> = {
  trialing: "Période d'essai",
  active: "Actif",
  past_due: "Paiement en retard",
  canceled: "Annulé",
};

const ERROR_MESSAGES: Record<string, string> = {
  no_stripe_customer: "Aucun abonnement Stripe actif n'est associé à ce compte. Contactez le support si vous pensez qu'il s'agit d'une erreur.",
};

type PageProps = { searchParams: Promise<{ error?: string }> };

export default async function ComptePage({ searchParams }: PageProps) {
  const { error: errorCode } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const billing = await getAgenceBillingInfo(agenceId);
  const supabaseAdmin = createServiceClient();
  const { count: activeZoneCount } = await supabaseAdmin
    .from("zones")
    .select("id", { count: "exact", head: true })
    .eq("agence_id", agenceId)
    .eq("actif", true);

  const planConfig = billing?.plan && isValidPlan(billing.plan) ? getPlanConfig(billing.plan) : null;
  const writeAllowed = isWriteAllowed(billing?.subscriptionStatus ?? null);

  return (
    <div className="max-w-2xl space-y-8">
      <section>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A84C]">Compte</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F0F0F0]">Mon compte</h1>
        <p className="mt-2 text-sm text-[#777]">Abonnement, facturation et déconnexion.</p>
      </section>

      {errorCode && ERROR_MESSAGES[errorCode] && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-400">
          {ERROR_MESSAGES[errorCode]}
        </div>
      )}

      <section className="rounded-2xl border border-[#272727] bg-[#141414] p-5">
        <h2 className="text-base font-semibold text-[#F0F0F0]">Profil</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-[#777]">Courriel</dt>
            <dd className="text-[#F0F0F0]">{user.email}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-[#272727] bg-[#141414] p-5">
        <h2 className="text-base font-semibold text-[#F0F0F0]">Abonnement</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-[#777]">Palier</dt>
            <dd className="text-[#F0F0F0]">{planConfig ? `${planConfig.label} — ${planConfig.priceCad}$/mois` : "—"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#777]">Statut</dt>
            <dd className={writeAllowed ? "text-emerald-400" : "text-amber-400"}>
              {billing?.subscriptionStatus ? STATUT_LABELS[billing.subscriptionStatus] ?? billing.subscriptionStatus : "—"}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[#777]">Zones actives</dt>
            <dd className="text-[#F0F0F0]">
              {activeZoneCount ?? 0}{billing?.zoneLimit != null ? ` / ${billing.zoneLimit}` : " / illimitées"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap gap-3">
          {billing?.subscriptionStatus === "canceled" ? (
            <Link
              href="/resubscribe"
              className="rounded-lg bg-[#C9A84C] px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#dbb95c]"
            >
              Réabonner mon agence
            </Link>
          ) : (
            <form action={openBillingPortal}>
              <button
                type="submit"
                className="rounded-lg border border-[#272727] px-4 py-2 text-sm font-medium text-[#F0F0F0] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
              >
                Gérer mon abonnement et ma facturation
              </button>
            </form>
          )}
        </div>
        <p className="mt-3 text-xs text-[#777]">
          Changer de palier, mettre à jour un moyen de paiement, télécharger une facture ou annuler
          l&apos;abonnement se fait depuis le portail de facturation Stripe.
        </p>
      </section>

      <section className="rounded-2xl border border-[#272727] bg-[#141414] p-5">
        <h2 className="text-base font-semibold text-[#F0F0F0]">Session</h2>
        <form action={logout} className="mt-4">
          <button
            type="submit"
            className="rounded-lg border border-red-500/30 px-4 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
          >
            Déconnexion
          </button>
        </form>
      </section>
    </div>
  );
}
