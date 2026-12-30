// Décompose le score (0-100) en ses composantes, pour affichage uniquement.
// Ne recalcule PAS le score — il reste celui stocké en base — et ne change rien
// à la formule (P1-2 de l'audit : "propose un score plus discriminant" reste à
// proposer, pas à implémenter sans accord du propriétaire).
//
// Les seuils ci-dessous doivent rester synchronisés avec data-pipeline/scripts/
// ingest.py (score_row) et rescore.py (compute_age_scores).
export type ScoreBreakdownInput = {
  score: number | null;
  annees_detention: number | null;
  nb_logements: number | null;
  evaluation_municipale: number | null;
  is_societe: boolean | null;
};

export type ScoreBreakdown = {
  detention: number;
  age: number;
  logements: number;
  evaluation: number;
  societe: number;
  total: number;
};

function detentionPoints(annees: number | null): number {
  const a = annees ?? 0;
  if (a >= 25) return 40;
  if (a >= 15) return 25;
  if (a >= 10) return 15;
  if (a >= 5) return 5;
  return 0;
}

function logementsPoints(nb: number | null): number {
  return nb != null && nb >= 2 && nb <= 6 ? 15 : 0;
}

function evaluationPoints(evaluation: number | null): number {
  const v = evaluation ?? 0;
  if (v >= 1_000_000) return 15;
  if (v >= 500_000) return 10;
  return 0;
}

export function scoreBreakdown(p: ScoreBreakdownInput): ScoreBreakdown {
  const total = p.score ?? 0;
  const detention = detentionPoints(p.annees_detention);
  const logements = logementsPoints(p.nb_logements);
  const evaluation = evaluationPoints(p.evaluation_municipale);
  const societe = p.is_societe ? 10 : 0;
  // L'âge du bâtiment (percentile par secteur) n'est pas stocké séparément : on
  // le déduit par le reste, ce qui reste exact puisque les 5 composantes somment
  // au score total (40+20+15+15+10=100, jamais plafonné en pratique).
  const age = Math.max(0, Math.min(20, total - detention - logements - evaluation - societe));
  return { detention, age, logements, evaluation, societe, total };
}
