"use server";

import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getPlanConfig, isValidPlan } from "@/lib/plans";
import { getStripe, buildCheckoutSessionParams } from "@/lib/stripe";

export async function signup(formData: FormData) {
  const nomAgence = String(formData.get("nom_agence") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const planInput = String(formData.get("plan") ?? "");

  if (!nomAgence || !email || !password || !isValidPlan(planInput)) {
    redirect("/signup?error=invalid_form");
  }

  const planConfig = getPlanConfig(planInput);

  const supabase = await createClient();
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });

  if (signUpError || !signUpData.user) {
    console.error("Signup: échec auth.signUp", signUpError);
    redirect(`/signup?error=signup_failed`);
  }

  const supabaseAdmin = createServiceClient();

  const { data: agence, error: agenceError } = await supabaseAdmin
    .from("agences")
    .insert({
      nom: nomAgence,
      plan: planInput,
      trial_ends_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      zone_limit: planConfig.zoneLimit,
    })
    .select("id")
    .single();

  if (agenceError || !agence) {
    redirect("/signup?error=agence_creation_failed");
  }

  const { error: userRowError } = await supabaseAdmin
    .from("users")
    .insert({ id: signUpData.user!.id, agence_id: agence!.id });

  if (userRowError) {
    redirect("/signup?error=user_creation_failed");
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  let session;
  try {
    session = await getStripe().checkout.sessions.create(
      buildCheckoutSessionParams({
        plan: planInput,
        agenceId: agence!.id,
        customerEmail: email,
        siteUrl,
      })
    );
  } catch (checkoutError) {
    console.error("Signup: échec création session Stripe", checkoutError);
    redirect("/signup?error=checkout_failed");
  }

  if (!session.url) {
    redirect("/signup?error=checkout_failed");
  }

  redirect(session.url!);
}
