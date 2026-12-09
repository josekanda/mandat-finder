import { describe, it, expect, beforeEach } from "vitest";
import { mapStripeEventToAgenceUpdate } from "../stripe-webhook-mapper";
import type Stripe from "stripe";

function fakeEvent(type: string, object: Record<string, unknown>): Stripe.Event {
  return { type, data: { object } } as unknown as Stripe.Event;
}

function fakeSubscription(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    customer: "cus_1",
    status: "active",
    items: { data: [] },
    ...overrides,
  };
}

describe("mapStripeEventToAgenceUpdate", () => {
  beforeEach(() => {
    process.env.STRIPE_PRICE_STARTER = "price_starter_test";
    process.env.STRIPE_PRICE_PRO = "price_pro_test";
  });

  it("checkout.session.completed → enregistre les IDs Stripe et passe en trialing, matché par metadata.agence_id", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: { agence_id: "agence-1" },
    });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "metadata_agence_id",
      matchValue: "agence-1",
      update: { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", subscription_status: "trialing" },
    });
  });

  it("checkout.session.completed sans agence_id en metadata → ignoré", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: {},
    });
    expect(mapStripeEventToAgenceUpdate(event)).toBeNull();
  });

  it("customer.subscription.created → traité comme updated (réabonnement sans essai)", () => {
    const event = fakeEvent("customer.subscription.created", fakeSubscription({ status: "active" }));
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "active" },
    });
  });

  it("customer.subscription.updated → met à jour le statut, matché par stripe_customer_id", () => {
    const event = fakeEvent("customer.subscription.updated", fakeSubscription({ status: "active" }));
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "active" },
    });
  });

  it("customer.subscription.updated avec statut 'unpaid' → normalisé en past_due", () => {
    const event = fakeEvent("customer.subscription.updated", fakeSubscription({ status: "unpaid" }));
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "past_due" },
    });
  });

  it("customer.subscription.updated avec statut 'paused' → normalisé en past_due", () => {
    const event = fakeEvent("customer.subscription.updated", fakeSubscription({ status: "paused" }));
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "past_due" },
    });
  });

  it("customer.subscription.updated avec price Pro reconnu → synchronise plan et zone_limit", () => {
    const event = fakeEvent(
      "customer.subscription.updated",
      fakeSubscription({ status: "active", items: { data: [{ price: { id: "price_pro_test" } }] } })
    );
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id",
      matchValue: "cus_1",
      update: { subscription_status: "active", plan: "pro", zone_limit: null },
    });
  });

  it("customer.subscription.updated avec price non reconnu → omet plan et zone_limit", () => {
    const event = fakeEvent(
      "customer.subscription.updated",
      fakeSubscription({ status: "active", items: { data: [{ price: { id: "price_unknown" } }] } })
    );
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id",
      matchValue: "cus_1",
      update: { subscription_status: "active" },
    });
  });

  it("customer.subscription.deleted → canceled", () => {
    const event = fakeEvent("customer.subscription.deleted", { customer: "cus_1" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "canceled" },
    });
  });

  it("invoice.payment_failed → past_due", () => {
    const event = fakeEvent("invoice.payment_failed", { customer: "cus_1" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "past_due" },
    });
  });

  it("événement non géré → ignoré", () => {
    const event = fakeEvent("ping", {});
    expect(mapStripeEventToAgenceUpdate(event)).toBeNull();
  });
});
