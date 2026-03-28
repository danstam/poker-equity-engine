#include "monte_carlo.h"

#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int monte_carlo_calculate_all_equities_hidden(
    const Seat *seats,
    uint32_t seat_count,
    Board current_board,
    uint64_t *seed,
    uint32_t trials,
    uint64_t *equity_units_out,
    uint32_t *retry_count_out,
    uint32_t *deadlock_count_out
);

typedef struct {
    double equity_pct;
    uint64_t equity_units;
} exact_equity_t;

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

static Board exact_board(const char **cards, size_t count) {
    Board board = monte_carlo_board_empty();
    size_t i;

    for (i = 0; i < count; ++i) {
        monte_carlo_board_add_card(&board, parse_card(cards[i]));
    }

    return board;
}

static Range any_two_range(void) {
    Range range = monte_carlo_range_empty();
    uint8_t card_a;

    for (card_a = 0; card_a < EVALUATOR7_CARD_COUNT; ++card_a) {
        uint8_t card_b;

        for (card_b = (uint8_t)(card_a + 1u); card_b < EVALUATOR7_CARD_COUNT; ++card_b) {
            monte_carlo_range_set_combo_weight(&range, card_a, card_b, 1.0f);
        }
    }

    return range;
}

static int is_trash_rank(uint8_t rank) {
    return rank <= 3u;
}

static Range trash_range(void) {
    Range range = monte_carlo_range_empty();
    uint8_t card_a;

    for (card_a = 0; card_a < EVALUATOR7_CARD_COUNT; ++card_a) {
        uint8_t card_b;

        for (card_b = (uint8_t)(card_a + 1u); card_b < EVALUATOR7_CARD_COUNT; ++card_b) {
            if (is_trash_rank((uint8_t)(card_a >> 2)) && is_trash_rank((uint8_t)(card_b >> 2))) {
                monte_carlo_range_set_combo_weight(&range, card_a, card_b, 1.0f);
            }
        }
    }

    return range;
}

static exact_equity_t enumerate_exact_equity(Hand hero, Hand villain, Board board) {
    const uint64_t dead_mask = hero.card_mask | villain.card_mask | board.card_mask;
    const uint8_t cards_to_draw = (uint8_t)(5u - board.count);
    evaluator7_hand_t hero_base = hero.state;
    evaluator7_hand_t villain_base = villain.state;
    uint64_t equity_units = 0;
    uint64_t runouts = 0;
    uint8_t card_ids[EVALUATOR7_CARD_COUNT];
    uint32_t card_count = 0;
    uint8_t card_a;
    exact_equity_t result;

    hero_base.key64 += board.state.key64 - (0x3333ULL << 48);
    hero_base.mask64 |= board.state.mask64;
    villain_base.key64 += board.state.key64 - (0x3333ULL << 48);
    villain_base.mask64 |= board.state.mask64;

    for (card_a = 0; card_a < EVALUATOR7_CARD_COUNT; ++card_a) {
        if ((dead_mask & monte_carlo_card_bit(card_a)) == 0) {
            card_ids[card_count++] = card_a;
        }
    }

    if (cards_to_draw == 0u) {
        const uint16_t hero_score = evaluate7(&hero_base);
        const uint16_t villain_score = evaluate7(&villain_base);

        if (hero_score > villain_score) {
            equity_units = MONTE_CARLO_EQUITY_UNIT_DENOM;
        } else if (hero_score == villain_score) {
            equity_units = MONTE_CARLO_EQUITY_UNIT_DENOM / 2u;
        }
        runouts = 1;
    } else if (cards_to_draw == 1u) {
        uint32_t i;

        for (i = 0; i < card_count; ++i) {
            evaluator7_hand_t hero_final = hero_base;
            evaluator7_hand_t villain_final = villain_base;
            uint16_t hero_score;
            uint16_t villain_score;

            hand_add_card(&hero_final, card_ids[i]);
            hand_add_card(&villain_final, card_ids[i]);
            hero_score = evaluate7(&hero_final);
            villain_score = evaluate7(&villain_final);
            if (hero_score > villain_score) {
                equity_units += MONTE_CARLO_EQUITY_UNIT_DENOM;
            } else if (hero_score == villain_score) {
                equity_units += MONTE_CARLO_EQUITY_UNIT_DENOM / 2u;
            }
            ++runouts;
        }
    } else if (cards_to_draw == 2u) {
        uint32_t i;

        for (i = 0; i < card_count; ++i) {
            uint32_t j;

            for (j = i + 1u; j < card_count; ++j) {
                evaluator7_hand_t hero_final = hero_base;
                evaluator7_hand_t villain_final = villain_base;
                uint16_t hero_score;
                uint16_t villain_score;

                hand_add_card(&hero_final, card_ids[i]);
                hand_add_card(&hero_final, card_ids[j]);
                hand_add_card(&villain_final, card_ids[i]);
                hand_add_card(&villain_final, card_ids[j]);
                hero_score = evaluate7(&hero_final);
                villain_score = evaluate7(&villain_final);
                if (hero_score > villain_score) {
                    equity_units += MONTE_CARLO_EQUITY_UNIT_DENOM;
                } else if (hero_score == villain_score) {
                    equity_units += MONTE_CARLO_EQUITY_UNIT_DENOM / 2u;
                }
                ++runouts;
            }
        }
    } else {
        fprintf(stderr, "unsupported exact enumeration depth: %u\n", cards_to_draw);
        exit(1);
    }

    result.equity_units = equity_units;
    result.equity_pct =
        100.0 * (double)equity_units /
        ((double)MONTE_CARLO_EQUITY_UNIT_DENOM * (double)runouts);
    return result;
}

