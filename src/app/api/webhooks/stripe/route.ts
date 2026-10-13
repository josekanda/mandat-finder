import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import { mapStripeEventToAgenceUpdate } from "@/lib/stripe-webhook-mapper";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Signature manquante" }, { status: 400 });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  const mapped = mapStripeEventToAgenceUpdate(event);
  if (!mapped) {
    return NextResponse.json({ received: true });
  }

  const supabaseAdmin = createServiceClient();
  const column = mapped.matchBy === "metadata_agence_id" ? "id" : "stripe_customer_id";

  const { data, error } = await supabaseAdmin
    .from("agences")
    .update(mapped.update)
    .eq(column, mapped.matchValue)
    .select("id");

  if (error) {
    console.error("Stripe webhook: échec de la mise à jour agence", {
      eventType: event.type,
      matchBy: mapped.matchBy,
      matchValue: mapped.matchValue,
      error,
    });
    return NextResponse.json({ error: "Erreur de mise à jour" }, { status: 500 });
  }

  if (!data || data.length === 0) {
    console.warn("Stripe webhook: aucune agence correspondante", {
      eventType: event.type,
      matchBy: mapped.matchBy,
      matchValue: mapped.matchValue,
    });
  }

  return NextResponse.json({ received: true });
}
