import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))

import pandas as pd
from rescore import compute_age_scores


def test_quartiles_dans_un_meme_secteur():
    df = pd.DataFrame({
        "code_postal": ["H2L1A1", "H2L2B2", "H2L3C3", "H2L4D4"],
        "annee_construction": [1950, 1980, 2000, 2010],
    })
    scores = compute_age_scores(df)
    assert scores.tolist() == [20, 10, 0, 0]


def test_secteurs_distincts_compares_separement():
    df = pd.DataFrame({
        "code_postal": ["H2L1A1", "H2L2B2", "J4K1A1", "J4K2B2"],
        "annee_construction": [1950, 2010, 1960, 2015],
    })
    scores = compute_age_scores(df)
    # Le plus vieux de chaque secteur (2 propriétés -> rank pct 0.5) obtient 10 pts
    assert scores.tolist() == [10, 0, 10, 0]


def test_annee_manquante_donne_zero():
    df = pd.DataFrame({
        "code_postal": ["H2L1A1", "H2L2B2", "H2L3C3", "J4K1A1"],
        "annee_construction": [1950, 1980, 2000, None],
    })
    scores = compute_age_scores(df)
    assert scores.tolist()[-1] == 0
