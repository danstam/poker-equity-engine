#define _POSIX_C_SOURCE 200809L

#include "evaluator7.h"

#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

enum {
    BENCHMARK_HANDS = 10000000,
    CARDS_PER_HAND = 7
};

static uint64_t splitmix64_next(uint64_t *state) {
    uint64_t z;

    *state += 0x9e3779b97f4a7c15ULL;
    z = *state;
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return z ^ (z >> 31);
}

static void generate_random_hand_states(evaluator7_hand_t *hands, size_t hand_count) {
    static const uint8_t base_deck[EVALUATOR7_CARD_COUNT] = {
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
        22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41,
        42, 43, 44, 45, 46, 47, 48, 49, 50, 51
    };
    uint64_t rng = 0x1234fedcba987654ULL;
    size_t i;

    for (i = 0; i < hand_count; ++i) {
        uint8_t deck[EVALUATOR7_CARD_COUNT];
        evaluator7_hand_t hand = hand_empty();
        size_t card_index;

        memcpy(deck, base_deck, sizeof(base_deck));
        for (card_index = 0; card_index < CARDS_PER_HAND; ++card_index) {
            const size_t remaining = EVALUATOR7_CARD_COUNT - card_index;
            const size_t swap_index =
                card_index + (size_t)(splitmix64_next(&rng) % (uint64_t)remaining);
            const uint8_t tmp = deck[card_index];

            deck[card_index] = deck[swap_index];
            deck[swap_index] = tmp;
            hand_add_card(&hand, deck[card_index]);
        }

        hands[i] = hand;
    }
}

static double elapsed_seconds(const struct timespec *start, const struct timespec *end) {
    const time_t sec = end->tv_sec - start->tv_sec;
    const long nsec = end->tv_nsec - start->tv_nsec;
    return (double)sec + (double)nsec * 1e-9;
}

int main(void) {
    evaluator7_hand_t *hands;
    struct timespec start;
    struct timespec end;
    uint64_t checksum = 0;
    size_t i;
    double seconds;
    double evals_per_second;

    hands = malloc((size_t)BENCHMARK_HANDS * sizeof(*hands));
    if (hands == NULL) {
        fprintf(stderr, "failed to allocate hand buffer for %d hands\n", BENCHMARK_HANDS);
        return 1;
    }

    generate_random_hand_states(hands, BENCHMARK_HANDS);

    if (clock_gettime(CLOCK_MONOTONIC, &start) != 0) {
        perror("clock_gettime");
        free(hands);
        return 1;
    }

    for (i = 0; i < (size_t)BENCHMARK_HANDS; ++i) {
        checksum += evaluate7(&hands[i]);
    }

    if (clock_gettime(CLOCK_MONOTONIC, &end) != 0) {
        perror("clock_gettime");
        free(hands);
        return 1;
    }

    seconds = elapsed_seconds(&start, &end);
    evals_per_second = (double)BENCHMARK_HANDS / seconds;

    printf("evaluated=%d\n", BENCHMARK_HANDS);
    printf("seconds=%.6f\n", seconds);
    printf("evals_per_second=%.2f\n", evals_per_second);
    printf("mega_evals_per_second=%.2f\n", evals_per_second / 1e6);
    printf("checksum=%" PRIu64 "\n", checksum);

    free(hands);

    if (evals_per_second < 100000000.0) {
        fprintf(stderr, "throughput below target: %.2f eval/s\n", evals_per_second);
        return 2;
    }

    return 0;
}
