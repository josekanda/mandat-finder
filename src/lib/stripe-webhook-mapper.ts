import type Stripe from "stripe";
import { getPlanConfig, getPlanFromPriceId } from "@/lib/plans";

export type AgenceUpdate = {
  matchBy: "metadata_agence_id" | "stripe_customer_id";
  matchValue: string;
  update: Record<string, unknown>;
};

const ALLOWED_STATUSES = new Set(["trialing", "active", "past_due", "canceled"]);

function normalizeSubscriptionStatus(stripeStatus: string): string {
  return ALLOWED_STATUSES.has(stripeStatus) ? stripeStatus : "past_due";
}

export function mapStripeEventToAgenceUpdate(event: Stripe.Event): AgenceUpdate | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const agenceId = session.metadata?.agence_id;
      if (!agenceId) return null;
      return {
        matchBy: "metadata_agence_id",
        matchValue: agenceId,
        update: {
          stripe_customer_id: session.customer as string,
          stripe_subscription_id: session.subscription as string,
          subscription_status: "trialing",
        },
      };
    }
    // "created" traité comme "updated" : checkout.session.completed fixe toujours
    // subscription_status="trialing", ce qui est faux pour un réabonnement sans
    // essai (resubscribe) — ce cas corrige le statut dès la création réelle de
    // l'abonnement plutôt que d'attendre un futur événement "updated".
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const update: Record<string, unknown> = {
        subscription_status: normalizeSubscriptionStatus(sub.status),
      };
      const priceId = sub.items.data[0]?.price?.id;
      const resolvedPlan = priceId ? getPlanFromPriceId(priceId) : null;
      if (resolvedPlan) {
        update.plan = resolvedPlan;
        update.zone_limit = getPlanConfig(resolvedPlan).zoneLimit;
      }
      return {
        matchBy: "stripe_customer_id",
        matchValue: sub.customer as string,
        update,
      };
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      return {
        matchBy: "stripe_customer_id",
        matchValue: sub.customer as string,
        update: { subscription_status: "canceled" },
      };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      if (!invoice.customer) return null;
      return {
        matchBy: "stripe_customer_id",
        matchValue: invoice.customer as string,
        update: { subscription_status: "past_due" },
      };
    }
    default:
      return null;
  }
}
