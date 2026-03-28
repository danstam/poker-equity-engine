#include "monte_carlo.h"

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static uint8_t rank_index(char rank) {
    switch (rank) {
        case '2': return 0u;
        case '3': return 1u;
        case '4': return 2u;
        case '5': return 3u;
        case '6': return 4u;
        case '7': return 5u;
        case '8': return 6u;
        case '9': return 7u;
        case 'T': return 8u;
        case 'J': return 9u;
        case 'Q': return 10u;
        case 'K': return 11u;
        case 'A': return 12u;
        default:
            fprintf(stderr, "invalid rank: %c\n", rank);
            exit(1);
    }
}

static uint8_t suit_index(char suit) {
    switch (suit) {
        case 'd': return 0u;
        case 'c': return 1u;
        case 'h': return 2u;
        case 's': return 3u;
        default:
            fprintf(stderr, "invalid suit: %c\n", suit);
            exit(1);
    }
}

static uint8_t parse_card(const char *card) {
    if (card == NULL || card[0] == '\0' || card[1] == '\0' || card[2] != '\0') {
        fprintf(stderr, "invalid card literal\n");
        exit(1);
    }

    return (uint8_t)((rank_index(card[0]) << 2) | suit_index(card[1]));
}

static Hand exact_hand(const char *a, const char *b) {
    Hand hand = monte_carlo_hand_empty();

    monte_carlo_hand_add_card(&hand, parse_card(a));
    monte_carlo_hand_add_card(&hand, parse_card(b));
    return hand;
}

int main(void) {
    Board board = monte_carlo_board_empty();
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    Seat seats[3];
    Range villain_exact = monte_carlo_range_empty();
    Range villain_overlap = monte_carlo_range_empty();
    Range folded_range = monte_carlo_range_empty();
    equity_result_t exact_result;
    equity_result_t overlap_result;
    int status;

    monte_carlo_range_set_exact(&villain_exact, parse_card("Ks"), parse_card("Kh"));

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ad"));
    seats[1] = monte_carlo_active_seat_from_range(villain_exact);
    status = calculate_range_equity(seats, 2u, 0u, board, &seed, 10000u, &exact_result);

    if (status != POKER_CORE_STATUS_OK) {
        fprintf(stderr, "degenerate exact-range call failed with status=%d\n", status);
        return 1;
    }

    if (exact_result.trials != 10000u ||
        exact_result.retry_count != 0u ||
        exact_result.deadlock_count != 0u) {
        fprintf(stderr,
                "degenerate exact-range test failed: trials=%u retries=%u deadlocks=%u\n",
                exact_result.trials,
                exact_result.retry_count,
                exact_result.deadlock_count);
        return 1;
    }

    monte_carlo_range_set_combo_weight(
        &villain_overlap,
        parse_card("Ks"),
        parse_card("Kh"),
        1.0f
    );
    monte_carlo_range_set_combo_weight(
        &villain_overlap,
        parse_card("Qs"),
        parse_card("Qh"),
        1.0f
    );
    monte_carlo_range_set_exact(&folded_range, parse_card("Ks"), parse_card("Kh"));

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ad"));
    seats[1] = monte_carlo_active_seat_from_range(villain_overlap);
    seats[2] = monte_carlo_folded_seat_from_range(folded_range);

    seed = MONTE_CARLO_DEFAULT_SEED;
    status = calculate_range_equity(seats, 3u, 0u, board, &seed, 1000u, &overlap_result);

    if (status != POKER_CORE_STATUS_OK) {
        fprintf(stderr, "overlap range call failed with status=%d\n", status);
        return 1;
    }

    if (overlap_result.trials != 1000u ||
        overlap_result.retry_count == 0u ||
        overlap_result.deadlock_count == 0u) {
        fprintf(stderr,
                "overlap retry test failed: trials=%u retries=%u deadlocks=%u\n",
                overlap_result.trials,
                overlap_result.retry_count,
                overlap_result.deadlock_count);
        return 1;
    }

    printf("exact_range win_pct=%.4f retries=%u deadlocks=%u\n",
           exact_result.hero_win_pct,
           exact_result.retry_count,
           exact_result.deadlock_count);
    printf("overlap_range win_pct=%.4f retries=%u deadlocks=%u\n",
           overlap_result.hero_win_pct,
           overlap_result.retry_count,
           overlap_result.deadlock_count);
    puts("weighted range tests passed");

    return 0;
}
