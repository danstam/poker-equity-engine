from __future__ import annotations

import pytest

import poker_api
from conftest import (
    OMIT,
    make_any_two_dense_range,
    make_exact_dense_range,
    make_exact_sparse_range,
    make_seats,
    make_trash_dense_range,
    valid_request,
)

EQUITY_URL = "/api/equity"
DENOM = poker_api.MONTE_CARLO_EQUITY_UNIT_DENOM
SEED = str(poker_api.MONTE_CARLO_DEFAULT_SEED)


def test_health_returns_ok(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_schema_version_in_success_response(client):
    resp = client.post(EQUITY_URL, json=valid_request())
    assert resp.status_code == 200
    assert resp.json()["schema_version"] == "equity_response_v2"


def test_status_ok_in_success_response(client):
    resp = client.post(EQUITY_URL, json=valid_request())
    assert resp.json()["status"] == "ok"


def test_request_id_echoed_verbatim(client):
    rid = "unique-req-id-a1b2c3d4-xyz"
    resp = client.post(EQUITY_URL, json=valid_request(request_id=rid))
    assert resp.json()["request_id"] == rid


def test_aa_vs_kk_preflop_hero_win_rate(client):
    payload = valid_request(
        trials=50000,
        seed=SEED,
        hero_cards=["As", "Ad"],
        seats=make_seats(active=[1], active_range=make_exact_sparse_range("Ks", "Kh")),
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    win_bp = resp.json()["result"]["hero"]["win_bp"]
    assert 7900 <= win_bp <= 8400, (
        f"AA vs KK win_bp={win_bp} outside expected range [7900, 8400]"
    )


@pytest.mark.parametrize("trials", [1000, 5000, 25000])
def test_accepted_trials_match_requested(client, trials):
    resp = client.post(EQUITY_URL, json=valid_request(trials=trials))
    assert resp.status_code == 200
    diag = resp.json()["result"]["diagnostics"]
    assert diag["requested_trials"] == trials
    assert diag["accepted_trials"] == trials


def test_equity_units_conservation_heads_up(client):
    trials = 20000
    payload = valid_request(trials=trials, seed=SEED, seats=make_seats(active=[1]))
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    result = resp.json()["result"]
    hero_units = int(result["hero"]["equity_units"])
    villain_units = sum(int(v["equity_units"]) for v in result["villains"])
    assert hero_units + villain_units == trials * DENOM


def test_equity_units_conservation_three_way(client):
    trials = 10000
    payload = valid_request(trials=trials, seed=SEED, seats=make_seats(active=[1, 2]))
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    result = resp.json()["result"]
    hero_units = int(result["hero"]["equity_units"])
    villain_units = sum(int(v["equity_units"]) for v in result["villains"])
    assert hero_units + villain_units == trials * DENOM


def test_equity_bp_conservation_heads_up(client):
    payload = valid_request(trials=20000, seed=SEED, seats=make_seats(active=[1]))
    resp = client.post(EQUITY_URL, json=payload)
    result = resp.json()["result"]
    hero_bp = result["hero"]["equity_bp"]
    villain_bp = result["villains"][0]["equity_bp"]
    assert abs(hero_bp + villain_bp - 10000) <= 1


def test_hero_win_loss_tie_bp_sum(client):
    payload = valid_request(trials=20000, seed=SEED)
    resp = client.post(EQUITY_URL, json=payload)
    h = resp.json()["result"]["hero"]
    bp_sum = h["win_bp"] + h["loss_bp"] + h["tie_bp"]
    assert abs(bp_sum - 10000) <= 2


def test_same_seed_gives_identical_results(client):
    payload = valid_request(trials=5000, seed=SEED)
    r1 = client.post(EQUITY_URL, json=payload).json()["result"]["hero"]
    r2 = client.post(EQUITY_URL, json=payload).json()["result"]["hero"]
    assert r1["win_count"] == r2["win_count"]
    assert r1["equity_bp"] == r2["equity_bp"]
    assert r1["equity_units"] == r2["equity_units"]


def test_different_seeds_produce_different_results(client):
    p1 = valid_request(trials=10000, seed=SEED)
    p2 = valid_request(trials=10000, seed="99999999")
    r1 = client.post(EQUITY_URL, json=p1).json()["result"]["hero"]
    r2 = client.post(EQUITY_URL, json=p2).json()["result"]["hero"]
    assert r1["win_count"] != r2["win_count"]


def test_seed_advances_after_run(client):
    payload = valid_request(trials=5000, seed=SEED)
    diag = client.post(EQUITY_URL, json=payload).json()["result"]["diagnostics"]
    assert diag["seed_in"] == SEED
    assert diag["seed_after"] != diag["seed_in"]


def test_sparse_and_dense_range_produce_identical_results(client):
    base = dict(trials=10000, seed=SEED, hero_cards=["As", "Ad"])
    r_dense = client.post(EQUITY_URL, json=valid_request(
        **base,
        seats=make_seats(active=[1], active_range=make_exact_dense_range("Ks", "Kh")),
    )).json()["result"]["hero"]
    r_sparse = client.post(EQUITY_URL, json=valid_request(
        **base,
        seats=make_seats(active=[1], active_range=make_exact_sparse_range("Ks", "Kh")),
    )).json()["result"]["hero"]
    assert r_dense["win_count"] == r_sparse["win_count"]
    assert r_dense["equity_units"] == r_sparse["equity_units"]


@pytest.mark.parametrize("board_cards,expected_street,expected_count", [
    ([], "PREFLOP", 0),
    (["Jd", "Td", "2c"], "FLOP", 3),
    (["Jd", "Td", "2c", "3s"], "TURN", 4),
    (["Jd", "Td", "2c", "3s", "4h"], "RIVER", 5),
])
def test_street_names(client, board_cards, expected_street, expected_count):
    payload = valid_request(
        hero_cards=["As", "Ks"],
        board_cards=board_cards,
        trials=1000,
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    table = resp.json()["result"]["table"]
    assert table["street"] == expected_street
    assert table["board_count"] == expected_count


def test_drawing_dead_hero_has_zero_equity(client):
    payload = valid_request(
        hero_cards=["2s", "7h"],
        board_cards=["Ac", "Ah", "Kc", "Kd"],
        trials=5000,
        seed=SEED,
        seats=make_seats(active=[1], active_range=make_exact_sparse_range("As", "Ad")),
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    hero = resp.json()["result"]["hero"]
    assert hero["win_bp"] == 0
    assert hero["equity_bp"] == 0
    assert hero["win_count"] == 0
    assert hero["tie_count"] == 0
    assert hero["loss_bp"] == 10000


def test_river_equity_independent_of_trial_count(client):
    board = ["Jd", "Td", "2c", "3s", "4h"]
    base = dict(
        hero_cards=["As", "Ks"],
        board_cards=board,
        seats=make_seats(active=[1], active_range=make_exact_sparse_range("Qh", "Qd")),
    )
    r1 = client.post(EQUITY_URL, json=valid_request(**base, trials=100, seed="1")).json()
    r2 = client.post(EQUITY_URL, json=valid_request(**base, trials=9999, seed="2")).json()
    assert r1["result"]["hero"]["equity_bp"] == r2["result"]["hero"]["equity_bp"]
    assert r1["result"]["hero"]["win_bp"] == r2["result"]["hero"]["win_bp"]


def test_pre_flop_fold_bunching_increases_hero_equity(client):
    trash = make_trash_dense_range()
    base = dict(hero_cards=["As", "Ks"], board_cards=[], trials=50000, seed=SEED)

    r_baseline = client.post(EQUITY_URL, json=valid_request(
        **base,
        seats=make_seats(active=[1]),
    )).json()["result"]["hero"]

    r_bunched = client.post(EQUITY_URL, json=valid_request(
        **base,
        seats=make_seats(
            active=[1],
            pre_flop_fold=list(range(2, 9)),
            fold_range=trash,
        ),
    )).json()["result"]["hero"]

    assert r_bunched["equity_bp"] > r_baseline["equity_bp"], (
        f"bunching should raise hero equity — "
        f"baseline={r_baseline['equity_bp']} bunched={r_bunched['equity_bp']}"
    )


def test_custom_fold_seats_are_accepted_and_affect_equity(client):
    trials = 10000
    trash = make_trash_dense_range()
    payload = valid_request(
        trials=trials,
        seed=SEED,
        hero_cards=["As", "Ks"],
        board_cards=[],
        seats=make_seats(
            active=[1],
            custom_fold=list(range(2, 9)),
            fold_range=trash,
        ),
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    result = resp.json()["result"]
    hero_units = int(result["hero"]["equity_units"])
    villain_units = sum(int(v["equity_units"]) for v in result["villains"])
    assert hero_units + villain_units == trials * DENOM
    assert result["table"]["folded_seat_count"] == 7
    assert result["table"]["active_villain_count"] == 1


def test_omitting_seed_field_uses_default_successfully(client):
    payload = valid_request(seed=OMIT)
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_equity_and_api_equity_routes_are_equivalent(client):
    payload = valid_request(trials=5000, seed=SEED)
    r1 = client.post("/equity", json=payload).json()["result"]["hero"]
    r2 = client.post("/api/equity", json=payload).json()["result"]["hero"]
    assert r1["win_bp"] == r2["win_bp"]
    assert r1["equity_bp"] == r2["equity_bp"]
    assert r1["win_count"] == r2["win_count"]


def test_diagnostics_contains_all_required_fields(client):
    payload = valid_request(trials=1000, seed=SEED)
    diag = client.post(EQUITY_URL, json=payload).json()["result"]["diagnostics"]
    for field in (
        "requested_trials", "accepted_trials",
        "retry_count", "deadlock_count",
        "compute_ms", "seed_in", "seed_after",
    ):
        assert field in diag, f"diagnostics missing field: {field!r}"
    assert diag["compute_ms"] >= 0
    assert isinstance(diag["seed_in"], str)
    assert isinstance(diag["seed_after"], str)


def test_table_metadata_is_correct(client):
    payload = valid_request(
        trials=1000,
        board_cards=["Ah", "Kd", "Qc"],
        seats=make_seats(active=[1, 2], pre_flop_fold=[3]),
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    table = resp.json()["result"]["table"]
    assert table["street"] == "FLOP"
    assert table["board_count"] == 3
    assert table["active_villain_count"] == 2
    assert table["folded_seat_count"] == 1
    assert table["absent_seat_count"] == 5


def test_villain_result_contains_all_required_fields(client):
    payload = valid_request(trials=1000, seed=SEED, seats=make_seats(active=[1]))
    resp = client.post(EQUITY_URL, json=payload)
    villains = resp.json()["result"]["villains"]
    assert len(villains) == 1
    v = villains[0]
    for field in (
        "seat_index", "state",
        "win_count", "loss_count", "tie_count",
        "win_bp", "loss_bp", "tie_bp",
        "equity_bp", "equity_units",
    ):
        assert field in v, f"villain result missing field: {field!r}"
    assert v["state"] == "ACTIVE"
    assert v["seat_index"] == 1


def test_three_way_equity_ordering_aa_kk_qq(client):
    seats = (
        [{"seat_index": 1, "state": "ACTIVE", "range": make_exact_sparse_range("Ks", "Kh")}]
        + [{"seat_index": 2, "state": "ACTIVE", "range": make_exact_sparse_range("Qs", "Qh")}]
        + [{"seat_index": i, "state": "ABSENT"} for i in range(3, 9)]
    )
    payload = valid_request(
        trials=30000,
        seed=SEED,
        hero_cards=["As", "Ad"],
        seats=seats,
    )
    resp = client.post(EQUITY_URL, json=payload)
    assert resp.status_code == 200
    result = resp.json()["result"]
    aa_bp = result["hero"]["equity_bp"]
    kk_bp = result["villains"][0]["equity_bp"]
    qq_bp = result["villains"][1]["equity_bp"]
    assert aa_bp > kk_bp > qq_bp, (
        f"Equity ordering AA>KK>QQ violated: AA={aa_bp} KK={kk_bp} QQ={qq_bp}"
    )
