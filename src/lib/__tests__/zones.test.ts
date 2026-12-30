import { describe, it, expect } from "vitest";
import { buildZoneFilter } from "../zones";

describe("buildZoneFilter", () => {
  it("retourne null quand il n'y a aucune zone", () => {
    expect(buildZoneFilter([])).toBeNull();
  });

  it("combine en ET les critères d'une même zone (P0-1 : regression)", () => {
    // Reproduit le cas de l'audit : une zone "J8H, Lachute" en Laurentides ne doit
    // matcher que du J8H+Laurentides, pas toute la région Laurentides au complet.
    const result = buildZoneFilter([
      { code_postal: "J8H", region_administrative: "Laurentides", ville: null },
    ]);
    expect(result?.orFilter).toBe(
      "and(code_postal.ilike.J8H%,region_administrative.eq.Laurentides)"
    );
    expect(result?.fsaPrefixes).toEqual(["J8H"]);
  });

  it("combine OR entre zones distinctes, chacune ET en interne", () => {
    const result = buildZoneFilter([
      { code_postal: "H2L", region_administrative: "Montréal", ville: null },
      { code_postal: "J7E", region_administrative: "Laurentides", ville: null },
    ]);
    expect(result?.orFilter).toBe(
      "and(code_postal.ilike.H2L%,region_administrative.eq.Montréal),and(code_postal.ilike.J7E%,region_administrative.eq.Laurentides)"
    );
  });

  it("n'enveloppe pas dans and() une zone à un seul critère (région entière voulue)", () => {
    const result = buildZoneFilter([
      { code_postal: null, region_administrative: "Montérégie", ville: null },
    ]);
    expect(result?.orFilter).toBe("region_administrative.eq.Montérégie");
  });

  it("utilise municipalite (pas region) pour le critère ville", () => {
    const result = buildZoneFilter([
      { code_postal: null, region_administrative: "Laurentides", ville: "Lachute" },
    ]);
    expect(result?.orFilter).toBe(
      "and(region_administrative.eq.Laurentides,municipalite.eq.Lachute)"
    );
  });

  it("ignore une zone sans aucun critère renseigné", () => {
    expect(buildZoneFilter([{ code_postal: null, region_administrative: null, ville: null }])).toBeNull();
  });

  it("déduplique les zones identiques", () => {
    const zone = { code_postal: "H2L", region_administrative: "Montréal", ville: null };
    const result = buildZoneFilter([zone, { ...zone }]);
    expect(result?.orFilter).toBe("and(code_postal.ilike.H2L%,region_administrative.eq.Montréal)");
  });
});
