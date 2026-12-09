"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAgenceId, getAgenceBillingInfo } from "@/lib/agence";
import { isValidPlan } from "@/lib/plans";
import { getStripe, buildCheckoutSessionParams } from "@/lib/stripe";

export async function resubscribe(formData: FormData) {
  const planInput = String(formData.get("plan") ?? "");
  if (!isValidPlan(planInput)) {
    redirect("/resubscribe?error=invalid_form");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const billing = await getAgenceBillingInfo(agenceId);
  if (billing?.subscriptionStatus !== "canceled") {
    redirect("/dashboard");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  let session;
  try {
    session = await getStripe().checkout.sessions.create(
      buildCheckoutSessionParams({
        plan: planInput,
        agenceId,
        customerEmail: user.email!,
        siteUrl,
        trialDays: 0,
        cancelUrl: `${siteUrl}/resubscribe?error=checkout_cancelled`,
      })
    );
  } catch (checkoutError) {
    console.error("Resubscribe: échec création session Stripe", checkoutError);
    redirect("/resubscribe?error=checkout_failed");
  }

  if (!session.url) {
    redirect("/resubscribe?error=checkout_failed");
  }

  redirect(session.url!);
}
