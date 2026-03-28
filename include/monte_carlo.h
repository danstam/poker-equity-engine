#ifndef MONTE_CARLO_H
#define MONTE_CARLO_H

#include "evaluator7.h"

#include <assert.h>
#include <stddef.h>
#include <stdint.h>

#define MONTE_CARLO_DEFAULT_TRIALS 100000u
#define MONTE_CARLO_DEFAULT_SEED 0x1234fedcba987654ULL
#define MONTE_CARLO_RANGE_COMBO_COUNT 1326u
#define MONTE_CARLO_MAX_SEATS (EVALUATOR7_CARD_COUNT / 2u)
#define MONTE_CARLO_EQUITY_UNIT_DENOM 2520u

#if defined(_WIN32) || defined(__CYGWIN__)
#if defined(POKER_CORE_BUILD_SHARED)
#define POKER_CORE_API __declspec(dllexport)
#elif defined(POKER_CORE_USE_SHARED)
#define POKER_CORE_API __declspec(dllimport)
#else
#define POKER_CORE_API
#endif
#elif defined(__GNUC__) && defined(POKER_CORE_BUILD_SHARED)
#define POKER_CORE_API __attribute__((visibility("default")))
#else
#define POKER_CORE_API
#endif

enum {
    POKER_CORE_STATUS_OK = 0,
    POKER_CORE_STATUS_INVALID_INPUT = 1
};

typedef struct {
    evaluator7_hand_t state;
    uint64_t card_mask;
    uint8_t count;
} Hand;

typedef struct {
    evaluator7_hand_t state;
    uint64_t card_mask;
    uint8_t count;
} Board;

typedef struct {
    float weights[MONTE_CARLO_RANGE_COMBO_COUNT];
} Range;

typedef enum {
    MONTE_CARLO_SEAT_ABSENT = 0,
    MONTE_CARLO_SEAT_EXACT,
    MONTE_CARLO_SEAT_ACTIVE_RANGE,
    MONTE_CARLO_SEAT_FOLDED_RANGE
} monte_carlo_seat_kind_t;

typedef struct {
    monte_carlo_seat_kind_t kind;
    Hand hand;
    Range range;
} Seat;

typedef struct {
    uint32_t seat_index;
    uint32_t win_count;
    uint32_t loss_count;
    uint32_t tie_count;
    uint64_t equity_units;
    double win_pct;
    double loss_pct;
    double tie_pct;
    double equity_pct;
} monte_carlo_seat_result_t;

typedef struct {
    uint32_t trials;
    uint32_t hero_wins;
    uint32_t hero_losses;
    uint32_t hero_ties;
    uint32_t retry_count;
    uint32_t deadlock_count;
    uint64_t hero_equity_units;
    double hero_win_pct;
    double hero_loss_pct;
    double hero_tie_pct;
    double hero_equity_pct;
    uint32_t active_seat_count;
    monte_carlo_seat_result_t seat_results[MONTE_CARLO_MAX_SEATS];
} equity_result_t;

static inline uint64_t monte_carlo_card_bit(uint8_t card_id) {
    return 1ULL << card_id;
}

static inline Hand monte_carlo_hand_empty(void) {
    Hand hand;

    hand.state = hand_empty();
    hand.card_mask = 0;
    hand.count = 0;
    return hand;
}

static inline Board monte_carlo_board_empty(void) {
    Board board;

    board.state = hand_empty();
    board.card_mask = 0;
    board.count = 0;
    return board;
}

static inline Range monte_carlo_range_empty(void) {
    Range range = {{0}};
    return range;
}

static inline void monte_carlo_hand_add_card(Hand *hand, uint8_t card_id) {
    const uint64_t bit = monte_carlo_card_bit(card_id);

    assert((hand->card_mask & bit) == 0);
    hand_add_card(&hand->state, card_id);
    hand->card_mask |= bit;
    ++hand->count;
}

static inline void monte_carlo_board_add_card(Board *board, uint8_t card_id) {
    const uint64_t bit = monte_carlo_card_bit(card_id);

    assert((board->card_mask & bit) == 0);
    hand_add_card(&board->state, card_id);
    board->card_mask |= bit;
    ++board->count;
}

static inline Seat monte_carlo_seat_absent(void) {
    Seat seat;

    seat.kind = MONTE_CARLO_SEAT_ABSENT;
    seat.hand = monte_carlo_hand_empty();
    seat.range = monte_carlo_range_empty();
    return seat;
}

static inline Seat monte_carlo_seat_from_hand(Hand hand) {
    Seat seat;

    seat.kind = MONTE_CARLO_SEAT_EXACT;
    seat.hand = hand;
    seat.range = monte_carlo_range_empty();
    return seat;
}

static inline Seat monte_carlo_active_seat_from_range(Range range) {
    Seat seat;

    seat.kind = MONTE_CARLO_SEAT_ACTIVE_RANGE;
    seat.hand = monte_carlo_hand_empty();
    seat.range = range;
    return seat;
}

static inline Seat monte_carlo_folded_seat_from_range(Range range) {
    Seat seat;

    seat.kind = MONTE_CARLO_SEAT_FOLDED_RANGE;
    seat.hand = monte_carlo_hand_empty();
    seat.range = range;
    return seat;
}

uint32_t monte_carlo_combo_index(uint8_t card_a, uint8_t card_b);
void monte_carlo_range_set_combo_weight(Range *range, uint8_t card_a, uint8_t card_b, float weight);
float monte_carlo_range_get_combo_weight(const Range *range, uint8_t card_a, uint8_t card_b);
void monte_carlo_range_set_exact(Range *range, uint8_t card_a, uint8_t card_b);

POKER_CORE_API int calculate_range_equity(
    const Seat *seats,
    uint32_t seat_count,
    uint32_t hero_index,
    Board current_board,
    uint64_t *seed,
    uint32_t trials,
    equity_result_t *out_result
);

equity_result_t calculate_equity(
    Hand hero,
    Hand villain,
    Board current_board,
    uint64_t *seed,
    uint32_t trials
);

#endif
