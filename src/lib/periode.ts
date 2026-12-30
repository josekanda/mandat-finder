// src/lib/periode.ts
// Clé "2000-plus" plutôt que "2000+" : un "+" non encodé dans une URL est lu comme
// une espace par le parsing des query strings (convention x-www-form-urlencoded),
// ce qui cassait silencieusement le filtre (P0-4 de l'audit).
export type PeriodeKey = "pre1960" | "1960-1979" | "1980-1999" | "2000-plus";

export const PERIODE_LABELS: Record<PeriodeKey, string> = {
  "pre1960": "Pré-1960",
  "1960-1979": "1960–1979",
  "1980-1999": "1980–1999",
  "2000-plus": "2000+",
};

export const PERIODE_BUCKETS: { key: PeriodeKey; color: string; test: (annee: number) => boolean }[] = [
  { key: "pre1960",    color: "#ef4444", test: (y) => y <= 1960 },
  { key: "1960-1979",  color: "#f97316", test: (y) => y >= 1961 && y <= 1979 },
  { key: "1980-1999",  color: "#eab308", test: (y) => y >= 1980 && y <= 1999 },
  { key: "2000-plus",  color: "#10b981", test: (y) => y >= 2000 },
];

export function isPeriodeKey(value: string): value is PeriodeKey {
  return Object.prototype.hasOwnProperty.call(PERIODE_LABELS, value);
}

export function periodeRange(key: PeriodeKey): { gte?: number; lte?: number } {
  switch (key) {
    case "pre1960":     return { lte: 1960 };
    case "1960-1979":   return { gte: 1961, lte: 1979 };
    case "1980-1999":   return { gte: 1980, lte: 1999 };
    case "2000-plus":   return { gte: 2000 };
  }
}
