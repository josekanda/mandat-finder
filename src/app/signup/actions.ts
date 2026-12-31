"use server";

import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getPlanConfig, isValidPlan } from "@/lib/plans";
import { getStripe, buildCheckoutSessionParams } from "@/lib/stripe";
import { CGU_VERSION } from "@/lib/legal";

export async function signup(formData: FormData) {
  const nomAgence = String(formData.get("nom_agence") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const planInput = String(formData.get("plan") ?? "");
  const cguAccepted = formData.get("cgu_accepted") === "on";

  if (!nomAgence || !email || !password || !isValidPlan(planInput) || !cguAccepted) {
    redirect("/signup?error=invalid_form");
  }

  const planConfig = getPlanConfig(planInput);

  const supabase = await createClient();
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });

  if (signUpError || !signUpData.user) {
    console.error("Signup: échec auth.signUp — error:", signUpError, "— data complète:", JSON.stringify(signUpData));
    redirect(`/signup?error=signup_failed`);
  }

  const supabaseAdmin = createServiceClient();

  // Resignup d'un email déjà inscrit mais non confirmé : signUp() renvoie le
  // même compte sans erreur (resend de confirmation). On réutilise alors
  // l'agence déjà créée au lieu d'en insérer une nouvelle à chaque tentative,
  // ce qui laissait des agences orphelines derrière.
  const { data: existingUserRow } = await supabaseAdmin
    .from("users")
    .select("agence_id")
    .eq("id", signUpData.user!.id)
    .maybeSingle();

  let agenceId: string;

  if (existingUserRow) {
    agenceId = existingUserRow.agence_id;
  } else {
    const { data: agence, error: agenceError } = await supabaseAdmin
      .from("agences")
      .insert({
        nom: nomAgence,
        plan: planInput,
        trial_ends_at: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
        zone_limit: planConfig.zoneLimit,
        cgu_accepted_at: new Date().toISOString(),
        cgu_version: CGU_VERSION,
      })
      .select("id")
      .single();

    if (agenceError || !agence) {
      console.error("Signup: échec création agence — error:", agenceError);
      redirect("/signup?error=agence_creation_failed");
    }

    const { error: userRowError } = await supabaseAdmin
      .from("users")
      .insert({ id: signUpData.user!.id, agence_id: agence!.id });

    if (userRowError) {
      console.error("Signup: échec création ligne users — error:", userRowError);
      redirect("/signup?error=user_creation_failed");
    }

    agenceId = agence!.id;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  let session;
  try {
    session = await getStripe().checkout.sessions.create(
      buildCheckoutSessionParams({
        plan: planInput,
        agenceId,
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
