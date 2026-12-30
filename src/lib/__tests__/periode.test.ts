// src/lib/__tests__/periode.test.ts
import { describe, it, expect } from "vitest";
import { isPeriodeKey, periodeRange, PERIODE_LABELS } from "../periode";

describe("periode", () => {
  it("n'accepte plus l'ancienne clé '2000+' (cassée par l'encodage URL)", () => {
    expect(isPeriodeKey("2000+")).toBe(false);
  });

  it("accepte '2000-plus', insensible aux problèmes d'encodage URL", () => {
    expect(isPeriodeKey("2000-plus")).toBe(true);
    // Une clé sans caractère spécial ne peut pas être altérée par un encodage manquant.
    expect(encodeURIComponent("2000-plus")).toBe("2000-plus");
  });

  it("rejette une valeur inconnue", () => {
    expect(isPeriodeKey("xyz")).toBe(false);
  });

  it("calcule les bornes correctes pour chaque période", () => {
    expect(periodeRange("pre1960")).toEqual({ lte: 1960 });
    expect(periodeRange("1960-1979")).toEqual({ gte: 1961, lte: 1979 });
    expect(periodeRange("1980-1999")).toEqual({ gte: 1980, lte: 1999 });
    expect(periodeRange("2000-plus")).toEqual({ gte: 2000 });
  });

  it("a un libellé pour chaque clé valide", () => {
    for (const key of Object.keys(PERIODE_LABELS)) {
      expect(isPeriodeKey(key)).toBe(true);
    }
  });
});
