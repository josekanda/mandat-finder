import { describe, it, expect, beforeEach } from "vitest";
import { buildCheckoutSessionParams } from "../stripe";

describe("buildCheckoutSessionParams", () => {
  beforeEach(() => {
    process.env.STRIPE_PRICE_STARTER = "price_starter_test";
    process.env.STRIPE_PRICE_PRO = "price_pro_test";
  });

  it("construit une session d'abonnement avec essai de 10 jours et carte obligatoire", () => {
    const params = buildCheckoutSessionParams({
      plan: "starter",
      agenceId: "agence-1",
      customerEmail: "test@exemple.ca",
      siteUrl: "https://example.vercel.app",
    });

    expect(params.mode).toBe("subscription");
    expect(params.payment_method_collection).toBe("always");
    expect(params.subscription_data?.trial_period_days).toBe(10);
    expect(params.subscription_data?.metadata?.agence_id).toBe("agence-1");
    expect(params.line_items?.[0]).toEqual({ price: "price_starter_test", quantity: 1 });
  });

  it("sélectionne le prix Pro pour le palier pro", () => {
    const params = buildCheckoutSessionParams({
      plan: "pro",
      agenceId: "agence-2",
      customerEmail: "test@exemple.ca",
      siteUrl: "https://example.vercel.app",
    });
    expect(params.line_items?.[0]).toEqual({ price: "price_pro_test", quantity: 1 });
  });

  it("réabonnement (trialDays: 0) → aucun essai gratuit, cancel_url personnalisée", () => {
    const params = buildCheckoutSessionParams({
      plan: "starter",
      agenceId: "agence-1",
      customerEmail: "test@exemple.ca",
      siteUrl: "https://example.vercel.app",
      trialDays: 0,
      cancelUrl: "https://example.vercel.app/resubscribe?error=checkout_cancelled",
    });

    expect(params.subscription_data?.trial_period_days).toBeUndefined();
    expect(params.cancel_url).toBe("https://example.vercel.app/resubscribe?error=checkout_cancelled");
  });
});
