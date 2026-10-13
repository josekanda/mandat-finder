import { describe, it, expect } from "vitest";
import { mapStripeEventToAgenceUpdate } from "../stripe-webhook-mapper";
import type Stripe from "stripe";

function fakeEvent(type: string, object: Record<string, unknown>): Stripe.Event {
  return { type, data: { object } } as unknown as Stripe.Event;
}

describe("mapStripeEventToAgenceUpdate", () => {
  it("checkout.session.completed → enregistre les IDs Stripe, matché par metadata.agence_id", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: { agence_id: "agence-1" },
    });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "metadata_agence_id",
      matchValue: "agence-1",
      update: { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1" },
    });
  });

  it("checkout.session.completed sans agence_id en metadata → ignoré", () => {
    const event = fakeEvent("checkout.session.completed", {
      customer: "cus_1", subscription: "sub_1", metadata: {},
    });
    expect(mapStripeEventToAgenceUpdate(event)).toBeNull();
  });

  it("customer.subscription.updated → met à jour le statut, matché par stripe_customer_id", () => {
    const event = fakeEvent("customer.subscription.updated", { customer: "cus_1", status: "active" });
    expect(mapStripeEventToAgenceUpdate(event)).toEqual({
      matchBy: "stripe_customer_id", matchValue: "cus_1", update: { subscription_status: "active" },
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
