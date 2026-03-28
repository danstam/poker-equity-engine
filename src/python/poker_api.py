from __future__ import annotations

import ctypes
import os
import sys
from pathlib import Path
from typing import Mapping, Sequence


MONTE_CARLO_DEFAULT_TRIALS = 100_000
MONTE_CARLO_DEFAULT_SEED = 0x1234_FEDC_BA98_7654
MONTE_CARLO_RANGE_COMBO_COUNT = 1326
MONTE_CARLO_MAX_SEATS = 26
MONTE_CARLO_EQUITY_UNIT_DENOM = 2520

POKER_CORE_STATUS_OK = 0
POKER_CORE_STATUS_INVALID_INPUT = 1

MONTE_CARLO_SEAT_ABSENT = 0
MONTE_CARLO_SEAT_EXACT = 1
MONTE_CARLO_SEAT_ACTIVE_RANGE = 2
MONTE_CARLO_SEAT_FOLDED_RANGE = 3

_RANKS = {
    "2": 0,
    "3": 1,
    "4": 2,
    "5": 3,
    "6": 4,
    "7": 5,
    "8": 6,
    "9": 7,
    "T": 8,
    "J": 9,
    "Q": 10,
    "K": 11,
    "A": 12,
}

_SUITS = {
    "d": 0,
    "c": 1,
    "h": 2,
    "s": 3,
}

_EVALUATOR7_RANKS = (
    0x2000,
    0x8001,
    0x11000,
    0x3A000,
    0x91000,
    0x176005,
    0x366000,
    0x41A013,
    0x47802E,
    0x479068,
    0x48C0E4,
    0x48F211,
    0x494493,
)

_EMPTY_KEY64 = 0x3333 << 48


class Evaluator7Hand(ctypes.Structure):
    _fields_ = [
        ("key64", ctypes.c_uint64),
        ("mask64", ctypes.c_uint64),
    ]


class Hand(ctypes.Structure):
    _fields_ = [
        ("state", Evaluator7Hand),
        ("card_mask", ctypes.c_uint64),
        ("count", ctypes.c_uint8),
    ]


class Board(ctypes.Structure):
    _fields_ = [
        ("state", Evaluator7Hand),
        ("card_mask", ctypes.c_uint64),
        ("count", ctypes.c_uint8),
    ]


class Range(ctypes.Structure):
    _fields_ = [
        ("weights", ctypes.c_float * MONTE_CARLO_RANGE_COMBO_COUNT),
    ]


class Seat(ctypes.Structure):
    _fields_ = [
        ("kind", ctypes.c_int),
        ("hand", Hand),
        ("range", Range),
    ]


class SeatEquityResult(ctypes.Structure):
    _fields_ = [
        ("seat_index", ctypes.c_uint32),
        ("win_count", ctypes.c_uint32),
        ("loss_count", ctypes.c_uint32),
        ("tie_count", ctypes.c_uint32),
        ("equity_units", ctypes.c_uint64),
        ("win_pct", ctypes.c_double),
        ("loss_pct", ctypes.c_double),
        ("tie_pct", ctypes.c_double),
        ("equity_pct", ctypes.c_double),
    ]


class EquityResult(ctypes.Structure):
    _fields_ = [
        ("trials", ctypes.c_uint32),
        ("hero_wins", ctypes.c_uint32),
        ("hero_losses", ctypes.c_uint32),
        ("hero_ties", ctypes.c_uint32),
        ("retry_count", ctypes.c_uint32),
        ("deadlock_count", ctypes.c_uint32),
        ("hero_equity_units", ctypes.c_uint64),
        ("hero_win_pct", ctypes.c_double),
        ("hero_loss_pct", ctypes.c_double),
        ("hero_tie_pct", ctypes.c_double),
        ("hero_equity_pct", ctypes.c_double),
        ("active_seat_count", ctypes.c_uint32),
        ("seat_results", SeatEquityResult * MONTE_CARLO_MAX_SEATS),
    ]


_LIB = None


class PokerCoreError(RuntimeError):
    def __init__(self, status: int) -> None:
        super().__init__(f"calculate_range_equity failed with status {status}")
        self.status = int(status)


def _library_suffix() -> str:
    if sys.platform == "darwin":
        return "dylib"
    if os.name == "nt":
        return "dll"
    return "so"


def _candidate_library_paths() -> list[Path]:
    repo_root = Path(__file__).resolve().parents[2]
    suffix = _library_suffix()
    env_path = os.environ.get("POKER_CORE_LIB")
    candidates = []

    if env_path:
        candidates.append(Path(env_path))

    candidates.extend(
        [
            repo_root / "build" / f"libpoker_core.{suffix}",
            repo_root / f"libpoker_core.{suffix}",
        ]
    )

    return candidates


