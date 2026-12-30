"""
Géocode les prospects sans coordonnées GPS directement depuis Supabase.
Peut être stoppé et repris — le cache JSON et la liste des IDs tentés persistent.

Usage :
  python scripts/geocode_prospects.py               # traite tous sans coords
  python scripts/geocode_prospects.py --batch 200   # par lots de 200
  python scripts/geocode_prospects.py --dry-run     # affiche sans écrire
  python scripts/geocode_prospects.py --reset-skip  # recommence même les adresses déjà tentées
  python scripts/geocode_prospects.py --region Montérégie  # limiter à une région
"""
import os
import json
import time
import argparse
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
GEOCODE_CACHE_FILE  = BASE_DIR / "geocode_cache.json"
GEOCODE_SKIP_FILE   = BASE_DIR / "geocode_skip_ids.json"   # IDs déjà tentés → ne plus refetcher


def _use_region_scoped_files(region: str | None) -> None:
    """Isole cache/skip par région quand plusieurs jobs tournent en parallèle
    (ex: Laval + Laurentides + Montréal en même temps) : sans ça, chaque process
    recharge puis réécrit le même fichier JSON en entier, et le dernier à
    sauvegarder efface silencieusement le progrès des autres (perte de données
    locales — pas en base, mais ça fait retenter inutilement des adresses déjà
    traitées par un autre job)."""
    global GEOCODE_CACHE_FILE, GEOCODE_SKIP_FILE
    if not region:
        return
    suffix = region.lower().replace(" ", "_").replace("é", "e").replace("è", "e")
    GEOCODE_CACHE_FILE = BASE_DIR / f"geocode_cache_{suffix}.json"
    GEOCODE_SKIP_FILE = BASE_DIR / f"geocode_skip_ids_{suffix}.json"

from dotenv import load_dotenv
load_dotenv(BASE_DIR.parents[0] / ".env")

# ─── Cache géocodage ──────────────────────────────────────────────────────────

def _load_cache() -> dict:
    if GEOCODE_CACHE_FILE.exists():
        try:
            return json.loads(GEOCODE_CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}

def _save_cache(cache: dict) -> None:
    GEOCODE_CACHE_FILE.write_text(
        json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8"
    )

# ─── Liste des IDs déjà tentés (évite la boucle infinie sur les échecs) ───────

def _load_skip() -> set:
    if GEOCODE_SKIP_FILE.exists():
        try:
            return set(json.loads(GEOCODE_SKIP_FILE.read_text(encoding="utf-8")))
        except Exception:
            return set()
    return set()

def _save_skip(skip_ids: set) -> None:
    GEOCODE_SKIP_FILE.write_text(
        json.dumps(sorted(skip_ids), ensure_ascii=False), encoding="utf-8"
    )

# ─── Normalisation des adresses MAMH ──────────────────────────────────────────

_ABBREV = {
    "RU": "Rue", "AV": "Avenue", "BD": "Boulevard", "CH": "Chemin",
    "PL": "Place", "CR": "Croissant", "MT": "Montée", "RG": "Rang",
    "RTE": "Route", "TER": "Terrasse", "AM": "Allée", "IMP": "Impasse",
    "BO": "Boulevard", "DR": "Drive", "TL": "Trail", "QU": "Quai",
}

# Suffixes directionnels en fin d'adresse
_DIR_SUFFIX = {"E": "Est", "O": "Ouest", "N": "Nord", "S": "Sud", "SO": "Sud-Ouest", "NO": "Nord-Ouest"}

def _expand(adresse: str) -> str:
    parts = adresse.split()
    if not parts:
        return adresse
    # Expansion du type de voie (2e mot en général)
    expanded = [_ABBREV.get(p.upper(), p) for p in parts]
    # Expansion du suffixe directionnel (dernier mot)
    last = expanded[-1].upper()
    if last in _DIR_SUFFIX:
        expanded[-1] = _DIR_SUFFIX[last]
    return " ".join(expanded)

_QC_LAT = (44.9, 62.6)
_QC_LON = (-79.8, -57.1)

def _in_quebec(lat: float, lon: float) -> bool:
    return _QC_LAT[0] <= lat <= _QC_LAT[1] and _QC_LON[0] <= lon <= _QC_LON[1]

# ─── Géocodage Nominatim (requests = HTTP/1.1 pur, pas de HTTP/2) ─────────────

