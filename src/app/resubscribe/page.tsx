import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import ResubscribeForm from "@/components/resubscribe-form";

export const metadata: Metadata = { title: "Réabonnement" };

export default async function ResubscribePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const billing = await getAgenceBillingInfo(agenceId);
  if (billing?.subscriptionStatus !== "canceled") {
    redirect("/dashboard");
  }

  return (
    <main
      className="min-h-screen text-[#F0F0F0]"
      style={{ background: "radial-gradient(ellipse 80% 60% at 50% 40%, rgba(201,168,76,0.07) 0%, transparent 70%), #0C0C0C" }}
    >
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4 py-10">
        <div className="w-full rounded-3xl border border-[#272727] bg-[#141414] p-8 shadow-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-[#F0F0F0]">Réabonner votre agence de courtage</h1>
          <p className="mt-2 text-sm text-[#777]">
            Votre abonnement est annulé — choisissez un palier pour reprendre l&apos;accès en écriture.
          </p>

          <div className="mt-8">
            <Suspense fallback={<div className="text-sm text-[#777]">Chargement…</div>}>
              <ResubscribeForm currentPlan={billing.plan === "starter" || billing.plan === "pro" ? billing.plan : null} />
            </Suspense>
          </div>

          <div className="mt-6 border-t border-[#272727] pt-5">
            <p className="text-xs text-[#555]">
              <Link href="/dashboard" className="text-[#C9A84C] underline underline-offset-2">
                Retour au dashboard
              </Link>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