def _load_library() -> ctypes.CDLL:
    global _LIB

    if _LIB is not None:
        return _LIB

    for candidate in _candidate_library_paths():
        if candidate.exists():
            lib = ctypes.CDLL(str(candidate))
            lib.calculate_range_equity.argtypes = [
                ctypes.POINTER(Seat),
                ctypes.c_uint32,
                ctypes.c_uint32,
                Board,
                ctypes.POINTER(ctypes.c_uint64),
                ctypes.c_uint32,
                ctypes.POINTER(EquityResult),
            ]
            lib.calculate_range_equity.restype = ctypes.c_int
            _LIB = lib
            return lib

    searched = ", ".join(str(path) for path in _candidate_library_paths())
    raise FileNotFoundError(
        f"libpoker_core not found. Build it first with `make shared`. Searched: {searched}"
    )


def _parse_card(card: int | str) -> int:
    if isinstance(card, int):
        if 0 <= card < 52:
            return card
        raise ValueError(f"card integer out of range: {card}")

    if not isinstance(card, str):
        raise TypeError(f"card must be int or two-character string, got {type(card)!r}")

    normalized = card.strip()
    if len(normalized) != 2:
        raise ValueError(f"invalid card string: {card!r}")

    rank = normalized[0].upper()
    suit = normalized[1].lower()

    if rank not in _RANKS or suit not in _SUITS:
        raise ValueError(f"invalid card string: {card!r}")

    return (_RANKS[rank] << 2) | _SUITS[suit]


def _card_bit(card_id: int) -> int:
    return 1 << card_id


def _empty_hand() -> Hand:
    hand = Hand()
    hand.state.key64 = _EMPTY_KEY64
    hand.state.mask64 = 0
    hand.card_mask = 0
    hand.count = 0
    return hand


def _empty_board() -> Board:
    board = Board()
    board.state.key64 = _EMPTY_KEY64
    board.state.mask64 = 0
    board.card_mask = 0
    board.count = 0
    return board


def _hand_add_card(hand: Hand | Board, card_id: int) -> None:
    bit = _card_bit(card_id)

    if hand.card_mask & bit:
        raise ValueError(f"duplicate card detected: {card_id}")

    rank = card_id >> 2
    suit = card_id & 0x3
    hand.state.key64 += (
        _EVALUATOR7_RANKS[rank]
        + (1 << 32)
        + (1 << (48 + 4 * suit))
    )
    hand.state.mask64 |= 1 << ((3 - suit) * 16 + rank)
    hand.card_mask |= bit
    hand.count += 1


def _build_hand(cards: Sequence[int | str]) -> Hand:
    parsed = [_parse_card(card) for card in cards]
    hand = _empty_hand()

    if len(parsed) != 2:
        raise ValueError("hero hand must contain exactly 2 cards")

    for card_id in parsed:
        _hand_add_card(hand, card_id)

    return hand


def _build_board(cards: Sequence[int | str] | None) -> Board:
    board = _empty_board()
    parsed = [] if cards is None else [_parse_card(card) for card in cards]

    if len(parsed) > 5:
        raise ValueError("board may contain at most 5 cards")

    for card_id in parsed:
        _hand_add_card(board, card_id)

    return board


def _combo_index(card_a: int, card_b: int) -> int:
    low = min(card_a, card_b)
    high = max(card_a, card_b)
    index = 0

    if low == high:
        raise ValueError("hole-card combo must contain two distinct cards")

    for i in range(low):
        index += 52 - i - 1

    return index + (high - low - 1)


def _parse_combo_key(combo: str | Sequence[int | str]) -> tuple[int, int]:
    if isinstance(combo, str):
        normalized = combo.strip()
        if len(normalized) != 4:
            raise ValueError(f"combo keys must look like 'AsKh', got {combo!r}")
        return _parse_card(normalized[:2]), _parse_card(normalized[2:])

    if isinstance(combo, Sequence) and len(combo) == 2:
        return _parse_card(combo[0]), _parse_card(combo[1])

    raise TypeError(f"unsupported combo key: {combo!r}")


