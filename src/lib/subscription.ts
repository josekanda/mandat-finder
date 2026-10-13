export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled";

export function isWriteAllowed(status: SubscriptionStatus | null): boolean {
  return status === "trialing" || status === "active";
}

export function isZoneLimitReached(activeZoneCount: number, zoneLimit: number | null): boolean {
  if (zoneLimit === null) return false;
  return activeZoneCount >= zoneLimit;
}
