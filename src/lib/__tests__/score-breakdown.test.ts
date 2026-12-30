import { describe, it, expect } from "vitest";
import { scoreBreakdown } from "../score-breakdown";

describe("scoreBreakdown", () => {
  it("décompose un score maximal (tous les signaux présents)", () => {
    const result = scoreBreakdown({
      score: 100,
      annees_detention: 30,
      nb_logements: 4,
      evaluation_municipale: 1_200_000,
      is_societe: true,
    });
    expect(result).toEqual({ detention: 40, age: 20, logements: 15, evaluation: 15, societe: 10, total: 100 });
  });

  it("décompose un score sans aucun signal", () => {
    const result = scoreBreakdown({
      score: 0,
      annees_detention: 2,
      nb_logements: 1,
      evaluation_municipale: 100_000,
      is_societe: false,
    });
    expect(result).toEqual({ detention: 0, age: 0, logements: 0, evaluation: 0, societe: 0, total: 0 });
  });

  it("déduit l'âge du bâtiment par le reste", () => {
    // détention 10-14 ans (15 pts) + societe (10 pts) = 25, score total 35 → âge = 10
    const result = scoreBreakdown({
      score: 35,
      annees_detention: 12,
      nb_logements: null,
      evaluation_municipale: null,
      is_societe: true,
    });
    expect(result.detention).toBe(15);
    expect(result.societe).toBe(10);
    expect(result.age).toBe(10);
  });

  it("respecte les paliers de détention (5, 10, 15, 25 ans)", () => {
    expect(scoreBreakdown({ score: 0, annees_detention: 4, nb_logements: null, evaluation_municipale: null, is_societe: false }).detention).toBe(0);
    expect(scoreBreakdown({ score: 0, annees_detention: 5, nb_logements: null, evaluation_municipale: null, is_societe: false }).detention).toBe(5);
    expect(scoreBreakdown({ score: 0, annees_detention: 10, nb_logements: null, evaluation_municipale: null, is_societe: false }).detention).toBe(15);
    expect(scoreBreakdown({ score: 0, annees_detention: 15, nb_logements: null, evaluation_municipale: null, is_societe: false }).detention).toBe(25);
    expect(scoreBreakdown({ score: 0, annees_detention: 25, nb_logements: null, evaluation_municipale: null, is_societe: false }).detention).toBe(40);
  });

  it("respecte les paliers d'évaluation municipale (500k, 1M)", () => {
    expect(scoreBreakdown({ score: 0, annees_detention: null, nb_logements: null, evaluation_municipale: 499_999, is_societe: false }).evaluation).toBe(0);
    expect(scoreBreakdown({ score: 0, annees_detention: null, nb_logements: null, evaluation_municipale: 500_000, is_societe: false }).evaluation).toBe(10);
    expect(scoreBreakdown({ score: 0, annees_detention: null, nb_logements: null, evaluation_municipale: 1_000_000, is_societe: false }).evaluation).toBe(15);
  });

  it("ne retourne jamais age négatif même avec des données incohérentes", () => {
    const result = scoreBreakdown({
      score: 0,
      annees_detention: 30,
      nb_logements: 4,
      evaluation_municipale: 1_200_000,
      is_societe: true,
    });
    expect(result.age).toBe(0);
  });
});
