#ifndef EVALUATOR7_H
#define EVALUATOR7_H

#include <stdint.h>

#define EVALUATOR7_CARD_COUNT 52u
#define EVALUATOR7_RANK_COUNT 13u
#define EVALUATOR7_SUIT_COUNT 4u
#define EVALUATOR7_FLUSH_LOOKUP_SIZE 8192u
#define EVALUATOR7_PERF_HASH_ROW_SHIFT 12u
#define EVALUATOR7_PERF_HASH_COLUMN_MASK ((1u << EVALUATOR7_PERF_HASH_ROW_SHIFT) - 1u)

enum {
    EVALUATOR7_HAND_CATEGORY_SHIFT = 12,
    EVALUATOR7_HIGH_CARD = 1 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_PAIR = 2 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_TWO_PAIR = 3 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_THREE_OF_A_KIND = 4 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_STRAIGHT = 5 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_FLUSH = 6 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_FULL_HOUSE = 7 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_FOUR_OF_A_KIND = 8 << EVALUATOR7_HAND_CATEGORY_SHIFT,
    EVALUATOR7_STRAIGHT_FLUSH = 9 << EVALUATOR7_HAND_CATEGORY_SHIFT
};

typedef struct {
    uint64_t key64;
    uint64_t mask64;
} evaluator7_hand_t;

extern const uint16_t FLUSH_LOOKUP[EVALUATOR7_FLUSH_LOOKUP_SIZE];
extern const uint16_t LOOKUP[];
extern const uint32_t PERF_HASH_ROW_OFFSETS[];

static const uint32_t EVALUATOR7_RANKS[EVALUATOR7_RANK_COUNT] = {
    0x2000u, 0x8001u, 0x11000u, 0x3a000u, 0x91000u, 0x176005u, 0x366000u,
    0x41a013u, 0x47802eu, 0x479068u, 0x48c0e4u, 0x48f211u, 0x494493u
};

static const uint64_t EVALUATOR7_FLUSH_CHECK_MASK64 = 0x8888ULL << 48;

static inline evaluator7_hand_t hand_empty(void) {
    evaluator7_hand_t hand;
    hand.key64 = 0x3333ULL << 48;
    hand.mask64 = 0;
    return hand;
}

static inline void hand_add_card(evaluator7_hand_t *hand, uint8_t card_id) {
    const uint32_t rank = (uint32_t)(card_id >> 2);
    const uint32_t suit = (uint32_t)(card_id & 0x3u);

    hand->key64 +=
        (uint64_t)EVALUATOR7_RANKS[rank] +
        (1ULL << 32) +
        (1ULL << (48 + 4 * suit));
    hand->mask64 |= 1ULL << ((3u - suit) * 16u + rank);
}

static inline int hand_has_flush(const evaluator7_hand_t *hand) {
    return (hand->key64 & EVALUATOR7_FLUSH_CHECK_MASK64) != 0;
}

static inline uint16_t hand_flush_key(const evaluator7_hand_t *hand) {
#if defined(__GNUC__) || defined(__clang__)
    const uint32_t counters32 = (uint32_t)(hand->key64 >> 32);
    const uint32_t flush_bits = counters32 & 0x88880000u;
    const uint32_t shift = (uint32_t)__builtin_clz(flush_bits) << 2;
    return (uint16_t)((hand->mask64 >> shift) & 0x1fffu);
#else
    const uint32_t counters32 = (uint32_t)(hand->key64 >> 32);
    const uint32_t flush_bits = counters32 & 0x88880000u;
    uint32_t bit = 31u;
    while (((flush_bits >> bit) & 1u) == 0u) {
        --bit;
    }
    return (uint16_t)((hand->mask64 >> ((31u - bit) << 2)) & 0x1fffu);
#endif
}

static inline uint32_t perf_hash(uint32_t sparse_key) {
    return sparse_key + PERF_HASH_ROW_OFFSETS[sparse_key >> EVALUATOR7_PERF_HASH_ROW_SHIFT];
}

static inline uint16_t evaluate7(const evaluator7_hand_t *hand) {
    if (!hand_has_flush(hand)) {
        return LOOKUP[perf_hash((uint32_t)hand->key64)];
    }

    return FLUSH_LOOKUP[hand_flush_key(hand)];
}

#endif
