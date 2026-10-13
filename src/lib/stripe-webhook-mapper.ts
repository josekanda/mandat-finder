import type Stripe from "stripe";

export type AgenceUpdate = {
  matchBy: "metadata_agence_id" | "stripe_customer_id";
  matchValue: string;
  update: Record<string, unknown>;
};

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
        },
      };
    }
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      return {
        matchBy: "stripe_customer_id",
        matchValue: sub.customer as string,
        update: { subscription_status: sub.status },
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
