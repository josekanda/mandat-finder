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
  return (raw ?? "")
    .split("\n")
    .map((line) => line.trim().replace(/[^\S\n]+/g, " "))
    .join("\n")
    .trim()
    .slice(0, maxLength);
}

export function formatEnveloppe(nomSociete: string, adressePostale: string | null | undefined): string {
  const adresse = (adressePostale ?? "").trim();
  return adresse ? `${nomSociete}\n${adresse}` : nomSociete;
}

export function todayInToronto(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
}

export const NEQ_ERROR_MESSAGE = "Le NEQ doit compter 10 chiffres et commencer par 11 ou 33.";

export type ProprietaireInput = {
  nomSociete: string;
  adressePostale: string;
  neq: string;
  source: string;
  dateConsultation: string;
  nePasContacter: boolean;
};

export type ProprietaireValidation =
  | { valid: true; values: ProprietaireInput }
  | { valid: false; values: ProprietaireInput; message?: string; neqError?: string };

export type ProprietaireFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  neqError?: string;
  values?: ProprietaireInput;
};

export function validateProprietaireInput(raw: {
  nomSociete: string;
  adressePostale: string;
  neq: string;
  source: string;
  dateConsultation: string;
  nePasContacter: boolean;
}): ProprietaireValidation {
  const nomSociete = sanitizeText(raw.nomSociete, 200);
  const adressePostale = sanitizeText(raw.adressePostale, 500);
  const neq = raw.neq.trim() ? sanitizeNeq(raw.neq) : "";
  const values: ProprietaireInput = {
    nomSociete,
    adressePostale,
    neq,
    source: raw.source,
    dateConsultation: raw.dateConsultation,
    nePasContacter: raw.nePasContacter,
  };

  if (!nomSociete) return { valid: false, values, message: "Le nom de la société est requis." };
  if (!SOURCES_PROPRIETAIRE.includes(raw.source as SourceProprietaire))
    return { valid: false, values, message: "Source invalide." };
  if (!raw.dateConsultation) return { valid: false, values, message: "La date de consultation est requise." };
  if (neq && !isValidNeq(neq)) return { valid: false, values, neqError: NEQ_ERROR_MESSAGE };

  return { valid: true, values };
}