static void test_drawing_dead(void) {
    const char *board_cards[] = {"Ac", "Ah", "Kc", "Kd"};
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    equity_result_t result = calculate_equity(
        exact_hand("2s", "7h"),
        exact_hand("As", "Ad"),
        exact_board(board_cards, 4u),
        &seed,
        10000u
    );

    if (result.hero_win_pct != 0.0 ||
        result.hero_equity_pct != 0.0 ||
        result.hero_loss_pct != 100.0 ||
        result.hero_wins != 0u ||
        result.hero_ties != 0u) {
        fprintf(stderr,
                "drawing dead test failed: win=%.4f equity=%.4f loss=%.4f\n",
                result.hero_win_pct,
                result.hero_equity_pct,
                result.hero_loss_pct);
        exit(1);
    }

    printf("[1] drawing_dead hero_equity=%.4f villain=%.4f\n",
           result.hero_equity_pct,
           100.0 - result.hero_equity_pct);
}

static void test_deadlock_trap(void) {
    Seat seats[2];
    Range impossible = monte_carlo_range_empty();
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    equity_result_t result;
    int status;

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ah"));
    monte_carlo_range_set_exact(&impossible, parse_card("As"), parse_card("Ah"));
    seats[1] = monte_carlo_active_seat_from_range(impossible);

    status = calculate_range_equity(
        seats,
        2u,
        0u,
        monte_carlo_board_empty(),
        &seed,
        1000u,
        &result
    );

    if (status == POKER_CORE_STATUS_OK) {
        fprintf(stderr,
                "deadlock trap should reject impossible inputs, got trials=%u retries=%u deadlocks=%u\n",
                result.trials,
                result.retry_count,
                result.deadlock_count);
        exit(1);
    }

    printf("[2] deadlock_trap status=%d (expected non-zero)\n", status);
}

static void test_nine_player_chaos(void) {
    Seat seats[9];
    Range wide = any_two_range();
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    uint64_t equity_units[9];
    uint32_t retries = 0;
    uint32_t deadlocks = 0;
    uint64_t total_units = 0;
    uint32_t seat_index;
    int status;

    for (seat_index = 0; seat_index < 9u; ++seat_index) {
        seats[seat_index] = monte_carlo_active_seat_from_range(wide);
    }

    status = monte_carlo_calculate_all_equities_hidden(
        seats,
        9u,
        monte_carlo_board_empty(),
        &seed,
        1000000u,
        equity_units,
        &retries,
        &deadlocks
    );

    if (status != POKER_CORE_STATUS_OK) {
        fprintf(stderr, "nine-player chaos failed with status=%d\n", status);
        exit(1);
    }

    for (seat_index = 0; seat_index < 9u; ++seat_index) {
        total_units += equity_units[seat_index];
    }

    if (total_units != (uint64_t)MONTE_CARLO_EQUITY_UNIT_DENOM * 1000000ULL) {
        fprintf(stderr,
                "nine-player equity sum failed: got=%llu expected=%llu\n",
                (unsigned long long)total_units,
                (unsigned long long)MONTE_CARLO_EQUITY_UNIT_DENOM * 1000000ULL);
        exit(1);
    }

    printf("[3] nine_player_chaos retries=%u deadlocks=%u total_equity_pct=100.0000\n",
           retries,
           deadlocks);
}

