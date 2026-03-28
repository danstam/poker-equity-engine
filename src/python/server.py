from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

import poker_api


REQUEST_SCHEMA_VERSION = "equity_request_v1"
RESPONSE_SCHEMA_VERSION = "equity_response_v2"

RANGE_ENCODING_DENSE = "dense_bp_v1"
RANGE_ENCODING_SPARSE = "sparse_bp_v1"

SEAT_STATE_ACTIVE = "ACTIVE"
SEAT_STATE_ABSENT = "ABSENT"
SEAT_STATE_PRE_FLOP_FOLD = "PRE_FLOP_FOLD"
SEAT_STATE_CUSTOM_FOLD = "CUSTOM_FOLD"

ERROR_INVALID_INPUT = "INVALID_INPUT"
ERROR_INVALID_CARD = "INVALID_CARD"
ERROR_DUPLICATE_CARD = "DUPLICATE_CARD"
ERROR_INVALID_RANGE_ENCODING = "INVALID_RANGE_ENCODING"
ERROR_INVALID_RANGE_LENGTH = "INVALID_RANGE_LENGTH"
ERROR_INVALID_RANGE_WEIGHT = "INVALID_RANGE_WEIGHT"
ERROR_ENGINE_FAILURE = "ENGINE_FAILURE"

HOLD_EM_BOARD_COUNTS = {0, 3, 4, 5}
MAX_VILLAIN_SEATS = 8


@dataclass(frozen=True)
class ValidatedSeat:
    seat_index: int
    state: str
    weights: list[float] | None


@dataclass(frozen=True)
class ValidatedRequest:
    request_id: str
    trials: int
    seed_in: int
    seed_in_text: str
    hero_cards: list[int | str]
    board_cards: list[int | str]
    seats: list[ValidatedSeat]


class ContractError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        *,
        details: dict[str, Any] | None = None,
        request_id: str = "",
        requested_trials: int = 0,
        status_code: int = 422,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details or {}
        self.request_id = request_id
        self.requested_trials = requested_trials
        self.status_code = status_code


app = FastAPI(title="Poker Equity API", version="1.0.0")

REPO_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST_DIR = REPO_ROOT / "frontend" / "dist"
FRONTEND_INDEX_FILE = FRONTEND_DIST_DIR / "index.html"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"

if FRONTEND_ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_ASSETS_DIR)), name="assets")


def _compute_ms(started_at: float) -> int:
    return int(round((time.perf_counter() - started_at) * 1000.0))


def _frontend_ready() -> bool:
    return FRONTEND_INDEX_FILE.is_file()


def _frontend_response(path: str) -> Response:
    if not _frontend_ready():
        return JSONResponse(
            status_code=503,
            content={
                "status": "error",
                "message": "frontend build not found",
            },
        )

    normalized = path.lstrip("/")
    if normalized:
        candidate = (FRONTEND_DIST_DIR / normalized).resolve()
        if candidate.is_file() and FRONTEND_DIST_DIR.resolve() in candidate.parents:
            return FileResponse(candidate)
        if Path(normalized).suffix:
            return JSONResponse(
                status_code=404,
                content={
                    "status": "error",
                    "message": "not found",
                },
            )

    return FileResponse(FRONTEND_INDEX_FILE)


def _extract_request_id(payload: Any) -> str:
    if isinstance(payload, dict) and isinstance(payload.get("request_id"), str):
        return payload["request_id"]
    return ""


def _extract_requested_trials(payload: Any) -> int:
    if not isinstance(payload, dict):
        return 0
    trials = payload.get("trials")
    return trials if isinstance(trials, int) and not isinstance(trials, bool) else 0


def _error_response(
    request_id: str,
    requested_trials: int,
    code: str,
    message: str,
    *,
    compute_ms: int,
    details: dict[str, Any] | None = None,
    accepted_trials: int = 0,
    retry_count: int = 0,
    deadlock_count: int = 0,
) -> dict[str, Any]:
    return {
        "schema_version": RESPONSE_SCHEMA_VERSION,
        "request_id": request_id,
        "status": "error",
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
        },
        "diagnostics": {
            "requested_trials": int(requested_trials),
            "accepted_trials": int(accepted_trials),
            "retry_count": int(retry_count),
            "deadlock_count": int(deadlock_count),
            "compute_ms": int(compute_ms),
        },
    }


