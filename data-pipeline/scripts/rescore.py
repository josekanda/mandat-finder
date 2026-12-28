"""
Recalcule le score pour TOUS les prospects en base selon l'algorithme courant.
Utile après un changement de pondération (ex: ajout critère éval. > 500k$).

Grille sur 100 :
  - Durée de détention (40) : 5-9 ans=5, 10-14 ans=15, 15-24 ans=25, 25 ans et plus=40
  - Âge du bâtiment (20)    : 25% les plus vieux du secteur=20, 25% suivants=10, autres=0
    (secteur = code postal à 3 caractères ; percentile calculé sur tout le jeu de
    données filtré, car il faut comparer chaque bâtiment aux autres de son secteur)
  - 2 à 6 logements (15)    : Oui=15
  - Évaluation (15)         : >= 500k$=10, >= 1M$=15
  - Propriétaire société (10): Oui=10

Usage :
  python scripts/rescore.py               # rescores toutes les propriétés
  python scripts/rescore.py --dry-run     # affiche sans écrire
  python scripts/rescore.py --region montreal   # une seule région
"""
import os
import sys
import argparse
from pathlib import Path
from dotenv import load_dotenv
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR.parents[0] / ".env")
sys.path.insert(0, str(BASE_DIR / "scripts"))

from ingest import score_row  # noqa: E402

FETCH_PAGE_SIZE = 1000
UPDATE_BATCH_SIZE = 500

FETCH_COLUMNS = (
    "id, annee_construction, annees_detention, evaluation_municipale, "
    "is_societe, nb_logements, score, code_postal"
)


def make_supa():
    from supabase import create_client
    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])


def fetch_all(region: str | None) -> pd.DataFrame:
    """Pagination par curseur sur id (pas OFFSET) : les ids d'une région sont
    entrelacés avec ceux des autres régions sur toute la table, donc un OFFSET
    élevé force Postgres à scanner des millions de lignes non pertinentes et
    finit par timeout. Avancer avec id > cursor reste rapide à chaque page."""
    rows = []
    cursor_id = 0
    while True:
        supa = make_supa()
        q = supa.table("prospects").select(FETCH_COLUMNS).gt("id", cursor_id)
        if region:
            q = q.eq("region_administrative", region)
        result = q.order("id").limit(FETCH_PAGE_SIZE).execute()
        batch = result.data or []
        if not batch:
            break
        rows.extend(batch)
        cursor_id = max(r["id"] for r in batch)
        print(f"  ...{len(rows):,} propriétés chargées", flush=True)
    return pd.DataFrame(rows)


def compute_age_scores(df: pd.DataFrame) -> pd.Series:
    """25% les plus vieux du secteur = 20 pts, 25% suivants = 10 pts, autres = 0."""
    secteur = df["code_postal"].fillna("").str.slice(0, 3)
    rank_pct = df.groupby(secteur)["annee_construction"].rank(pct=True, na_option="keep")

    def to_points(pct):
        if pd.isna(pct):
            return 0
        if pct <= 0.25:
            return 20
        if pct <= 0.50:
            return 10
        return 0

    return rank_pct.apply(to_points)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Simuler sans écrire")
    parser.add_argument("--region", default=None,
                        help="Filtrer par région (ex: Montréal, Laval, Laurentides)")
    args = parser.parse_args()

    print("Chargement des propriétés...")
    df = fetch_all(args.region)
    total_count = len(df)

    if total_count == 0:
        print("Aucune propriété trouvée avec ce filtre.")
        return

    print(f"Propriétés à rescorer : {total_count:,}")
    if args.region:
        print(f"Filtre région         : {args.region}")
    print(f"Mode                  : {'dry-run' if args.dry_run else 'production'}")
    print(f"\nCalcul des percentiles d'âge par secteur...\n{'─' * 60}")

    df["age_score"] = compute_age_scores(df)
    df["new_score"] = df.apply(
        lambda row: score_row(row, age_score=row["age_score"]), axis=1
    )

    changed = df[df["new_score"] != df["score"]]
    print(f"Scores modifiés       : {len(changed):,}")

    if not args.dry_run and len(changed) > 0:
        supa = make_supa()
        records = changed[["id", "new_score", "code_postal"]].rename(
            columns={"new_score": "score"}
        )
        records["code_postal"] = records["code_postal"].fillna("")
        updates = records.to_dict(orient="records")

        for i in range(0, len(updates), UPDATE_BATCH_SIZE):
            batch = updates[i:i + UPDATE_BATCH_SIZE]
            supa = make_supa()
            supa.table("prospects").upsert(batch, on_conflict="id").execute()
            print(f"[Lot {i // UPDATE_BATCH_SIZE + 1:>4}] "
                  f"{min(i + UPDATE_BATCH_SIZE, len(updates)):>6}/{len(updates):>6} écrits",
                  flush=True)

    print(f"\n{'─' * 60}")
    print(f"✓ Rescore terminé")
    print(f"  Propriétés traitées  : {total_count:,}")
    print(f"  Scores modifiés      : {len(changed):,}")
    if args.dry_run:
        print("  (dry-run — aucune écriture)")


if __name__ == "__main__":
    main()