def geocode_one(adresse: str, ville: str, cache: dict, sleep_seconds: float = 1.1) -> tuple:
    import requests

    key = f"{adresse}|{ville}"
    if key in cache:
        c = cache[key]
        return (c[0], c[1], c[2])

    expanded = _expand(adresse)
    # Essayer deux formulations : avec numéro complet, puis sans numéro de plage
    queries = [f"{expanded}, {ville}, Québec, Canada"]
    # Si numéro de plage (ex: 423-427), tenter aussi avec le premier numéro seul
    first_token = expanded.split()[0] if expanded else ""
    if "-" in first_token:
        single_num = first_token.split("-")[0]
        queries.append(f"{expanded.replace(first_token, single_num, 1)}, {ville}, Québec, Canada")

    result = (None, None, None)

    for query in queries:
        for attempt in range(3):
            try:
                r = requests.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"q": query, "format": "json", "addressdetails": 1, "limit": 1},
                    headers={"User-Agent": "MandatFinderQuebec/1.0 contact@mandat-finder.ca"},
                    timeout=15,
                )
                r.raise_for_status()
                hits = r.json()
                if hits:
                    h = hits[0]
                    lat, lon = float(h["lat"]), float(h["lon"])
                    if _in_quebec(lat, lon):
                        result = (lat, lon, h.get("address", {}).get("postcode"))
                break
            except (requests.ConnectionError, requests.Timeout):
                wait = 10 * (attempt + 1)
                print(f"\n  ↺ Réseau (tentative {attempt+1}/3), retry dans {wait}s…", flush=True)
                time.sleep(wait)
            except Exception as e:
                print(f"\n  ✗ {adresse[:35]} — {e}", flush=True)
                break
        if result != (None, None, None):
            break  # succès avec cette formulation

    cache[key] = list(result)
    time.sleep(sleep_seconds)
    return result

# ─── Supabase : client frais à chaque lot (évite saturation HTTP/2) ───────────

def _make_supa():
    from supabase import create_client
    return create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])


def _retry(fn, attempts: int = 5):
    """Réessaie un appel Supabase en absorbant les coupures réseau transitoires
    (ex: WinError 10054 / httpx.ReadError) qui sinon tuent le job de plusieurs heures."""
    for attempt in range(attempts):
        try:
            return fn()
        except Exception as e:
            if attempt == attempts - 1:
                raise
            wait = 5 * (attempt + 1)
            print(f"\n  ↺ Supabase réseau ({type(e).__name__}), retry dans {wait}s…", flush=True)
            time.sleep(wait)