def _success_response(
    validated: ValidatedRequest,
    result: dict[str, float | int],
    *,
    compute_ms: int,
) -> dict[str, Any]:
    board_count = len(validated.board_cards)
    active_villains = [seat for seat in validated.seats if seat.state == SEAT_STATE_ACTIVE]
    villain_results = result.get("villains", [])
    active_count = sum(1 for seat in validated.seats if seat.state == SEAT_STATE_ACTIVE)
    folded_count = sum(
        1
        for seat in validated.seats
        if seat.state in (SEAT_STATE_PRE_FLOP_FOLD, SEAT_STATE_CUSTOM_FOLD)
    )
    absent_count = sum(1 for seat in validated.seats if seat.state == SEAT_STATE_ABSENT)

    if len(villain_results) != len(active_villains):
        raise ValueError("active villain result count did not match request seats")

    villains_payload = []
    for seat, seat_result in zip(active_villains, villain_results):
        villains_payload.append(
            {
                "seat_index": seat.seat_index,
                "state": seat.state,
                "win_count": int(seat_result["win_count"]),
                "loss_count": int(seat_result["loss_count"]),
                "tie_count": int(seat_result["tie_count"]),
                "win_bp": _pct_to_bp(float(seat_result["win_pct"])),
                "loss_bp": _pct_to_bp(float(seat_result["loss_pct"])),
                "tie_bp": _pct_to_bp(float(seat_result["tie_pct"])),
                "equity_bp": _pct_to_bp(float(seat_result["equity_pct"])),
                "equity_units": str(int(seat_result["equity_units"])),
            }
        )

    return {
        "schema_version": RESPONSE_SCHEMA_VERSION,
        "request_id": validated.request_id,
        "status": "ok",
        "result": {
            "hero": {
                "win_count": int(result["hero_wins"]),
                "loss_count": int(result["hero_losses"]),
                "tie_count": int(result["hero_ties"]),
                "win_bp": _pct_to_bp(float(result["hero_win_pct"])),
                "loss_bp": _pct_to_bp(float(result["hero_loss_pct"])),
                "tie_bp": _pct_to_bp(float(result["hero_tie_pct"])),
                "equity_bp": _pct_to_bp(float(result["hero_equity_pct"])),
                "equity_units": str(int(result["hero_equity_units"])),
                "equity_unit_denom_per_trial": poker_api.MONTE_CARLO_EQUITY_UNIT_DENOM,
            },
            "villains": villains_payload,
            "diagnostics": {
                "requested_trials": validated.trials,
                "accepted_trials": int(result["accepted_trials"]),
                "retry_count": int(result["retry_count"]),
                "deadlock_count": int(result["deadlock_count"]),
                "compute_ms": int(compute_ms),
                "seed_in": validated.seed_in_text,
                "seed_after": str(int(result["seed_after"])),
            },
            "table": {
                "street": _street_name(board_count),
                "board_count": board_count,
                "active_villain_count": active_count,
                "folded_seat_count": folded_count,
                "absent_seat_count": absent_count,
            },
        },
    }


def _pct_to_bp(value_pct: float) -> int:
    return int(round(value_pct * 100.0))


def _street_name(board_count: int) -> str:
    if board_count == 0:
        return "PREFLOP"
    if board_count == 3:
        return "FLOP"
    if board_count == 4:
        return "TURN"
    if board_count == 5:
        return "RIVER"
    raise ValueError(f"unsupported board count: {board_count}")


def _require(
    condition: bool,
    code: str,
    message: str,
    *,
    details: dict[str, Any] | None = None,
    request_id: str = "",
    requested_trials: int = 0,
) -> None:
    if not condition:
        raise ContractError(
            code,
            message,
            details=details,
            request_id=request_id,
            requested_trials=requested_trials,
        )


def _parse_seed(
    seed_value: Any,
    *,
    request_id: str,
    requested_trials: int,
) -> tuple[int, str]:
    if seed_value is None:
        return poker_api.MONTE_CARLO_DEFAULT_SEED, str(poker_api.MONTE_CARLO_DEFAULT_SEED)

    _require(
        isinstance(seed_value, str),
        ERROR_INVALID_INPUT,
        "seed must be a decimal string.",
        details={"field": "seed"},
        request_id=request_id,
        requested_trials=requested_trials,
    )
    _require(
        seed_value.isdigit(),
        ERROR_INVALID_INPUT,
        "seed must contain only decimal digits.",
        details={"field": "seed"},
        request_id=request_id,
        requested_trials=requested_trials,
    )

    parsed = int(seed_value, 10)
    _require(
        0 <= parsed <= ((1 << 64) - 1),
        ERROR_INVALID_INPUT,
        "seed is out of uint64 range.",
        details={"field": "seed"},
        request_id=request_id,
        requested_trials=requested_trials,
    )
    return parsed, seed_value


