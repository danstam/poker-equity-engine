from __future__ import annotations

import copy
import os
import sys
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "src" / "python"))


def _lib_suffix() -> str:
    if sys.platform == "darwin":
        return "dylib"
    if os.name == "nt":
        return "dll"
    return "so"


POKER_CORE_LIB_PATH = REPO_ROOT / "build" / f"libpoker_core.{_lib_suffix()}"

OMIT = object()


@pytest.fixture(scope="session", autouse=True)
def require_library():
    if not POKER_CORE_LIB_PATH.exists():
        pytest.skip(
            f"libpoker_core not found at {POKER_CORE_LIB_PATH}. "
            "Run `make shared` first.",
        )


@pytest.fixture(scope="session")
def client(require_library):
    from fastapi.testclient import TestClient
    from server import app
    with TestClient(app) as c:
        yield c


def make_any_two_dense_range() -> dict[str, Any]:
    return {"encoding": "dense_bp_v1", "weights_bp": [10000] * 1326}


def make_exact_dense_range(card_a: str, card_b: str) -> dict[str, Any]:
    from poker_api import _combo_index, _parse_card
    idx = _combo_index(_parse_card(card_a), _parse_card(card_b))
    weights = [0] * 1326
    weights[idx] = 10000
    return {"encoding": "dense_bp_v1", "weights_bp": weights}


def make_exact_sparse_range(card_a: str, card_b: str) -> dict[str, Any]:
    from poker_api import _combo_index, _parse_card
    idx = _combo_index(_parse_card(card_a), _parse_card(card_b))
    return {"encoding": "sparse_bp_v1", "pairs": [[idx, 10000]]}


def make_trash_dense_range() -> dict[str, Any]:
    weights = [0] * 1326
    for card_a in range(16):
        for card_b in range(card_a + 1, 16):
            idx = 0
            for i in range(card_a):
                idx += 52 - i - 1
            idx += card_b - card_a - 1
            weights[idx] = 10000
    return {"encoding": "dense_bp_v1", "weights_bp": weights}


def make_seats(
    *,
    active: list[int] | None = None,
    pre_flop_fold: list[int] | None = None,
    custom_fold: list[int] | None = None,
    active_range: dict[str, Any] | None = None,
    fold_range: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    active = active if active is not None else [1]
    pre_flop_fold = pre_flop_fold or []
    custom_fold = custom_fold or []
    _active_r = active_range or make_any_two_dense_range()
    _fold_r = fold_range or make_any_two_dense_range()

    seats: list[dict[str, Any]] = []
    for i in range(1, 9):
        if i in active:
            seats.append({
                "seat_index": i,
                "state": "ACTIVE",
                "range": copy.deepcopy(_active_r),
            })
        elif i in pre_flop_fold:
            seats.append({
                "seat_index": i,
                "state": "PRE_FLOP_FOLD",
                "range": copy.deepcopy(_fold_r),
            })
        elif i in custom_fold:
            seats.append({
                "seat_index": i,
                "state": "CUSTOM_FOLD",
                "range": copy.deepcopy(_fold_r),
            })
        else:
            seats.append({"seat_index": i, "state": "ABSENT"})
    return seats


def valid_request(**overrides: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "schema_version": "equity_request_v1",
        "request_id": "test-req-001",
        "trials": 10000,
        "hero_cards": ["As", "Ad"],
        "board_cards": [],
        "seats": make_seats(active=[1]),
    }
    base.update(overrides)
    return {k: v for k, v in base.items() if v is not OMIT}