def process_batch(
    batch_size: int,
    dry_run: bool,
    cache: dict,
    skip_ids: set,
    session_total: int,
    session_geocoded: int,
    region: str | None = None,
    cursor_id: int | None = None,
    sleep_seconds: float = 1.1,
) -> tuple[int, int, bool, int | None]:
    """Crée un client Supabase frais, traite un lot. Retourne (traités, géocodés, terminé, nouveau curseur).

    cursor_id avance strictement vers le bas de l'espace des id (id < cursor_id) à
    chaque appel, indépendamment des IDs déjà tentés (skip_ids). Sans ça, une fois que
    les ~600 lignes au sommet de la fenêtre (triée par id desc) sont toutes des échecs
    déjà tentés (latitude toujours null mais skip_ids les exclut côté client), la
    requête SQL continue de renvoyer exactement les mêmes lignes à chaque appel — la
    liste filtrée est alors vide et on déclare "terminé" à tort alors qu'il reste des
    dizaines de milliers de lignes plus bas dans l'espace des id.
    """
    supa = _make_supa()

    # Récupère un plus grand pool pour filtrer les IDs déjà tentés localement
    fetch_limit = max(batch_size * 3, 600)
    query = supa.table("prospects") \
        .select("id, adresse, municipalite, code_postal") \
        .is_("latitude", "null")
    if region:
        query = query.eq("region_administrative", region)
    if cursor_id is not None:
        query = query.lt("id", cursor_id)
    query = query.order("id", desc=True).limit(fetch_limit)
    result = _retry(query.execute)

    all_prospects = result.data or []

    if not all_prospects:
        return 0, 0, True, cursor_id  # Plus rien à traiter, quel que soit skip_ids

    new_cursor = min(p["id"] for p in all_prospects)

    # Exclure les IDs déjà tentés
    prospects = [p for p in all_prospects if p["id"] not in skip_ids][:batch_size]

    if not prospects:
        # Fenêtre entièrement composée d'échecs déjà tentés — pas "terminé", juste
        # rien à faire ici ; le curseur avance pour que le prochain appel regarde
        # plus bas dans l'espace des id.
        return 0, 0, False, new_cursor

    geocoded = 0
    skipped  = 0
    pending_upsert: list[dict] = []  # accumulés, envoyés en un seul appel Supabase

    for i, p in enumerate(prospects, 1):
        adresse = p.get("adresse") or ""
        ville   = p.get("municipalite") or "Montréal"

        print(f"[{session_total + i:>6}] {adresse[:60]:<60}", end="\r", flush=True)

        if not adresse:
            skip_ids.add(p["id"])
            skipped += 1
            continue

        lat, lon, postal = geocode_one(adresse, ville, cache, sleep_seconds)

        if lat is not None:
            # code_postal : priorité au code Nominatim, sinon garder la valeur existante
            cp = postal or p.get("code_postal") or ""
            row: dict = {"id": p["id"], "latitude": lat, "longitude": lon, "code_postal": cp}
            pending_upsert.append(row)
            geocoded += 1

        skip_ids.add(p["id"])

        if (session_total + i) % 50 == 0:
            _save_cache(cache)
            _save_skip(skip_ids)
            total_done = session_geocoded + geocoded
            pct = round(total_done / (session_total + i) * 100) if (session_total + i) > 0 else 0
            print(f"\n  → {total_done} géocodés ({pct}% de succès) | {len(skip_ids)} IDs tentés")

    # Mise à jour ligne par ligne (plutôt qu'un upsert groupé) — un UPDATE sur des
    # colonnes nommées via .eq("id", ...) n'a jamais besoin de satisfaire les
    # contraintes NOT NULL des colonnes qu'il ne touche pas, contrairement à un
    # upsert qui peut tenter un chemin INSERT. Même pattern que
    # src/app/api/geocode/[id]/route.ts.
    if pending_upsert and not dry_run:
        supa = _make_supa()
        for row in pending_upsert:
            update = supa.table("prospects").update({
                "latitude": row["latitude"],
                "longitude": row["longitude"],
                "code_postal": row["code_postal"],
            }).eq("id", row["id"])
            _retry(update.execute)

    _save_cache(cache)
    _save_skip(skip_ids)
    return len(prospects), geocoded, False, new_cursor


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch",      type=int,  default=200, help="Taille de chaque lot")
    parser.add_argument("--dry-run",    action="store_true",    help="Simuler sans écrire dans Supabase")
    parser.add_argument("--reset-skip", action="store_true",    help="Recommencer même les adresses déjà tentées")
    parser.add_argument("--region",     type=str,  default=None, help="Limiter à une region_administrative (ex: Montérégie)")
    parser.add_argument("--sleep",      type=float, default=1.1, help="Délai (s) entre requêtes Nominatim — à augmenter si plusieurs régions tournent en parallèle, pour garder le total sous 1 req/s (politique Nominatim)")
    args = parser.parse_args()

    _use_region_scoped_files(args.region)

    if args.reset_skip and GEOCODE_SKIP_FILE.exists():
        GEOCODE_SKIP_FILE.unlink()
        print("⚠  Liste des IDs tentés effacée — recommence depuis le début.")

    def _count_query():
        q = _make_supa().table("prospects").select("id", count="exact").is_("latitude", "null")
        if args.region:
            q = q.eq("region_administrative", args.region)
        return _retry(q.execute)

    count_result = _count_query()
    total_sans_coords = count_result.count or 0

    if total_sans_coords == 0:
        print("✓ Tous les prospects sont déjà géocodés.")
        return

    skip_ids = _load_skip()
    eta_h = round(total_sans_coords * args.sleep / 3600, 1)
    print(f"Prospects sans coordonnées : {total_sans_coords}")
    print(f"IDs déjà tentés (skip)     : {len(skip_ids)}")
    print(f"Durée estimée totale       : ~{eta_h}h (sleep={args.sleep}s)")
    print(f"Mode                       : {'dry-run' if args.dry_run else 'production'}")
    print(f"\nDémarrage — Ctrl+C pour arrêter proprement\n{'─' * 60}")

    cache = _load_cache()
    session_processed = 0
    session_geocoded  = 0
    cursor_id: int | None = None
    lot = 1

    try:
        while True:
            try:
                print(f"\n[Lot {lot}]", flush=True)
                processed, geocoded, done, cursor_id = process_batch(
                    args.batch, args.dry_run, cache, skip_ids,
                    session_processed, session_geocoded,
                    region=args.region, cursor_id=cursor_id,
                    sleep_seconds=args.sleep,
                )
            except KeyboardInterrupt:
                raise
            except Exception as e:
                # Panne réseau prolongée ayant épuisé les retries de _retry() :
                # on n'abandonne pas un job de plusieurs heures pour un aléa
                # transitoire. Progrès déjà sauvegardé dans process_batch.
                print(f"\n  ✗ Lot échoué ({type(e).__name__}: {e}) — retry dans 30s…", flush=True)
                time.sleep(30)
                continue

            session_processed += processed
            session_geocoded  += geocoded
            lot += 1

            if done:
                print("\n\n✓ Géocodage terminé — tous les prospects ont été traités.")
                break

            try:
                remaining_result = _count_query()
                remaining = remaining_result.count or 0
                print(f"\n  Sans coords : {remaining}", flush=True)
            except Exception as e:
                print(f"\n  ✗ Comptage échoué ({type(e).__name__}) — poursuite sans ETA.", flush=True)
                # skip_ids est partagé entre toutes les régions/exécutions : on ne
                # peut pas en déduire un "non encore tentés" fiable par région, donc
                # on ne s'en sert plus comme condition d'arrêt — seul le flag `done`
                # de process_batch (épuisement réel de l'espace des id) arrête la boucle.

    except KeyboardInterrupt:
        _save_cache(cache)
        _save_skip(skip_ids)
        remaining_result = _count_query()
        remaining = remaining_result.count or 0
        print(f"\n\n⏸  Arrêté proprement.")
        print(f"   Session : {session_geocoded}/{session_processed} géocodés")
        print(f"   Restants sans coords : {remaining}")

    print(f"\nCache : {len(cache)} entrées | Skip list : {len(skip_ids)} IDs")

if __name__ == "__main__":
    main()
