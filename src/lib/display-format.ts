// Normalise l'affichage de valeurs brutes issues de la base (MAMH, scraping,
// enum interne) qui arrivent en MAJUSCULES ou en code postal plus/moins valide
// (P2-7, P2-8 de l'audit). Ne touche jamais aux données stockées, seulement
// à leur rendu.

const STREET_TYPES: Record<string, string> = {
  RU: "rue", RUE: "rue",
  BO: "boulevard", BOUL: "boulevard",
  CH: "chemin",
  AV: "avenue", AVE: "avenue",
  PL: "place",
  CR: "croissant", CRX: "croissant",
  RG: "rang",
  ALL: "allée",
  IMP: "impasse",
  PROM: "promenade",
  MTEE: "montée",
  TSSE: "terrasse",
  CRS: "cours",
};

const DIRECTIONS: Record<string, string> = { O: "Ouest", E: "Est", N: "Nord", S: "Sud" };

function titleCaseWord(word: string): string {
  if (/\d/.test(word)) return word; // numéro de porte, plage (ex: 423-427) : inchangé
  return word
    .split("-")
    .map((part) => (part.length === 0 ? part : part[0].toUpperCase() + part.slice(1).toLowerCase()))
    .join("-");
}

/** "45 RU GODON O" → "45, rue Godon Ouest". Type de voie inconnu : casse les mots sans rien traduire. */
export function formatAdresse(raw: string | null | undefined): string {
  if (!raw) return "";
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return tokens.map(titleCaseWord).join(" ");

  const [numero, maybeType, ...rest] = tokens;
  const streetType = STREET_TYPES[maybeType.toUpperCase().replace(/\.$/, "")];
  if (!streetType) return tokens.map(titleCaseWord).join(" ");

  let nameTokens = rest;
  let direction = "";
  const last = nameTokens[nameTokens.length - 1]?.toUpperCase();
  if (last && DIRECTIONS[last]) {
    direction = DIRECTIONS[last];
    nameTokens = nameTokens.slice(0, -1);
  }

  const name = nameTokens.map(titleCaseWord).join(" ");
  const base = `${numero}, ${streetType}${name ? ` ${name}` : ""}`;
  return direction ? `${base} ${direction}` : base;
}

/** "CONDO/APPARTEMENT" → "Condo/appartement" (casse phrase, pas Title Case). */
export function toSentenceCase(raw: string | null | undefined): string {
  if (!raw) return "";
  const lower = raw.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Un vrai FSA/code postal canadien commence par lettre-chiffre-lettre (ex: H2S).
 * Avant géocodage, code_postal contient parfois le nom de la région en minuscules
 * (ex: "laurentides") — ça ne matche jamais ce motif, donc s'affiche "—" plutôt
 * qu'un faux code postal (P2-8 de l'audit). */
export function isPlausiblePostalCode(cp: string | null | undefined): boolean {
  if (!cp) return false;
  return /^[A-Za-z]\d[A-Za-z]/.test(cp.trim());
}

export function formatCodePostal(cp: string | null | undefined): string {
  return isPlausiblePostalCode(cp) ? cp!.trim().toUpperCase() : "—";
}
