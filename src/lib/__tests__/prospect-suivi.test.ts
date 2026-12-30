// src/lib/__tests__/prospect-suivi.test.ts
import { describe, it, expect } from "vitest";
import { mergeProspectSuivi, engagedProspectIds, groupIdsByEngagedStatut } from "../prospect-suivi";

describe("mergeProspectSuivi", () => {
  it("applique le statut découvert et notes null quand aucune ligne de suivi n'existe", () => {
    const prospects = [{ id: "p1", adresse: "123 rue Test" }];
    const result = mergeProspectSuivi(prospects, []);
    expect(result).toEqual([{ id: "p1", adresse: "123 rue Test", statut: "découvert", notes: null }]);
  });

  it("applique le statut et les notes de la ligne de suivi correspondante", () => {
    const prospects = [{ id: "p1", adresse: "123 rue Test" }];
    const suivi = [{ prospect_id: "p1", statut: "contacté", notes: "Appelé le 12" }];
    const result = mergeProspectSuivi(prospects, suivi);
    expect(result).toEqual([{ id: "p1", adresse: "123 rue Test", statut: "contacté", notes: "Appelé le 12" }]);
  });

  it("isole le suivi par agence : une ligne de suivi d'une autre agence (absente de la liste passée) n'affecte rien", () => {
    const prospects = [{ id: "p1" }, { id: "p2" }];
    // Seul le suivi de l'agence courante est passé à la fonction — celui d'une autre agence
    // sur le même prospect n'apparaîtrait jamais dans ce tableau (responsabilité de l'appelant,
    // qui filtre déjà par agence_id côté requête). Ce test vérifie que p2, sans suivi, reste
    // "découvert" même quand p1 a du suivi.
    const suivi = [{ prospect_id: "p1", statut: "rdv", notes: null }];
    const result = mergeProspectSuivi(prospects, suivi);
    expect(result[0].statut).toBe("rdv");
    expect(result[1].statut).toBe("découvert");
  });
});

describe("engagedProspectIds", () => {
  it("retourne uniquement les prospects avec un statut engagé (pas 'découvert')", () => {
    const suivi = [
      { prospect_id: "p1", statut: "contacté" },
      { prospect_id: "p2", statut: "rdv" },
      { prospect_id: "p3", statut: "mandat signé" },
      { prospect_id: "p4", statut: "découvert" },
    ];
    expect(engagedProspectIds(suivi)).toEqual(["p1", "p2", "p3"]);
  });

  it("retourne un tableau vide quand aucune ligne de suivi n'existe (P0-3 : regression)", () => {
    // Reproduit le bug : un prospect jamais touché n'a aucune ligne en base, donc
    // filtrer sur statut = 'découvert' via .eq() ne trouvait jamais rien. La bonne
    // approche est d'exclure les ids retournés ici, pas de chercher une ligne explicite.
    expect(engagedProspectIds([])).toEqual([]);
  });
});

describe("groupIdsByEngagedStatut", () => {
  it("regroupe les ids par statut engagé (P0-2 : source unique pour KPI et graphique)", () => {
    const suivi = [
      { prospect_id: "p1", statut: "contacté" },
      { prospect_id: "p2", statut: "rdv" },
      { prospect_id: "p3", statut: "contacté" },
      { prospect_id: "p4", statut: "mandat signé" },
    ];
    expect(groupIdsByEngagedStatut(suivi)).toEqual({
      "contacté": ["p1", "p3"],
      "rdv": ["p2"],
      "mandat signé": ["p4"],
    });
  });

  it("ignore les lignes 'découvert' explicites (le complément se calcule ailleurs)", () => {
    const suivi = [{ prospect_id: "p1", statut: "découvert" }];
    expect(groupIdsByEngagedStatut(suivi)).toEqual({
      "contacté": [], "rdv": [], "mandat signé": [],
    });
  });
});
