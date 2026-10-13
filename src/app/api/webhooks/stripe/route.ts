import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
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
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }

  const mapped = mapStripeEventToAgenceUpdate(event);
  if (!mapped) {
    return NextResponse.json({ received: true });
  }

  const supabaseAdmin = createServiceClient();
  const column = mapped.matchBy === "metadata_agence_id" ? "id" : "stripe_customer_id";

  await supabaseAdmin.from("agences").update(mapped.update).eq(column, mapped.matchValue);

  return NextResponse.json({ received: true });
}
