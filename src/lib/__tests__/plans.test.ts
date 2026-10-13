// src/lib/__tests__/plans.test.ts
import { describe, it, expect } from "vitest";
import { getPlanConfig } from "../plans";

describe("getPlanConfig", () => {
  it("starter: 3 zones, 49 CAD/mois", () => {
    const config = getPlanConfig("starter");
    expect(config.zoneLimit).toBe(3);
    expect(config.priceCad).toBe(49);
    expect(config.stripePriceEnvVar).toBe("STRIPE_PRICE_STARTER");
  });

  it("pro: zones illimitées, 99 CAD/mois", () => {
    const config = getPlanConfig("pro");
    expect(config.zoneLimit).toBeNull();
    expect(config.priceCad).toBe(99);
    expect(config.stripePriceEnvVar).toBe("STRIPE_PRICE_PRO");
  });
});
