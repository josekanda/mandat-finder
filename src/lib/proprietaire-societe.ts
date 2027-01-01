export const SOURCES_PROPRIETAIRE = ["Rôle d'évaluation", "Registre foncier", "REQ", "Autre"] as const;
export type SourceProprietaire = (typeof SOURCES_PROPRIETAIRE)[number];

export function sanitizeNeq(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[\s-]/g, "");
}

export function isValidNeq(raw: string | null | undefined): boolean {
  const neq = sanitizeNeq(raw);
  return /^(11|33)\d{8}$/.test(neq);
}

export function sanitizeText(raw: string | null | undefined, maxLength: number): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

export function formatEnveloppe(nomSociete: string, adressePostale: string | null | undefined): string {
  const adresse = (adressePostale ?? "").trim();
  return adresse ? `${nomSociete}\n${adresse}` : nomSociete;
}

export function todayInToronto(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
}