def _parse_cards(
    cards: Any,
    *,
    field: str,
    required_count: int | None,
    allow_counts: set[int] | None,
    request_id: str,
    requested_trials: int,
) -> list[int | str]:
    _require(
        isinstance(cards, list),
        ERROR_INVALID_INPUT,
        f"{field} must be a JSON array.",
        details={"field": field},
        request_id=request_id,
        requested_trials=requested_trials,
    )
    if required_count is not None:
        _require(
            len(cards) == required_count,
            ERROR_INVALID_INPUT,
            f"{field} must contain exactly {required_count} cards.",
            details={"field": field},
            request_id=request_id,
            requested_trials=requested_trials,
        )
    if allow_counts is not None:
        _require(
            len(cards) in allow_counts,
            ERROR_INVALID_INPUT,
            f"{field} must contain one of {sorted(allow_counts)} cards.",
            details={"field": field},
            request_id=request_id,
            requested_trials=requested_trials,
        )

    parsed_ids: list[int] = []
    normalized_cards: list[int | str] = []
    for index, raw_card in enumerate(cards):
        try:
            card_id = poker_api._parse_card(raw_card)
        except (TypeError, ValueError) as exc:
            raise ContractError(
                ERROR_INVALID_CARD,
                str(exc),
                details={"field": f"{field}[{index}]"},
                request_id=request_id,
                requested_trials=requested_trials,
            ) from exc

        if card_id in parsed_ids:
            raise ContractError(
                ERROR_DUPLICATE_CARD,
                f"duplicate card detected in {field}.",
                details={"field": f"{field}[{index}]"},
                request_id=request_id,
                requested_trials=requested_trials,
            )
        parsed_ids.append(card_id)
        normalized_cards.append(raw_card)
    return normalized_cards


