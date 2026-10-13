// src/lib/plans.ts
export type Plan = "starter" | "pro";

export type PlanConfig = {
  label: string;
  priceCad: number;
  zoneLimit: number | null;
  stripePriceEnvVar: "STRIPE_PRICE_STARTER" | "STRIPE_PRICE_PRO";
};

const PLAN_CONFIG: Record<Plan, PlanConfig> = {
  starter: {
    label: "Starter",
    priceCad: 49,
    zoneLimit: 3,
    stripePriceEnvVar: "STRIPE_PRICE_STARTER",
  },
  pro: {
    label: "Pro",
    priceCad: 99,
    zoneLimit: null,
    stripePriceEnvVar: "STRIPE_PRICE_PRO",
  },
};

export function getPlanConfig(plan: Plan): PlanConfig {
  return PLAN_CONFIG[plan];
}

export function isValidPlan(value: string): value is Plan {
  return value === "starter" || value === "pro";
}
