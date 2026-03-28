#include "monte_carlo.h"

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

static Board exact_board(const char **cards, size_t count) {
    Board board = monte_carlo_board_empty();
    size_t index;

    for (index = 0; index < count; ++index) {
        monte_carlo_board_add_card(&board, parse_card(cards[index]));
    }

    return board;
}

static Range exact_range(const char *a, const char *b) {
    Range range = monte_carlo_range_empty();

    monte_carlo_range_set_exact(&range, parse_card(a), parse_card(b));
    return range;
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

static const monte_carlo_seat_result_t *find_seat_result(
    const equity_result_t *result,
    uint32_t seat_index
) {
    uint32_t index;

    for (index = 0; index < result->active_seat_count; ++index) {
        if (result->seat_results[index].seat_index == seat_index) {
            return &result->seat_results[index];
        }
    }

    return NULL;
}

static void require_int(
    int condition,
    const char *message
) {
    if (!condition) {
        fprintf(stderr, "%s\n", message);
        exit(1);
    }
}

static void test_exact_river_unique_winner(void) {
    const char *board_cards[] = {"Kc", "7d", "3h", "4s", "5c"};
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    Seat seats[3];
    equity_result_t result;
    const monte_carlo_seat_result_t *hero_result;
    const monte_carlo_seat_result_t *villain_one_result;
    const monte_carlo_seat_result_t *villain_two_result;
    int status;

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ad"));
    seats[1] = monte_carlo_seat_from_hand(exact_hand("Ks", "Kh"));
    seats[2] = monte_carlo_seat_from_hand(exact_hand("Qs", "Qh"));

    status = calculate_range_equity(
        seats,
        3u,
        0u,
        exact_board(board_cards, 5u),
        &seed,
        1u,
        &result
    );

    require_int(status == POKER_CORE_STATUS_OK, "exact river winner status failed");
    require_int(result.active_seat_count == 3u, "exact river winner active seat count failed");

    hero_result = find_seat_result(&result, 0u);
    villain_one_result = find_seat_result(&result, 1u);
    villain_two_result = find_seat_result(&result, 2u);

    require_int(hero_result != NULL, "missing hero seat result");
    require_int(villain_one_result != NULL, "missing villain one seat result");
    require_int(villain_two_result != NULL, "missing villain two seat result");

    require_int(hero_result->loss_count == 1u, "hero should lose exact river winner test");
    require_int(hero_result->equity_units == 0u, "hero equity should be zero on exact river loss");
    require_int(villain_one_result->win_count == 1u, "villain one should win exact river test");
    require_int(
        villain_one_result->equity_units == MONTE_CARLO_EQUITY_UNIT_DENOM,
        "villain one should have full equity on exact river win"
    );
    require_int(villain_two_result->loss_count == 1u, "villain two should lose exact river test");
    require_int(villain_two_result->equity_units == 0u, "villain two equity should be zero");

    require_int(result.hero_losses == hero_result->loss_count, "hero loss count mismatch");
    require_int(result.hero_equity_units == hero_result->equity_units, "hero equity unit mismatch");

    printf("[seat-1] exact_river_unique_winner hero=%.4f villain1=%.4f villain2=%.4f\n",
           hero_result->equity_pct,
           villain_one_result->equity_pct,
           villain_two_result->equity_pct);
}

static void test_exact_three_way_split(void) {
    const char *board_cards[] = {"As", "Ks", "Qs", "Js", "Ts"};
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    Seat seats[3];
    equity_result_t result;
    const monte_carlo_seat_result_t *hero_result;
    const monte_carlo_seat_result_t *villain_one_result;
    const monte_carlo_seat_result_t *villain_two_result;
    int status;

    seats[0] = monte_carlo_seat_from_hand(exact_hand("2c", "3d"));
    seats[1] = monte_carlo_seat_from_hand(exact_hand("4c", "5d"));
    seats[2] = monte_carlo_seat_from_hand(exact_hand("6c", "7d"));

    status = calculate_range_equity(
        seats,
        3u,
        0u,
        exact_board(board_cards, 5u),
        &seed,
        1u,
        &result
    );

    require_int(status == POKER_CORE_STATUS_OK, "exact three-way split status failed");
    require_int(result.active_seat_count == 3u, "exact three-way split active seat count failed");

    hero_result = find_seat_result(&result, 0u);
    villain_one_result = find_seat_result(&result, 1u);
    villain_two_result = find_seat_result(&result, 2u);

    require_int(hero_result != NULL, "missing hero split seat result");
    require_int(villain_one_result != NULL, "missing villain one split seat result");
    require_int(villain_two_result != NULL, "missing villain two split seat result");

    require_int(hero_result->tie_count == 1u, "hero should tie exact split test");
    require_int(villain_one_result->tie_count == 1u, "villain one should tie exact split test");
    require_int(villain_two_result->tie_count == 1u, "villain two should tie exact split test");
    require_int(
        hero_result->equity_units == (MONTE_CARLO_EQUITY_UNIT_DENOM / 3u),
        "hero split units mismatch"
    );
    require_int(
        villain_one_result->equity_units == (MONTE_CARLO_EQUITY_UNIT_DENOM / 3u),
        "villain one split units mismatch"
    );
    require_int(
        villain_two_result->equity_units == (MONTE_CARLO_EQUITY_UNIT_DENOM / 3u),
        "villain two split units mismatch"
    );

    printf("[seat-2] exact_three_way_split hero=%.4f villain1=%.4f villain2=%.4f\n",
           hero_result->equity_pct,
           villain_one_result->equity_pct,
           villain_two_result->equity_pct);
}

static void test_three_way_preflop_equity_invariants(void) {
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    Seat seats[3];
    equity_result_t result;
    const monte_carlo_seat_result_t *hero_result;
    const monte_carlo_seat_result_t *villain_one_result;
    const monte_carlo_seat_result_t *villain_two_result;
    uint64_t total_units = 0;
    int status;

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ad"));
    seats[1] = monte_carlo_seat_from_hand(exact_hand("Ks", "Kh"));
    seats[2] = monte_carlo_seat_from_hand(exact_hand("Qs", "Qh"));

    status = calculate_range_equity(
        seats,
        3u,
        0u,
        monte_carlo_board_empty(),
        &seed,
        20000u,
        &result
    );

    require_int(status == POKER_CORE_STATUS_OK, "three-way preflop status failed");
    require_int(result.active_seat_count == 3u, "three-way preflop active seat count failed");

    hero_result = find_seat_result(&result, 0u);
    villain_one_result = find_seat_result(&result, 1u);
    villain_two_result = find_seat_result(&result, 2u);

    require_int(hero_result != NULL, "missing hero preflop seat result");
    require_int(villain_one_result != NULL, "missing villain one preflop seat result");
    require_int(villain_two_result != NULL, "missing villain two preflop seat result");

    total_units += hero_result->equity_units;
    total_units += villain_one_result->equity_units;
    total_units += villain_two_result->equity_units;

    require_int(
        total_units == (uint64_t)result.trials * (uint64_t)MONTE_CARLO_EQUITY_UNIT_DENOM,
        "three-way preflop equity units did not sum to 100%"
    );
    require_int(
        result.hero_equity_units == hero_result->equity_units &&
        result.hero_wins == hero_result->win_count &&
        result.hero_losses == hero_result->loss_count &&
        result.hero_ties == hero_result->tie_count,
        "hero summary fields did not mirror hero seat result"
    );
    require_int(
        hero_result->equity_pct > villain_one_result->equity_pct &&
        villain_one_result->equity_pct > villain_two_result->equity_pct,
        "AA vs KK vs QQ ordering failed"
    );

    printf("[seat-3] three_way_preflop hero=%.4f villain1=%.4f villain2=%.4f sum=100.0000\n",
           hero_result->equity_pct,
           villain_one_result->equity_pct,
           villain_two_result->equity_pct);
}

static void test_folded_seats_excluded_from_showdown_results(void) {
    const char *board_cards[] = {"2d", "3h", "4s", "5c", "7d"};
    uint64_t seed = MONTE_CARLO_DEFAULT_SEED;
    Seat seats[4];
    equity_result_t result;
    int status;

    seats[0] = monte_carlo_seat_from_hand(exact_hand("As", "Ad"));
    seats[1] = monte_carlo_active_seat_from_range(exact_range("Ks", "Kh"));
    seats[2] = monte_carlo_folded_seat_from_range(any_two_range());
    seats[3] = monte_carlo_folded_seat_from_range(exact_range("Qc", "Qd"));

    status = calculate_range_equity(
        seats,
        4u,
        0u,
        exact_board(board_cards, 5u),
        &seed,
        1u,
        &result
    );

    require_int(status == POKER_CORE_STATUS_OK, "folded seat exclusion status failed");
    require_int(result.active_seat_count == 2u, "folded seats should not appear in seat results");
    require_int(find_seat_result(&result, 2u) == NULL, "folded seat 2 leaked into seat results");
    require_int(find_seat_result(&result, 3u) == NULL, "folded seat 3 leaked into seat results");

    printf("[seat-4] folded_seats_excluded active_results=%u\n", result.active_seat_count);
}

int main(void) {
    test_exact_river_unique_winner();
    test_exact_three_way_split();
    test_three_way_preflop_equity_invariants();
    test_folded_seats_excluded_from_showdown_results();
    puts("seat equity tests passed");
    return 0;
}
