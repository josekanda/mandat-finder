// src/lib/__tests__/proprietaire-societe.test.ts
import { describe, it, expect } from "vitest";
import { formatEnveloppe, isValidNeq, sanitizeNeq, sanitizeText } from "../proprietaire-societe";

describe("sanitizeNeq", () => {
  it("retire les espaces et les tirets", () => {
    expect(sanitizeNeq("1122-334-455")).toBe("1122334455");
    expect(sanitizeNeq(" 11 22 33 44 55 ")).toBe("1122334455");
  });

  it("gère les valeurs vides", () => {
    expect(sanitizeNeq(null)).toBe("");
    expect(sanitizeNeq(undefined)).toBe("");
  });
});

describe("isValidNeq", () => {
  it("accepte un NEQ valide commençant par 11", () => {
    expect(isValidNeq("1122334455")).toBe(true);
  });

  it("accepte un NEQ valide commençant par 33", () => {
    expect(isValidNeq("3322334455")).toBe(true);
  });

  it("accepte un NEQ avec espaces/tirets une fois nettoyé", () => {
    expect(isValidNeq("11-223-344-55")).toBe(true);
  });

  it("refuse un NEQ qui ne commence pas par 11 ou 33", () => {
    expect(isValidNeq("2212334455")).toBe(false);
  });

  it("refuse un NEQ avec le mauvais nombre de chiffres", () => {
    expect(isValidNeq("112233445")).toBe(false);
    expect(isValidNeq("112233445566")).toBe(false);
  });

  it("refuse une valeur vide ou non numérique", () => {
    expect(isValidNeq("")).toBe(false);
    expect(isValidNeq(null)).toBe(false);
    expect(isValidNeq("abcdefghij")).toBe(false);
  });
});

describe("sanitizeText", () => {
  it("retire les espaces superflus", () => {
    expect(sanitizeText("  Gestion   Immo  Inc.  ", 100)).toBe("Gestion Immo Inc.");
  });

  it("limite la longueur", () => {
    expect(sanitizeText("a".repeat(300), 10)).toBe("a".repeat(10));
  });

  it("gère les valeurs vides", () => {
    expect(sanitizeText(null, 10)).toBe("");
  });
});

describe("formatEnveloppe", () => {
  it("joint le nom et l'adresse sur deux lignes", () => {
    expect(formatEnveloppe("Gestion Immo Inc.", "123 rue Principale\nMirabel, QC J7N 1A1")).toBe(
      "Gestion Immo Inc.\n123 rue Principale\nMirabel, QC J7N 1A1"
    );
  });

  it("retourne seulement le nom si l'adresse est vide", () => {
    expect(formatEnveloppe("Gestion Immo Inc.", null)).toBe("Gestion Immo Inc.");
    expect(formatEnveloppe("Gestion Immo Inc.", "")).toBe("Gestion Immo Inc.");
  });
});
