"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ProspectListItem } from "@/app/(app)/prospects/page";
import { formatAdresse, formatCodePostal } from "@/lib/display-format";
import { formatStatut } from "@/lib/prospect-suivi";

type SortKey = "adresse" | "code_postal" | "municipalite" | "score" | "annee_construction" | "statut";
type SortDirection = "asc" | "desc";

function compareValues(a: string | number | null, b: string | number | null) {
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "fr", { sensitivity: "base" });
}

function scoreBadgeClass(score: number | null) {
  const s = score ?? 0;
  if (s >= 80) return "bg-[#C9A84C]/20 text-[#C9A84C] border border-[#C9A84C]/30";
  if (s >= 60) return "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25";
  return "bg-[#1C1C1C] text-[#777] border border-[#272727]";
}

// Badges de signaux : donne un aperçu de ce qui contribue au score (détention,
// 2-6 logements, évaluation, société) sans exposer la formule elle-même (P1-2 :
// on ne change pas le calcul du score ici, juste sa lisibilité).
function signalBadges(p: ProspectListItem) {
  const badges: string[] = [];
  if ((p.annees_detention ?? 0) >= 25) badges.push("25 ans et +");
  else if ((p.annees_detention ?? 0) >= 10) badges.push(`${p.annees_detention} ans`);
  if (p.nb_logements != null && p.nb_logements >= 2 && p.nb_logements <= 6) badges.push("2-6 log.");
  if ((p.evaluation_municipale ?? 0) >= 500_000) badges.push("Éval. élevée");
  if (p.is_societe) badges.push("Société");
  return badges;
}

function exportCsv(prospects: ProspectListItem[]) {
  const headers = [
    "id", "adresse", "code_postal", "municipalite", "score", "annee_construction",
    "annees_detention", "nb_logements", "evaluation_municipale", "is_societe", "statut",
  ];
  const rows = prospects.map((p) =>
    [
      p.id, p.adresse ?? "", p.code_postal ?? "", p.municipalite ?? "", p.score ?? "",
      p.annee_construction ?? "", p.annees_detention ?? "", p.nb_logements ?? "",
      p.evaluation_municipale ?? "", p.is_societe ? "oui" : "non", p.statut ?? "",
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  // BOM UTF-8 : sans lui, Excel (Windows) interprète le fichier en Latin-1 et
  // affiche les accents comme des caractères brouillés (P2-10 de l'audit).
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `prospects-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ProspectsTable({
  prospects,
  hoveredId = null,
  onHover,
}: {
  prospects: ProspectListItem[];
  hoveredId?: string | null;
  onHover?: (id: string | null) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  function handleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setSortDirection(nextKey === "score" ? "desc" : "asc");
  }

  // Le tri ne s'applique qu'à la page courante : la liste est paginée côté
  // serveur (P1-1), donc trier au-delà de la page affichée nécessiterait un tri
  // serveur — hors scope de ce correctif.
  const sortedProspects = useMemo(() => {
    const copy = [...prospects];
    copy.sort((a, b) => {
      const result = compareValues(a[sortKey], b[sortKey]);
      return sortDirection === "asc" ? result : -result;
    });
    return copy;
  }, [prospects, sortDirection, sortKey]);

  const sortableHeaders: Array<{ key: SortKey; label: string }> = [
    { key: "adresse", label: "Adresse" },
    { key: "code_postal", label: "CP" },
    { key: "municipalite", label: "Municipalité" },
    { key: "score", label: "Score" },
    { key: "annee_construction", label: "Construit en" },
    { key: "statut", label: "Pipeline" },
  ];
  const columnCount = sortableHeaders.length + 1; // + colonne Signaux (non triable)

  return (
    <div className="overflow-hidden rounded-2xl border border-[#272727] bg-[#141414] shadow-sm">
      <div className="flex items-center justify-between border-b border-[#272727] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-[#F0F0F0]">Liste triable</h2>
          <p className="mt-1 text-sm text-[#777]">
            Survolez une ligne pour centrer la carte.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportCsv(sortedProspects)}
          className="rounded-lg border border-[#272727] px-3 py-2 text-sm font-medium text-[#999] transition hover:border-[#C9A84C] hover:text-[#C9A84C]"
        >
          Exporter CSV
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-[#1C1C1C] text-left text-[#777]">
            <tr>
              {sortableHeaders.map((header) => (
                <th key={header.key} className="px-5 py-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSort(header.key)}
                    className="inline-flex items-center gap-2 text-left hover:text-[#F0F0F0]"
                  >
                    <span>{header.label}</span>
                    <span className="text-xs text-[#777]">
                      {sortKey === header.key ? (sortDirection === "asc" ? "↑" : "↓") : "↕"}
                    </span>
                  </button>
                </th>
              ))}
              <th className="px-5 py-3 font-medium">Signaux</th>
            </tr>
          </thead>

          <tbody>
            {sortedProspects.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="px-5 py-10 text-center text-[#777]">
                  Aucun prospect à afficher pour le moment.
                </td>
              </tr>
            ) : (
              sortedProspects.map((prospect) => {
                const isHovered = hoveredId === prospect.id;
                const hasCoords =
                  typeof prospect.latitude === "number" &&
                  typeof prospect.longitude === "number";

                return (
                  <tr
                    key={prospect.id}
                    className={`border-t border-[#1C1C1C] transition-colors ${
                      isHovered ? "bg-[#1A1A1A]" : hasCoords ? "cursor-pointer hover:bg-[#1A1A1A]" : ""
                    }`}
                    onMouseEnter={() => hasCoords && onHover?.(prospect.id)}
                    onMouseLeave={() => onHover?.(null)}
                  >
                    <td className="px-5 py-4">
                      <Link
                        href={`/prospects/${prospect.id}`}
                        className="font-medium text-[#F0F0F0] hover:text-[#C9A84C] hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {prospect.adresse ? formatAdresse(prospect.adresse) : "Adresse inconnue"}
                      </Link>
                      {!hasCoords && (
                        <span className="ml-2 text-xs text-[#777]">sans GPS</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-[#777]">{formatCodePostal(prospect.code_postal)}</td>
                    <td className="px-5 py-4 text-[#777]">{prospect.municipalite ?? "—"}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${scoreBadgeClass(prospect.score)}`}>
                        {prospect.score ?? "—"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-[#777]">{prospect.annee_construction ?? "—"}</td>
                    <td className="px-5 py-4 text-[#777]">{formatStatut(prospect.statut)}</td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1">
                        {signalBadges(prospect).map((b) => (
                          <span key={b} className="rounded-full border border-[#272727] bg-[#1C1C1C] px-2 py-0.5 text-xs text-[#999]">
                            {b}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
