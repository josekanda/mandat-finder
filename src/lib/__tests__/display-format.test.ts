import { describe, expect, it } from "vitest";
import { formatAdresse, toSentenceCase, isPlausiblePostalCode, formatCodePostal } from "../display-format";

describe("formatAdresse", () => {
  it("expand un type de voie connu avec direction", () => {
    expect(formatAdresse("45 RU GODON O")).toBe("45, rue Godon Ouest");
  });

  it("expand sans direction", () => {
    expect(formatAdresse("123 BO SAINT-LAURENT")).toBe("123, boulevard Saint-Laurent");
  });

  it("laisse un type inconnu inchangé hormis la casse", () => {
    expect(formatAdresse("10 XYZ NANTEL")).toBe("10 Xyz Nantel");
  });

  it("gère une plage de numéros", () => {
    expect(formatAdresse("423-427 CH DU LAC N")).toBe("423-427, chemin Du Lac Nord");
  });

  it("retourne une chaîne vide pour null/undefined", () => {
    expect(formatAdresse(null)).toBe("");
    expect(formatAdresse(undefined)).toBe("");
  });
});

describe("toSentenceCase", () => {
  it("convertit MAJUSCULES en casse phrase", () => {
    expect(toSentenceCase("LOGEMENT")).toBe("Logement");
    expect(toSentenceCase("CONDO/APPARTEMENT")).toBe("Condo/appartement");
  });

  it("retourne une chaîne vide pour null", () => {
    expect(toSentenceCase(null)).toBe("");
  });
});

describe("isPlausiblePostalCode / formatCodePostal", () => {
  it("accepte un vrai FSA", () => {
    expect(isPlausiblePostalCode("H2S")).toBe(true);
    expect(formatCodePostal("h2s")).toBe("H2S");
  });

  it("rejette un nom de région utilisé comme placeholder", () => {
    expect(isPlausiblePostalCode("laurentides")).toBe(false);
    expect(formatCodePostal("laurentides")).toBe("—");
  });

  it("rejette null", () => {
    expect(formatCodePostal(null)).toBe("—");
  });
});
