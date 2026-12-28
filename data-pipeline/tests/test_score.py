import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))

from ingest import score_row, normalize_and_join

BASE = {"annees_detention": 0, "nb_logements": 1, "evaluation_municipale": 0, "is_societe": False}


def test_detention_5_a_9_ans():
    row = {**BASE, "annees_detention": 7}
    assert score_row(row) == 5


def test_detention_10_a_14_ans():
    row = {**BASE, "annees_detention": 12}
    assert score_row(row) == 15


def test_detention_15_a_24_ans():
    row = {**BASE, "annees_detention": 20}
    assert score_row(row) == 25


def test_detention_25_ans_et_plus():
    row = {**BASE, "annees_detention": 30}
    assert score_row(row) == 40


def test_age_score_passe_en_parametre():
    row = {**BASE}
    assert score_row(row, age_score=20) == 20
    assert score_row(row, age_score=10) == 10
    assert score_row(row, age_score=0) == 0


def test_plex_2_a_6_logements():
    row = {**BASE, "nb_logements": 4}
    assert score_row(row) == 15


def test_evaluation_500k():
    row = {**BASE, "evaluation_municipale": 600_000}
    assert score_row(row) == 10


def test_evaluation_1m_et_plus():
    row = {**BASE, "evaluation_municipale": 1_200_000}
    assert score_row(row) == 15


def test_societe():
    row = {**BASE, "is_societe": True}
    assert score_row(row) == 10


def test_aucun_signal():
    row = {**BASE}
    assert score_row(row) == 0


def test_score_plafonne_a_100():
    row = {
        "annees_detention": 30,
        "nb_logements": 4,
        "evaluation_municipale": 1_200_000,
        "is_societe": True,
    }
    assert score_row(row, age_score=20) == 100


def test_normalize_and_join_empty_mamh():
    import pandas as pd
    empty = pd.DataFrame()
    cad = pd.DataFrame(columns=["code_postal", "adresse", "annees_detention"])
    trans = pd.DataFrame(columns=["code_postal", "adresse", "prix_transaction"])
    req = pd.DataFrame(columns=["code_postal", "adresse", "is_societe"])
    result = normalize_and_join(empty, cad, trans, req)
    assert result.empty
