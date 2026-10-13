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
}): Stripe.Checkout.SessionCreateParams {
  const planConfig = getPlanConfig(opts.plan);
  const priceId = process.env[planConfig.stripePriceEnvVar]!;

  return {
    mode: "subscription",
    customer_email: opts.customerEmail,
    line_items: [{ price: priceId, quantity: 1 }],
    payment_method_collection: "always",
    subscription_data: {
      trial_period_days: 10,
      metadata: { agence_id: opts.agenceId },
    },
    metadata: { agence_id: opts.agenceId },
    success_url: `${opts.siteUrl}/dashboard?checkout=success`,
    cancel_url: `${opts.siteUrl}/signup?checkout=cancelled`,
  };
}
