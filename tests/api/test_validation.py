from __future__ import annotations

import pytest

from conftest import (
    OMIT,
    make_any_two_dense_range,
    make_seats,
    valid_request,
)

EQUITY_URL = "/api/equity"


def _assert_error(resp, *, status: int = 422, code: str) -> dict:
    assert resp.status_code == status, (
        f"expected HTTP {status}, got {resp.status_code}: {resp.text[:200]}"
    )
    body = resp.json()
    assert body["schema_version"] == "equity_response_v2"
    assert body["status"] == "error"
    assert "diagnostics" in body
    assert body["error"]["code"] == code, (
        f"expected error code {code!r}, got {body['error']['code']!r}"
    )
    return body


def test_non_json_body_is_rejected(client):
    resp = client.post(
        EQUITY_URL,
        content=b"definitely-not-json{{{",
        headers={"content-type": "application/json"},
    )
    _assert_error(resp, code="INVALID_INPUT")


def test_json_array_body_is_rejected(client):
    resp = client.post(EQUITY_URL, json=[{"schema_version": "equity_request_v1"}])
    _assert_error(resp, code="INVALID_INPUT")


@pytest.mark.parametrize("field,value,expected_code", [
    ("schema_version", "wrong_version_xyz",    "INVALID_INPUT"),
    ("schema_version", "equity_response_v2",   "INVALID_INPUT"),
    ("schema_version", None,                   "INVALID_INPUT"),
    ("schema_version", 1,                      "INVALID_INPUT"),
    ("schema_version", OMIT,                   "INVALID_INPUT"),
    ("request_id",     "",                     "INVALID_INPUT"),
    ("request_id",     None,                   "INVALID_INPUT"),
    ("request_id",     42,                     "INVALID_INPUT"),
    ("request_id",     OMIT,                   "INVALID_INPUT"),
    ("trials",         0,                      "INVALID_INPUT"),
    ("trials",         -1,                     "INVALID_INPUT"),
    ("trials",         1.5,                    "INVALID_INPUT"),
    ("trials",         True,                   "INVALID_INPUT"),
    ("trials",         2 ** 32,                "INVALID_INPUT"),
    ("trials",         OMIT,                   "INVALID_INPUT"),
    ("seed",           12345,                  "INVALID_INPUT"),
    ("seed",           "abc",                  "INVALID_INPUT"),
    ("seed",           "-1",                   "INVALID_INPUT"),
    ("seed",           str(2 ** 64),           "INVALID_INPUT"),
    ("hero_cards",     "AsAd",                 "INVALID_INPUT"),
    ("hero_cards",     ["As"],                 "INVALID_INPUT"),
    ("hero_cards",     ["As", "Ad", "Kc"],     "INVALID_INPUT"),
    ("hero_cards",     ["INVALID", "Ad"],      "INVALID_CARD"),
    ("hero_cards",     ["1s", "Ad"],           "INVALID_CARD"),
    ("hero_cards",     ["As", "As"],           "DUPLICATE_CARD"),
    ("hero_cards",     OMIT,                   "INVALID_INPUT"),
    ("board_cards",    ["Jd"],                 "INVALID_INPUT"),
    ("board_cards",    ["Jd", "Td"],           "INVALID_INPUT"),
    ("board_cards",    "JdTd2c",              "INVALID_INPUT"),
    ("board_cards",    OMIT,                   "INVALID_INPUT"),
    ("board_cards",    ["XX", "Kd", "Ah"],     "INVALID_CARD"),
], ids=lambda x: repr(x) if not isinstance(x, str) else x)
def test_top_level_field_errors(client, field, value, expected_code):
    payload = valid_request(**{field: value})
    resp = client.post(EQUITY_URL, json=payload)
    _assert_error(resp, code=expected_code)


def test_hero_card_also_in_board_is_rejected(client):
    payload = valid_request(
        hero_cards=["As", "Kd"],
        board_cards=["As", "Jh", "2c"],
    )
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="DUPLICATE_CARD")


def test_duplicate_card_within_board_is_rejected(client):
    payload = valid_request(board_cards=["Ah", "Kd", "Ah"])
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="DUPLICATE_CARD")


def test_seats_not_array_is_rejected(client):
    payload = valid_request(seats={"seat": 1})
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


@pytest.mark.parametrize("count", [7, 9])
def test_seats_wrong_count_is_rejected(client, count):
    seats = [{"seat_index": i, "state": "ABSENT"} for i in range(1, count + 1)]
    if count == 7:
        seats[0] = {"seat_index": 1, "state": "ACTIVE", "range": make_any_two_dense_range()}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


@pytest.mark.parametrize("bad_index", [0, 9])
def test_seat_index_out_of_range_is_rejected(client, bad_index):
    seats = make_seats()
    seats[-1] = {"seat_index": bad_index, "state": "ABSENT"}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def test_duplicate_seat_index_is_rejected(client):
    seats = make_seats()
    seats[1] = {"seat_index": 1, "state": "ABSENT"}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def test_invalid_seat_state_is_rejected(client):
    seats = make_seats()
    seats[0] = {
        "seat_index": 1,
        "state": "INVALID_STATE_XYZ",
        "range": make_any_two_dense_range(),
    }
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def test_absent_seat_with_range_is_rejected(client):
    seats = make_seats()
    seats[1] = {"seat_index": 2, "state": "ABSENT", "range": make_any_two_dense_range()}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def test_active_seat_without_range_is_rejected(client):
    seats = make_seats()
    seats[0] = {"seat_index": 1, "state": "ACTIVE"}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def test_pre_flop_fold_seat_without_range_is_rejected(client):
    seats = make_seats()
    seats[1] = {"seat_index": 2, "state": "PRE_FLOP_FOLD"}
    payload = valid_request(seats=seats)
    _assert_error(resp=client.post(EQUITY_URL, json=payload), code="INVALID_INPUT")


