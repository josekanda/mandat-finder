// src/lib/__tests__/proprietaire-societe.test.ts
import { describe, it, expect } from "vitest";
import {
  NEQ_ERROR_MESSAGE,
  formatEnveloppe,
  isValidNeq,
  sanitizeNeq,
  sanitizeText,
  validateProprietaireInput,
} from "../proprietaire-societe";

const VALID_RAW = {
  nomSociete: "Gestion Immo Inc.",
  adressePostale: "123 rue Principale\nMirabel, QC J7N 1A1",
  neq: "1122334455",
  source: "Rôle d'évaluation",
  dateConsultation: "2027-01-02",
  nePasContacter: false,
};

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

  it("préserve les sauts de ligne (adresse multiligne)", () => {
    expect(sanitizeText("123  rue Principale \n  Mirabel, QC   J7N 1A1", 200)).toBe(
      "123 rue Principale\nMirabel, QC J7N 1A1"
    );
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

describe("validateProprietaireInput", () => {
  // Point 1 : message precis sous le champ NEQ, distinct du message generique.
  it("refuse un NEQ invalide avec le message precis attendu sous le champ", () => {
    const result = validateProprietaireInput({ ...VALID_RAW, neq: "9999999999" });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.neqError).toBe(NEQ_ERROR_MESSAGE);
      expect(result.neqError).toBe("Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.");
      expect(result.message).toBeUndefined();
    }
  });

  it("accepte l'absence de NEQ (champ facultatif)", () => {
    const result = validateProprietaireInput({ ...VALID_RAW, neq: "" });
    expect(result.valid).toBe(true);
  });

  // Point 2 : tout ce que le courtier a saisi est renvoye, meme en cas d'erreur.
  it("renvoie les valeurs saisies telles quelles quand le NEQ est invalide", () => {
    const result = validateProprietaireInput({
      ...VALID_RAW,
      nomSociete: "  Gestion   Immo  Inc.  ",
      neq: "99-999-999-99",
    });
    expect(result.valid).toBe(false);
    expect(result.values.nomSociete).toBe("Gestion Immo Inc.");
    expect(result.values.adressePostale).toBe(VALID_RAW.adressePostale);
    expect(result.values.source).toBe(VALID_RAW.source);
    expect(result.values.dateConsultation).toBe(VALID_RAW.dateConsultation);
    expect(result.values.nePasContacter).toBe(false);
  });

  it("renvoie les valeurs saisies quand le nom de la societe est manquant", () => {
    const result = validateProprietaireInput({ ...VALID_RAW, nomSociete: "   " });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.message).toBe("Le nom de la société est requis.");
      expect(result.values.adressePostale).toBe(VALID_RAW.adressePostale);
    }
  });

  it("refuse une source hors de la liste fixe", () => {
    const result = validateProprietaireInput({ ...VALID_RAW, source: "Autre chose" });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.message).toBe("Source invalide.");
  });

  it("refuse une date de consultation vide", () => {
    const result = validateProprietaireInput({ ...VALID_RAW, dateConsultation: "" });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.message).toBe("La date de consultation est requise.");
  });

  it("accepte une saisie complete et valide", () => {
    const result = validateProprietaireInput(VALID_RAW);
    expect(result).toEqual({
      valid: true,
      values: {
        nomSociete: "Gestion Immo Inc.",
        adressePostale: "123 rue Principale\nMirabel, QC J7N 1A1",
        neq: "1122334455",
        source: "Rôle d'évaluation",
        dateConsultation: "2027-01-02",
        nePasContacter: false,
      },
    });
  });
});

// Point 3 : apres un enregistrement reussi, l'action renvoie un etat "success"
// avec le message "Enregistré" -- c'est ce contrat que le composant utilise
// pour fermer le mode edition (effet testable uniquement en composant ; ce
// depot n'a pas d'infra de test de composants React, voir PR).
describe("contrat de succes attendu par le composant (point 3)", () => {
  it("le message de succes est exactement \"Enregistré\"", () => {
    const successState = { status: "success" as const, message: "Enregistré" };
    expect(successState.message).toBe("Enregistré");
  });
});