def _decode_range(
    range_payload: Any,
    *,
    seat_index: int,
    request_id: str,
    requested_trials: int,
) -> list[float]:
    field = f"seats[{seat_index}].range"
    _require(
        isinstance(range_payload, dict),
        ERROR_INVALID_RANGE_ENCODING,
        "range payload must be an object.",
        details={"field": field, "seat_index": seat_index},
        request_id=request_id,
        requested_trials=requested_trials,
    )

    encoding = range_payload.get("encoding")
    _require(
        isinstance(encoding, str),
        ERROR_INVALID_RANGE_ENCODING,
        "range encoding must be a string.",
        details={"field": f"{field}.encoding", "seat_index": seat_index},
        request_id=request_id,
        requested_trials=requested_trials,
    )

    if encoding == RANGE_ENCODING_DENSE:
        weights_bp = range_payload.get("weights_bp")
        _require(
            isinstance(weights_bp, list),
            ERROR_INVALID_RANGE_LENGTH,
            "dense ranges must include a weights_bp array.",
            details={"field": f"{field}.weights_bp", "seat_index": seat_index},
            request_id=request_id,
            requested_trials=requested_trials,
        )
        _require(
            len(weights_bp) == poker_api.MONTE_CARLO_RANGE_COMBO_COUNT,
            ERROR_INVALID_RANGE_LENGTH,
            "dense ranges must contain exactly 1326 basis-point weights.",
            details={"field": f"{field}.weights_bp", "seat_index": seat_index},
            request_id=request_id,
            requested_trials=requested_trials,
        )

        decoded: list[float] = []
        for combo_index, weight_bp in enumerate(weights_bp):
            _require(
                isinstance(weight_bp, int) and not isinstance(weight_bp, bool),
                ERROR_INVALID_RANGE_WEIGHT,
                "range weights must be integers in basis points.",
                details={
                    "field": f"{field}.weights_bp[{combo_index}]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                0 <= weight_bp <= 10000,
                ERROR_INVALID_RANGE_WEIGHT,
                "range weights must be between 0 and 10000 basis points.",
                details={
                    "field": f"{field}.weights_bp[{combo_index}]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            decoded.append(weight_bp / 10000.0)
        return decoded

    if encoding == RANGE_ENCODING_SPARSE:
        pairs = range_payload.get("pairs")
        _require(
            isinstance(pairs, list),
            ERROR_INVALID_RANGE_LENGTH,
            "sparse ranges must include a pairs array.",
            details={"field": f"{field}.pairs", "seat_index": seat_index},
            request_id=request_id,
            requested_trials=requested_trials,
        )
        decoded = [0.0] * poker_api.MONTE_CARLO_RANGE_COMBO_COUNT
        last_index = -1
        seen_indices: set[int] = set()

        for pair_index, pair in enumerate(pairs):
            _require(
                isinstance(pair, list) and len(pair) == 2,
                ERROR_INVALID_RANGE_ENCODING,
                "sparse range pairs must be [combo_index, weight_bp].",
                details={"field": f"{field}.pairs[{pair_index}]", "seat_index": seat_index},
                request_id=request_id,
                requested_trials=requested_trials,
            )
            combo_index, weight_bp = pair
            _require(
                isinstance(combo_index, int) and not isinstance(combo_index, bool),
                ERROR_INVALID_RANGE_ENCODING,
                "combo_index must be an integer.",
                details={
                    "field": f"{field}.pairs[{pair_index}][0]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                0 <= combo_index < poker_api.MONTE_CARLO_RANGE_COMBO_COUNT,
                ERROR_INVALID_RANGE_ENCODING,
                "combo_index is out of range.",
                details={
                    "field": f"{field}.pairs[{pair_index}][0]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                combo_index not in seen_indices,
                ERROR_INVALID_RANGE_ENCODING,
                "sparse range combo indices must be unique.",
                details={
                    "field": f"{field}.pairs[{pair_index}][0]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                combo_index > last_index,
                ERROR_INVALID_RANGE_ENCODING,
                "sparse range combo indices must be sorted ascending.",
                details={
                    "field": f"{field}.pairs[{pair_index}][0]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                isinstance(weight_bp, int) and not isinstance(weight_bp, bool),
                ERROR_INVALID_RANGE_WEIGHT,
                "range weights must be integers in basis points.",
                details={
                    "field": f"{field}.pairs[{pair_index}][1]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )
            _require(
                0 <= weight_bp <= 10000,
                ERROR_INVALID_RANGE_WEIGHT,
                "range weights must be between 0 and 10000 basis points.",
                details={
                    "field": f"{field}.pairs[{pair_index}][1]",
                    "seat_index": seat_index,
                },
                request_id=request_id,
                requested_trials=requested_trials,
            )

            decoded[combo_index] = weight_bp / 10000.0
            seen_indices.add(combo_index)
            last_index = combo_index

        return decoded

    raise ContractError(
        ERROR_INVALID_RANGE_ENCODING,
        f"unsupported range encoding: {encoding!r}",
        details={"field": f"{field}.encoding", "seat_index": seat_index},
        request_id=request_id,
        requested_trials=requested_trials,
    )


def _validate_request(payload: Any) -> ValidatedRequest:
    _require(
        isinstance(payload, dict),
        ERROR_INVALID_INPUT,
        "request body must be a JSON object.",
        details={"field": "body"},
    )

    request_id = _extract_request_id(payload)
    requested_trials = _extract_requested_trials(payload)

    schema_version = payload.get("schema_version")
    _require(
        schema_version == REQUEST_SCHEMA_VERSION,
        ERROR_INVALID_INPUT,
        f"schema_version must be {REQUEST_SCHEMA_VERSION!r}.",
        details={"field": "schema_version"},
        request_id=request_id,
        requested_trials=requested_trials,
    )
    _require(
        isinstance(request_id, str) and request_id != "",
        ERROR_INVALID_INPUT,
        "request_id must be a non-empty string.",
        details={"field": "request_id"},
        request_id=request_id,
        requested_trials=requested_trials,
    )

    trials = payload.get("trials")
    _require(
        isinstance(trials, int) and not isinstance(trials, bool) and 0 < trials <= 0xFFFF_FFFF,
        ERROR_INVALID_INPUT,
        "trials must be a positive uint32 integer.",
        details={"field": "trials"},
        request_id=request_id,
        requested_trials=requested_trials,
    )

    seed_in, seed_in_text = _parse_seed(
        payload.get("seed"),
        request_id=request_id,
        requested_trials=trials,
    )

    hero_cards = _parse_cards(
        payload.get("hero_cards"),
        field="hero_cards",
        required_count=2,
        allow_counts=None,
        request_id=request_id,
        requested_trials=trials,
    )
    _require(
        "board_cards" in payload,
        ERROR_INVALID_INPUT,
        "board_cards is required.",
        details={"field": "board_cards"},
        request_id=request_id,
        requested_trials=trials,
    )
    board_cards = _parse_cards(
        payload.get("board_cards"),
        field="board_cards",
        required_count=None,
        allow_counts=HOLD_EM_BOARD_COUNTS,
        request_id=request_id,
        requested_trials=trials,
    )

    try:
        hero_ids = {poker_api._parse_card(card) for card in hero_cards}
        board_ids = {poker_api._parse_card(card) for card in board_cards}
    except (TypeError, ValueError) as exc:
        raise ContractError(
            ERROR_INVALID_CARD,
            str(exc),
            details={"field": "hero_cards/board_cards"},
            request_id=request_id,
            requested_trials=trials,
        ) from exc

    overlap = hero_ids & board_ids
    _require(
        not overlap,
        ERROR_DUPLICATE_CARD,
        "hero_cards and board_cards must not overlap.",
        details={"field": "hero_cards", "board_cards": "board_cards"},
        request_id=request_id,
        requested_trials=trials,
    )

    seats_payload = payload.get("seats")
    _require(
        isinstance(seats_payload, list),
        ERROR_INVALID_INPUT,
        "seats must be a JSON array.",
        details={"field": "seats"},
        request_id=request_id,
        requested_trials=trials,
    )
    _require(
        len(seats_payload) == MAX_VILLAIN_SEATS,
        ERROR_INVALID_INPUT,
        "seats must contain exactly 8 villain entries.",
        details={"field": "seats"},
        request_id=request_id,
        requested_trials=trials,
    )

    validated_seats: list[ValidatedSeat] = []
    seen_seat_indices: set[int] = set()
    for entry_index, seat_payload in enumerate(seats_payload):
        _require(
            isinstance(seat_payload, dict),
            ERROR_INVALID_INPUT,
            "each seat entry must be an object.",
            details={"field": f"seats[{entry_index}]"},
            request_id=request_id,
            requested_trials=trials,
        )
        seat_index = seat_payload.get("seat_index")
        _require(
            isinstance(seat_index, int) and not isinstance(seat_index, bool),
            ERROR_INVALID_INPUT,
            "seat_index must be an integer.",
            details={"field": f"seats[{entry_index}].seat_index"},
            request_id=request_id,
            requested_trials=trials,
        )
        _require(
            1 <= seat_index <= MAX_VILLAIN_SEATS,
            ERROR_INVALID_INPUT,
            "seat_index must be between 1 and 8.",
            details={"field": f"seats[{entry_index}].seat_index"},
            request_id=request_id,
            requested_trials=trials,
        )
        _require(
            seat_index not in seen_seat_indices,
            ERROR_INVALID_INPUT,
            "seat_index values must be unique.",
            details={"field": f"seats[{entry_index}].seat_index"},
            request_id=request_id,
            requested_trials=trials,
        )
        seen_seat_indices.add(seat_index)

        state = seat_payload.get("state")
        _require(
            state in (
                SEAT_STATE_ACTIVE,
                SEAT_STATE_ABSENT,
                SEAT_STATE_PRE_FLOP_FOLD,
                SEAT_STATE_CUSTOM_FOLD,
            ),
            ERROR_INVALID_INPUT,
            "invalid seat state.",
            details={"field": f"seats[{entry_index}].state", "seat_index": seat_index},
            request_id=request_id,
            requested_trials=trials,
        )

        range_payload = seat_payload.get("range")
        if state == SEAT_STATE_ABSENT:
            _require(
                range_payload is None,
                ERROR_INVALID_INPUT,
                "ABSENT seats must omit range.",
                details={"field": f"seats[{entry_index}].range", "seat_index": seat_index},
                request_id=request_id,
                requested_trials=trials,
            )
            weights = None
        else:
            _require(
                range_payload is not None,
                ERROR_INVALID_INPUT,
                "non-ABSENT seats must include range.",
                details={"field": f"seats[{entry_index}].range", "seat_index": seat_index},
                request_id=request_id,
                requested_trials=trials,
            )
            weights = _decode_range(
                range_payload,
                seat_index=seat_index,
                request_id=request_id,
                requested_trials=trials,
            )

        validated_seats.append(
            ValidatedSeat(
                seat_index=seat_index,
                state=state,
                weights=weights,
            )
        )

    _require(
        seen_seat_indices == set(range(1, MAX_VILLAIN_SEATS + 1)),
        ERROR_INVALID_INPUT,
        "seats must include seat_index 1 through 8 exactly once.",
        details={"field": "seats"},
        request_id=request_id,
        requested_trials=trials,
    )

    validated_seats.sort(key=lambda seat: seat.seat_index)

    return ValidatedRequest(
        request_id=request_id,
        trials=trials,
        seed_in=seed_in,
        seed_in_text=seed_in_text,
        hero_cards=hero_cards,
        board_cards=board_cards,
        seats=validated_seats,
    )


def _translate_ranges(validated: ValidatedRequest) -> tuple[list[ValidatedSeat], list[list[float]], list[list[float]]]:
    active_seats: list[ValidatedSeat] = []
    active_ranges: list[list[float]] = []
    folded_ranges: list[list[float]] = []

    for seat in validated.seats:
        if seat.state == SEAT_STATE_ACTIVE and seat.weights is not None:
            active_seats.append(seat)
            active_ranges.append(seat.weights)
        elif seat.state in (SEAT_STATE_PRE_FLOP_FOLD, SEAT_STATE_CUSTOM_FOLD) and seat.weights is not None:
            folded_ranges.append(seat.weights)

    return active_seats, active_ranges, folded_ranges


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/equity")
@app.post("/api/equity")
async def calculate_equity_endpoint(request: Request) -> JSONResponse:
    started_at = time.perf_counter()
    request_id = ""
    requested_trials = 0

    try:
        payload = await request.json()
        request_id = _extract_request_id(payload)
        requested_trials = _extract_requested_trials(payload)
        validated = _validate_request(payload)
        _, active_ranges, folded_ranges = _translate_ranges(validated)

        result = poker_api.get_equity(
            hero_cards=validated.hero_cards,
            list_of_villain_ranges=active_ranges,
            board_cards=validated.board_cards,
            trials=validated.trials,
            list_of_folded_ranges=folded_ranges,
            seed=validated.seed_in,
        )

        return JSONResponse(
            status_code=200,
            content=_success_response(
                validated,
                result,
                compute_ms=_compute_ms(started_at),
            ),
        )
    except json.JSONDecodeError as exc:
        return JSONResponse(
            status_code=422,
            content=_error_response(
                request_id=request_id,
                requested_trials=requested_trials,
                code=ERROR_INVALID_INPUT,
                message="request body must be valid JSON.",
                details={"field": "body", "error": str(exc)},
                compute_ms=_compute_ms(started_at),
            ),
        )
    except ContractError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_response(
                request_id=exc.request_id or request_id,
                requested_trials=exc.requested_trials or requested_trials,
                code=exc.code,
                message=exc.message,
                details=exc.details,
                compute_ms=_compute_ms(started_at),
            ),
        )
    except poker_api.PokerCoreError as exc:
        is_invalid = exc.status == poker_api.POKER_CORE_STATUS_INVALID_INPUT
        return JSONResponse(
            status_code=422 if is_invalid else 500,
            content=_error_response(
                request_id=request_id,
                requested_trials=requested_trials,
                code=ERROR_INVALID_INPUT if is_invalid else ERROR_ENGINE_FAILURE,
                message=(
                    "calculate_range_equity rejected the input."
                    if is_invalid
                    else "calculate_range_equity failed unexpectedly."
                ),
                details={"status": exc.status},
                compute_ms=_compute_ms(started_at),
            ),
        )
    except Exception as exc:
        return JSONResponse(
            status_code=500,
            content=_error_response(
                request_id=request_id,
                requested_trials=requested_trials,
                code=ERROR_ENGINE_FAILURE,
                message="unexpected backend failure.",
                details={"error": str(exc)},
                compute_ms=_compute_ms(started_at),
            ),
        )


@app.get("/")
async def frontend_index() -> Response:
    return _frontend_response("")


@app.get("/{full_path:path}")
async def frontend_routes(full_path: str) -> Response:
    if (
        full_path == "api"
        or full_path.startswith("api/")
        or full_path == "equity"
        or full_path == "health"
    ):
        return JSONResponse(
            status_code=404,
            content={
                "status": "error",
                "message": "not found",
            },
        )
    return _frontend_response(full_path)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000, reload=False)
