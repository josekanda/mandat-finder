"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getCurrentAgenceId } from "@/lib/agence";
import { getStripe } from "@/lib/stripe";

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/");
  redirect("/login");
}

export async function openBillingPortal() {
  const supabase = await createClient();
  const agenceId = await getCurrentAgenceId(supabase);
  if (!agenceId) redirect("/login");

  const supabaseAdmin = createServiceClient();
  const { data: agence } = await supabaseAdmin
    .from("agences")
    .select("stripe_customer_id")
    .eq("id", agenceId)
    .single();

  if (!agence?.stripe_customer_id) redirect("/compte?error=no_stripe_customer");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  const portalSession = await getStripe().billingPortal.sessions.create({
    customer: agence.stripe_customer_id,
    return_url: `${siteUrl}/compte`,
  });

  redirect(portalSession.url);
}