def _marshal_range(
    range_spec: Mapping[str | Sequence[int | str], float] | Sequence[float | int],
) -> Range:
    range_c = Range()

    if isinstance(range_spec, Mapping):
        for combo, weight in range_spec.items():
            card_a, card_b = _parse_combo_key(combo)
            numeric_weight = float(weight)

            if not 0.0 <= numeric_weight <= 1.0:
                raise ValueError(f"range weight must be between 0.0 and 1.0, got {weight!r}")

            range_c.weights[_combo_index(card_a, card_b)] = numeric_weight
        return range_c

    if isinstance(range_spec, Sequence) and not isinstance(range_spec, (str, bytes, bytearray)):
        if len(range_spec) != MONTE_CARLO_RANGE_COMBO_COUNT:
            raise ValueError(
                "range weight arrays must contain exactly "
                f"{MONTE_CARLO_RANGE_COMBO_COUNT} entries"
            )

        for index, weight in enumerate(range_spec):
            numeric_weight = float(weight)

            if not 0.0 <= numeric_weight <= 1.0:
                raise ValueError(
                    f"range weight must be between 0.0 and 1.0, got {weight!r} at index {index}"
                )
            range_c.weights[index] = numeric_weight
        return range_c

    raise TypeError("range specification must be a mapping of combo -> weight or a 1326-weight array")


def _marshal_seat_result(result: SeatEquityResult) -> dict[str, float | int]:
    return {
        "seat_index": int(result.seat_index),
        "win_count": int(result.win_count),
        "loss_count": int(result.loss_count),
        "tie_count": int(result.tie_count),
        "win_pct": result.win_pct,
        "loss_pct": result.loss_pct,
        "tie_pct": result.tie_pct,
        "equity_units": int(result.equity_units),
        "equity_pct": result.equity_pct,
    }


def get_equity(
    hero_cards: Sequence[int | str],
    list_of_villain_ranges: Sequence[
        Mapping[str | Sequence[int | str], float] | Sequence[float | int]
    ],
    board_cards: Sequence[int | str] | None = None,
    trials: int = MONTE_CARLO_DEFAULT_TRIALS,
    list_of_folded_ranges: Sequence[
        Mapping[str | Sequence[int | str], float] | Sequence[float | int]
    ] | None = None,
    seed: int = MONTE_CARLO_DEFAULT_SEED,
) -> dict[str, float | int]:
    lib = _load_library()
    villains = list(list_of_villain_ranges)
    folded = [] if list_of_folded_ranges is None else list(list_of_folded_ranges)
    seats = (Seat * (1 + len(villains) + len(folded)))()
    board = _build_board(board_cards)
    result = EquityResult()
    seed_value = ctypes.c_uint64(int(seed))
    status: int

    if trials <= 0:
        raise ValueError("trials must be positive")
    if trials > 0xFFFF_FFFF:
        raise ValueError("trials must fit in uint32")

    seats[0].kind = MONTE_CARLO_SEAT_EXACT
    seats[0].hand = _build_hand(hero_cards)
    seats[0].range = Range()

    for offset, range_spec in enumerate(villains, start=1):
        seats[offset].kind = MONTE_CARLO_SEAT_ACTIVE_RANGE
        seats[offset].hand = _empty_hand()
        seats[offset].range = _marshal_range(range_spec)

    for offset, range_spec in enumerate(folded, start=1 + len(villains)):
        seats[offset].kind = MONTE_CARLO_SEAT_FOLDED_RANGE
        seats[offset].hand = _empty_hand()
        seats[offset].range = _marshal_range(range_spec)

    status = lib.calculate_range_equity(
        seats,
        len(seats),
        0,
        board,
        ctypes.byref(seed_value),
        int(trials),
        ctypes.byref(result),
    )

    if status != POKER_CORE_STATUS_OK:
        raise PokerCoreError(status)

    seat_results = [
        _marshal_seat_result(result.seat_results[index])
        for index in range(int(result.active_seat_count))
    ]
    villain_results = [
        seat_result for seat_result in seat_results if seat_result["seat_index"] != 0
    ]

    return {
        "hero_win_pct": result.hero_win_pct,
        "hero_loss_pct": result.hero_loss_pct,
        "hero_tie_pct": result.hero_tie_pct,
        "hero_wins": int(result.hero_wins),
        "hero_losses": int(result.hero_losses),
        "hero_ties": int(result.hero_ties),
        "accepted_trials": int(result.trials),
        "retry_count": int(result.retry_count),
        "deadlock_count": int(result.deadlock_count),
        "hero_equity_units": int(result.hero_equity_units),
        "hero_equity_pct": result.hero_equity_pct,
        "active_seat_count": int(result.active_seat_count),
        "seat_results": seat_results,
        "villains": villain_results,
        "seed_after": int(seed_value.value),
    }


__all__ = [
    "get_equity",
    "Board",
    "Hand",
    "Range",
    "Seat",
    "EquityResult",
    "SeatEquityResult",
    "MONTE_CARLO_DEFAULT_TRIALS",
    "MONTE_CARLO_DEFAULT_SEED",
    "MONTE_CARLO_MAX_SEATS",
    "MONTE_CARLO_EQUITY_UNIT_DENOM",
    "POKER_CORE_STATUS_OK",
    "POKER_CORE_STATUS_INVALID_INPUT",
    "PokerCoreError",
]