static void test_board_exhaustion(void) {
    Hand hero = exact_hand("As", "Ks");
    Hand villain = exact_hand("Qh", "Qd");
    const char *flop_cards[] = {"Jd", "Td", "2c"};
    const char *turn_cards[] = {"Jd", "Td", "2c", "3s"};
    const char *river_cards[] = {"Jd", "Td", "2c", "3s", "4h"};
    Board flop = exact_board(flop_cards, 3u);
    Board turn = exact_board(turn_cards, 4u);
    Board river = exact_board(river_cards, 5u);
    uint64_t seed_flop = MONTE_CARLO_DEFAULT_SEED;
    uint64_t seed_turn = MONTE_CARLO_DEFAULT_SEED;
    uint64_t seed_river = MONTE_CARLO_DEFAULT_SEED;
    equity_result_t flop_result = calculate_equity(hero, villain, flop, &seed_flop, 200000u);
    equity_result_t turn_result = calculate_equity(hero, villain, turn, &seed_turn, 200000u);
    equity_result_t river_result = calculate_equity(hero, villain, river, &seed_river, 1000u);
    exact_equity_t exact_flop = enumerate_exact_equity(hero, villain, flop);
    exact_equity_t exact_turn = enumerate_exact_equity(hero, villain, turn);
    exact_equity_t exact_river = enumerate_exact_equity(hero, villain, river);

    if (fabs(flop_result.hero_equity_pct - exact_flop.equity_pct) > 0.75 ||
        fabs(turn_result.hero_equity_pct - exact_turn.equity_pct) > 0.75 ||
        fabs(river_result.hero_equity_pct - exact_river.equity_pct) > 1e-9) {
        fprintf(stderr,
                "board exhaustion mismatch: flop mc=%.4f exact=%.4f turn mc=%.4f exact=%.4f river mc=%.4f exact=%.4f\n",
                flop_result.hero_equity_pct,
                exact_flop.equity_pct,
                turn_result.hero_equity_pct,
                exact_turn.equity_pct,
                river_result.hero_equity_pct,
                exact_river.equity_pct);
        exit(1);
    }

    printf("[4] board_exhaustion flop=%.4f turn=%.4f river=%.4f\n",
           flop_result.hero_equity_pct,
           turn_result.hero_equity_pct,
           river_result.hero_equity_pct);
}

static void test_bunching_verification(void) {
    Seat baseline[2];
    Seat bunched[9];
    Range wide = any_two_range();
    Range trash = trash_range();
    uint64_t seed_a = MONTE_CARLO_DEFAULT_SEED;
    uint64_t seed_b = MONTE_CARLO_DEFAULT_SEED;
    equity_result_t baseline_result;
    equity_result_t bunched_result;
    int status;
    uint32_t folded_index;

    baseline[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ks"));
    baseline[1] = monte_carlo_active_seat_from_range(wide);
    status = calculate_range_equity(
        baseline,
        2u,
        0u,
        monte_carlo_board_empty(),
        &seed_a,
        50000u,
        &baseline_result
    );
    if (status != POKER_CORE_STATUS_OK) {
        fprintf(stderr, "baseline bunching scenario failed with status=%d\n", status);
        exit(1);
    }

    bunched[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ks"));
    bunched[1] = monte_carlo_active_seat_from_range(wide);
    for (folded_index = 2u; folded_index < 9u; ++folded_index) {
        bunched[folded_index] = monte_carlo_folded_seat_from_range(trash);
    }
    status = calculate_range_equity(
        bunched,
        9u,
        0u,
        monte_carlo_board_empty(),
        &seed_b,
        50000u,
        &bunched_result
    );
    if (status != POKER_CORE_STATUS_OK) {
        fprintf(stderr, "bunched scenario failed with status=%d\n", status);
        exit(1);
    }

    if (bunched_result.hero_equity_pct <= baseline_result.hero_equity_pct) {
        fprintf(stderr,
                "bunching verification failed: baseline=%.4f bunched=%.4f\n",
                baseline_result.hero_equity_pct,
                bunched_result.hero_equity_pct);
        exit(1);
    }

    printf("[5] bunching_verification baseline=%.4f bunched=%.4f delta=%.4f\n",
           baseline_result.hero_equity_pct,
           bunched_result.hero_equity_pct,
           bunched_result.hero_equity_pct - baseline_result.hero_equity_pct);
}

int main(void) {
    test_drawing_dead();
    test_deadlock_trap();
    test_nine_player_chaos();
    test_board_exhaustion();
    test_bunching_verification();
    puts("engine validation tests passed");
    return 0;
}
