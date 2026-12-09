import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import type { SubscriptionStatus } from "@/lib/subscription";

export async function getCurrentAgenceId(supabase: SupabaseClient): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("users")
    .select("agence_id")
    .eq("id", user.id)
    .single();

  if (error || !data) return null;
  return (data as { agence_id: string | null }).agence_id;
}

// agenceId doit provenir de getCurrentAgenceId() pour l'utilisateur authentifié — jamais d'une entrée non vérifiée (cette fonction utilise le client service, qui contourne RLS).
export async function getAgenceBillingInfo(
  agenceId: string
): Promise<{ subscriptionStatus: SubscriptionStatus | null; zoneLimit: number | null; plan: string | null } | null> {
  const supabaseAdmin = createServiceClient();
  const { data, error } = await supabaseAdmin
    .from("agences")
    .select("subscription_status, zone_limit, plan")
    .eq("id", agenceId)
    .single();

  if (error) {
    console.error("getAgenceBillingInfo: échec de la requête agences", error);
    return null;
  }
  if (!data) return null;
  return {
    subscriptionStatus: data.subscription_status as SubscriptionStatus | null,
    zoneLimit: data.zone_limit as number | null,
    plan: data.plan as string | null,
  };
}