def _request_with_seat1_range(range_payload: object) -> dict:
    seats = (
        [{"seat_index": 1, "state": "ACTIVE", "range": range_payload}]
        + [{"seat_index": i, "state": "ABSENT"} for i in range(2, 9)]
    )
    return valid_request(seats=seats)


def _dense(**overrides) -> dict:
    base = {"encoding": "dense_bp_v1", "weights_bp": [5000] * 1326}
    base.update(overrides)
    return base


@pytest.mark.parametrize("range_payload,expected_code", [
    ("full_range",                                              "INVALID_RANGE_ENCODING"),
    (42,                                                        "INVALID_RANGE_ENCODING"),
    ({"weights_bp": [5000] * 1326},                            "INVALID_RANGE_ENCODING"),
    ({"encoding": "unknown_enc_v99", "weights_bp": [5000] * 1326}, "INVALID_RANGE_ENCODING"),
    (_dense(weights_bp=[5000] * 1325),                         "INVALID_RANGE_LENGTH"),
    (_dense(weights_bp=[5000] * 1327),                         "INVALID_RANGE_LENGTH"),
    (_dense(weights_bp=[]),                                    "INVALID_RANGE_LENGTH"),
    (_dense(weights_bp=[5000.5] + [5000] * 1325),              "INVALID_RANGE_WEIGHT"),
    (_dense(weights_bp=[True] + [5000] * 1325),                "INVALID_RANGE_WEIGHT"),
    (_dense(weights_bp=["5000"] + [5000] * 1325),              "INVALID_RANGE_WEIGHT"),
    (_dense(weights_bp=[10001] + [5000] * 1325),               "INVALID_RANGE_WEIGHT"),
    (_dense(weights_bp=[-1] + [5000] * 1325),                  "INVALID_RANGE_WEIGHT"),
    (_dense(weights_bp={"all": 5000}),                         "INVALID_RANGE_LENGTH"),
], ids=lambda x: repr(x)[:60])
def test_dense_range_encoding_errors(client, range_payload, expected_code):
    resp = client.post(EQUITY_URL, json=_request_with_seat1_range(range_payload))
    _assert_error(resp, code=expected_code)


def _sparse(**overrides) -> dict:
    base = {"encoding": "sparse_bp_v1", "pairs": [[0, 5000]]}
    base.update(overrides)
    return base


@pytest.mark.parametrize("range_payload,expected_code", [
    (_sparse(pairs="bad"),                             "INVALID_RANGE_LENGTH"),
    (_sparse(pairs={"0": 5000}),                       "INVALID_RANGE_LENGTH"),
    (_sparse(pairs=[[0, 5000, "extra"]]),              "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[0]]),                             "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[{"index": 0, "weight": 5000}]),   "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[-1, 5000]]),                      "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[1326, 5000]]),                    "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[10, 5000], [5, 3000]]),           "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[5, 5000], [5, 3000]]),            "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[True, 5000]]),                    "INVALID_RANGE_ENCODING"),
    (_sparse(pairs=[[0, 5000.5]]),                     "INVALID_RANGE_WEIGHT"),
    (_sparse(pairs=[[0, True]]),                       "INVALID_RANGE_WEIGHT"),
    (_sparse(pairs=[[0, 10001]]),                      "INVALID_RANGE_WEIGHT"),
    (_sparse(pairs=[[0, -1]]),                         "INVALID_RANGE_WEIGHT"),
], ids=lambda x: repr(x)[:60])
def test_sparse_range_encoding_errors(client, range_payload, expected_code):
    resp = client.post(EQUITY_URL, json=_request_with_seat1_range(range_payload))
    _assert_error(resp, code=expected_code)


def test_error_response_echoes_request_id(client):
    rid = "error-test-request-id-999"
    payload = valid_request(request_id=rid, schema_version="bad")
    body = _assert_error(
        resp=client.post(EQUITY_URL, json=payload),
        code="INVALID_INPUT",
    )
    assert body["request_id"] == rid


def test_error_response_echoes_requested_trials(client):
    payload = valid_request(trials=7777, schema_version="bad")
    body = _assert_error(
        resp=client.post(EQUITY_URL, json=payload),
        code="INVALID_INPUT",
    )
    assert body["diagnostics"]["requested_trials"] == 7777


def test_error_response_has_zero_accepted_trials(client):
    payload = valid_request(schema_version="bad")
    body = _assert_error(
        resp=client.post(EQUITY_URL, json=payload),
        code="INVALID_INPUT",
    )
    assert body["diagnostics"]["accepted_trials"] == 0


def test_error_response_schema_version_is_always_v2(client):
    payload = valid_request(schema_version="bad")
    body = _assert_error(
        resp=client.post(EQUITY_URL, json=payload),
        code="INVALID_INPUT",
    )
    assert body["schema_version"] == "equity_response_v2"


def test_all_zero_villain_range_is_rejected(client):
    zero_range = {"encoding": "dense_bp_v1", "weights_bp": [0] * 1326}
    payload = _request_with_seat1_range(zero_range)
    resp = client.post(EQUITY_URL, json=payload)
    body = resp.json()
    assert resp.status_code != 200, (
        f"all-zero range should be rejected but got HTTP 200: {body}"
    )
    assert body["status"] == "error"
    assert body["error"]["code"] in ("INVALID_INPUT", "ENGINE_FAILURE")
