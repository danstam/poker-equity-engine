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

int main(void) {
    Hand hero = monte_carlo_hand_empty();
    Hand villain = monte_carlo_hand_empty();
    Board board = monte_carlo_board_empty();
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    equity_result_t result;

    monte_carlo_hand_add_card(&hero, parse_card("As"));
    monte_carlo_hand_add_card(&hero, parse_card("Ad"));
    monte_carlo_hand_add_card(&villain, parse_card("Ks"));
    monte_carlo_hand_add_card(&villain, parse_card("Kh"));

    result = calculate_equity(
        hero,
        villain,
        board,
        &seed,
        MONTE_CARLO_DEFAULT_TRIALS
    );

    printf("hero_win_pct=%.4f\n", result.hero_win_pct);
    printf("hero_loss_pct=%.4f\n", result.hero_loss_pct);
    printf("hero_tie_pct=%.4f\n", result.hero_tie_pct);
    printf("hero_wins=%u\n", result.hero_wins);
    printf("hero_losses=%u\n", result.hero_losses);
    printf("hero_ties=%u\n", result.hero_ties);

    if (result.trials != MONTE_CARLO_DEFAULT_TRIALS) {
        fprintf(stderr, "unexpected trial count: %u\n", result.trials);
        return 1;
    }
    if (result.retry_count != 0u || result.deadlock_count != 0u) {
        fprintf(stderr,
                "unexpected retries/deadlocks: retries=%u deadlocks=%u\n",
                result.retry_count,
                result.deadlock_count);
        return 1;
    }
    if (result.hero_win_pct < 81.0 || result.hero_win_pct > 82.0) {
        fprintf(stderr, "AA vs KK preflop win rate out of range: %.4f\n", result.hero_win_pct);
        return 1;
    }

    puts("equity test passed");

    return 0;
}
