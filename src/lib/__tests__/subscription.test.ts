import { describe, it, expect } from "vitest";
import { isWriteAllowed, isZoneLimitReached } from "../subscription";

describe("isWriteAllowed", () => {
  it("autorise l'écriture en période d'essai", () => {
    expect(isWriteAllowed("trialing")).toBe(true);
  });
  it("autorise l'écriture quand l'abonnement est actif", () => {
    expect(isWriteAllowed("active")).toBe(true);
  });
  it("bloque l'écriture quand le paiement est en échec", () => {
    expect(isWriteAllowed("past_due")).toBe(false);
  });
  it("bloque l'écriture quand l'abonnement est annulé", () => {
    expect(isWriteAllowed("canceled")).toBe(false);
  });
  it("bloque l'écriture quand le statut est inconnu", () => {
    expect(isWriteAllowed(null)).toBe(false);
  });
});

describe("isZoneLimitReached", () => {
  it("jamais atteinte si la limite est illimitée (null)", () => {
    expect(isZoneLimitReached(1000, null)).toBe(false);
  });
  it("atteinte quand le compte égale la limite (cas Starter à 3 zones)", () => {
    expect(isZoneLimitReached(3, 3)).toBe(true);
  });
  it("non atteinte sous la limite", () => {
    expect(isZoneLimitReached(2, 3)).toBe(false);
  });
});
