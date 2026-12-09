import Stripe from "stripe";
import { getPlanConfig, type Plan } from "@/lib/plans";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!_stripe) {
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  }
  return _stripe;
}

export function buildCheckoutSessionParams(opts: {
  plan: Plan;
  agenceId: string;
  customerEmail: string;
  siteUrl: string;
  // Essai gratuit par défaut (inscription initiale). Un réabonnement après
  // annulation passe 0 ici — pas de deuxième essai gratuit.
  trialDays?: number;
  cancelUrl?: string;
}): Stripe.Checkout.SessionCreateParams {
  const planConfig = getPlanConfig(opts.plan);
  const priceId = process.env[planConfig.stripePriceEnvVar]!;
  const trialDays = opts.trialDays ?? 10;

  return {
    mode: "subscription",
    customer_email: opts.customerEmail,
    line_items: [{ price: priceId, quantity: 1 }],
    payment_method_collection: "always",
    subscription_data: {
      ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
      metadata: { agence_id: opts.agenceId },
    },
    metadata: { agence_id: opts.agenceId },
    success_url: `${opts.siteUrl}/dashboard?checkout=success`,
    cancel_url: opts.cancelUrl ?? `${opts.siteUrl}/signup?checkout=cancelled`,
  };
}
