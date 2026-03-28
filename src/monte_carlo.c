#include "monte_carlo.h"

#include <stddef.h>
#include <string.h>

typedef struct {
    uint8_t cards[2];
} combo_cards_t;

static combo_cards_t combo_cards[MONTE_CARLO_RANGE_COMBO_COUNT];
static int combo_tables_initialized = 0;

static uint64_t splitmix64_next(uint64_t *state) {
    uint64_t z;

    *state += 0x9e3779b97f4a7c15ULL;
    z = *state;
    z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
    z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
    return z ^ (z >> 31);
}

static double splitmix64_next_unit_double(uint64_t *state) {
    return (double)(splitmix64_next(state) >> 11) * (1.0 / 9007199254740992.0);
}

static void monte_carlo_init_combo_tables(void) {
    uint32_t combo_index = 0;
    uint8_t card_a;

    if (combo_tables_initialized) {
        return;
    }

    for (card_a = 0; card_a < EVALUATOR7_CARD_COUNT; ++card_a) {
        uint8_t card_b;

        for (card_b = (uint8_t)(card_a + 1u); card_b < EVALUATOR7_CARD_COUNT; ++card_b) {
            combo_cards[combo_index].cards[0] = card_a;
            combo_cards[combo_index].cards[1] = card_b;
            ++combo_index;
        }
    }

    combo_tables_initialized = 1;
}

static evaluator7_hand_t merge_states(evaluator7_hand_t a, evaluator7_hand_t b) {
    evaluator7_hand_t merged;

    merged.key64 = a.key64 + b.key64 - (0x3333ULL << 48);
    merged.mask64 = a.mask64 | b.mask64;
    return merged;
}

static size_t build_remaining_deck(uint64_t dead_mask, uint8_t *remaining) {
    size_t count = 0;
    uint8_t card_id;

    for (card_id = 0; card_id < EVALUATOR7_CARD_COUNT; ++card_id) {
        if ((dead_mask & monte_carlo_card_bit(card_id)) == 0) {
            remaining[count++] = card_id;
        }
    }

    return count;
}

static void draw_random_board_cards(
    const uint8_t *remaining_deck,
    size_t remaining_count,
    uint8_t *scratch_deck,
    uint8_t cards_to_draw,
    uint64_t *rng_state,
    uint8_t *drawn_cards
) {
    uint8_t draw_index;

    memcpy(scratch_deck, remaining_deck, remaining_count);

    for (draw_index = 0; draw_index < cards_to_draw; ++draw_index) {
        const size_t offset = remaining_count - (size_t)draw_index;
        const size_t swap_index =
            (size_t)draw_index + (size_t)(splitmix64_next(rng_state) % (uint64_t)offset);
        const uint8_t tmp = scratch_deck[draw_index];

        scratch_deck[draw_index] = scratch_deck[swap_index];
        scratch_deck[swap_index] = tmp;
        drawn_cards[draw_index] = scratch_deck[draw_index];
    }
}

static void shuffle_seat_order(uint32_t *indices, uint32_t count, uint64_t *seed) {
    uint32_t i;

    for (i = count; i > 1u; --i) {
        const uint32_t swap_index = (uint32_t)(splitmix64_next(seed) % (uint64_t)i);
        const uint32_t tmp = indices[i - 1u];

        indices[i - 1u] = indices[swap_index];
        indices[swap_index] = tmp;
    }
}

static int is_valid_weight(float weight) {
    return weight >= 0.0f && weight <= 1.0f;
}

static int seat_range_has_weight(const Range *range) {
    uint32_t combo_index;

    for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
        if (range->weights[combo_index] > 0.0f) {
            return 1;
        }
    }

    return 0;
}

static int seat_range_has_legal_weight(const Range *range, uint64_t dead_mask) {
    uint32_t combo_index;

    for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
        if (range->weights[combo_index] <= 0.0f) {
            continue;
        }

        if (((monte_carlo_card_bit(combo_cards[combo_index].cards[0]) |
              monte_carlo_card_bit(combo_cards[combo_index].cards[1])) & dead_mask) == 0) {
            return 1;
        }
    }

    return 0;
}

static int range_is_any_two(const Range *range) {
    uint32_t combo_index;

    for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
        if (range->weights[combo_index] != 1.0f) {
            return 0;
        }
    }

    return 1;
}

static void sample_any_two_combo(uint64_t dead_mask, uint64_t *seed, Hand *sampled_hand) {
    uint8_t remaining_cards[EVALUATOR7_CARD_COUNT];
    size_t remaining_count = build_remaining_deck(dead_mask, remaining_cards);
    size_t first_index;
    size_t second_index;
    uint8_t first_card;

    first_index = (size_t)(splitmix64_next(seed) % (uint64_t)remaining_count);
    first_card = remaining_cards[first_index];
    remaining_cards[first_index] = remaining_cards[remaining_count - 1u];
    --remaining_count;
    second_index = (size_t)(splitmix64_next(seed) % (uint64_t)remaining_count);

    sampled_hand->state = hand_empty();
    sampled_hand->card_mask = 0;
    sampled_hand->count = 0;
    monte_carlo_hand_add_card(sampled_hand, first_card);
    monte_carlo_hand_add_card(sampled_hand, remaining_cards[second_index]);
}

static int sample_weighted_combo(
    const Range *range,
    uint64_t dead_mask,
    uint64_t *seed,
    Hand *sampled_hand,
    int *deadlock
) {
    double total_weight = 0.0;
    uint32_t combo_index;
    uint32_t last_legal_combo = MONTE_CARLO_RANGE_COMBO_COUNT;
    double pick;
    double cumulative = 0.0;

    *deadlock = 0;

    for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
        const float weight = range->weights[combo_index];

        if (weight <= 0.0f) {
            continue;
        }

        if (((monte_carlo_card_bit(combo_cards[combo_index].cards[0]) |
              monte_carlo_card_bit(combo_cards[combo_index].cards[1])) & dead_mask) != 0) {
            continue;
        }

        total_weight += (double)weight;
        last_legal_combo = combo_index;
    }

    if (total_weight <= 0.0 || last_legal_combo == MONTE_CARLO_RANGE_COMBO_COUNT) {
        *deadlock = 1;
        return 0;
    }

    pick = splitmix64_next_unit_double(seed) * total_weight;

    for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
        const float weight = range->weights[combo_index];

        if (weight <= 0.0f) {
            continue;
        }

        if (((monte_carlo_card_bit(combo_cards[combo_index].cards[0]) |
              monte_carlo_card_bit(combo_cards[combo_index].cards[1])) & dead_mask) != 0) {
            continue;
        }

        cumulative += (double)weight;
        if (pick < cumulative) {
            sampled_hand->state = hand_empty();
            sampled_hand->card_mask = 0;
            sampled_hand->count = 0;
            monte_carlo_hand_add_card(sampled_hand, combo_cards[combo_index].cards[0]);
            monte_carlo_hand_add_card(sampled_hand, combo_cards[combo_index].cards[1]);
            return 1;
        }
    }

    sampled_hand->state = hand_empty();
    sampled_hand->card_mask = 0;
    sampled_hand->count = 0;
    monte_carlo_hand_add_card(sampled_hand, combo_cards[last_legal_combo].cards[0]);
    monte_carlo_hand_add_card(sampled_hand, combo_cards[last_legal_combo].cards[1]);
    return 1;
}

static int seat_is_active(monte_carlo_seat_kind_t kind) {
    return kind == MONTE_CARLO_SEAT_EXACT || kind == MONTE_CARLO_SEAT_ACTIVE_RANGE;
}

static int run_sampling_trial(
    const Seat *seats,
    uint32_t seat_count,
    const Hand *exact_or_sampled_hands,
    const uint32_t *sampled_seat_indices,
    uint32_t sampled_seat_count,
    const int *sampled_seat_any_two,
    uint64_t base_dead_mask,
    Board current_board,
    uint64_t *seed,
    Hand *trial_hands,
    uint8_t *drawn_board_cards,
    int *deadlock_out
) {
    uint32_t shuffled_indices[MONTE_CARLO_MAX_SEATS];
    uint64_t dead_mask = base_dead_mask;
    uint32_t sampled_index;
    uint8_t remaining_deck[EVALUATOR7_CARD_COUNT];
    uint8_t scratch_deck[EVALUATOR7_CARD_COUNT];
    const uint8_t cards_to_draw = (uint8_t)(5u - current_board.count);
    size_t remaining_count;

    *deadlock_out = 0;
    memcpy(trial_hands, exact_or_sampled_hands, seat_count * sizeof(*trial_hands));
    memcpy(shuffled_indices, sampled_seat_indices, sampled_seat_count * sizeof(*shuffled_indices));
    shuffle_seat_order(shuffled_indices, sampled_seat_count, seed);

    for (sampled_index = 0; sampled_index < sampled_seat_count; ++sampled_index) {
        const uint32_t sampled_seat = shuffled_indices[sampled_index];

        if (sampled_seat_any_two[sampled_seat]) {
            sample_any_two_combo(dead_mask, seed, &trial_hands[sampled_seat]);
        } else if (!sample_weighted_combo(
                       &seats[sampled_seat].range,
                       dead_mask,
                       seed,
                       &trial_hands[sampled_seat],
                       deadlock_out)) {
            return 0;
        }

        if ((trial_hands[sampled_seat].card_mask & dead_mask) != 0) {
            return 0;
        }

        dead_mask |= trial_hands[sampled_seat].card_mask;
    }

    remaining_count = build_remaining_deck(dead_mask, remaining_deck);
    if ((size_t)cards_to_draw > remaining_count) {
        *deadlock_out = 1;
        return 0;
    }

    draw_random_board_cards(
        remaining_deck,
        remaining_count,
        scratch_deck,
        cards_to_draw,
        seed,
        drawn_board_cards
    );

    return 1;
}

uint32_t monte_carlo_combo_index(uint8_t card_a, uint8_t card_b) {
    uint32_t index = 0;
    uint8_t low = card_a;
    uint8_t high = card_b;
    uint8_t i;

    monte_carlo_init_combo_tables();

    if (low > high) {
        low = card_b;
        high = card_a;
    }

    for (i = 0; i < low; ++i) {
        index += (uint32_t)(EVALUATOR7_CARD_COUNT - i - 1u);
    }

    index += (uint32_t)(high - low - 1u);
    return index;
}

void monte_carlo_range_set_combo_weight(Range *range, uint8_t card_a, uint8_t card_b, float weight) {
    if (range == NULL || card_a == card_b || !is_valid_weight(weight)) {
        return;
    }

    range->weights[monte_carlo_combo_index(card_a, card_b)] = weight;
}

float monte_carlo_range_get_combo_weight(const Range *range, uint8_t card_a, uint8_t card_b) {
    if (range == NULL || card_a == card_b) {
        return 0.0f;
    }

    return range->weights[monte_carlo_combo_index(card_a, card_b)];
}

void monte_carlo_range_set_exact(Range *range, uint8_t card_a, uint8_t card_b) {
    if (range == NULL || card_a == card_b) {
        return;
    }

    *range = monte_carlo_range_empty();
    monte_carlo_range_set_combo_weight(range, card_a, card_b, 1.0f);
}

int calculate_range_equity(
    const Seat *seats,
    uint32_t seat_count,
    uint32_t hero_index,
    Board current_board,
    uint64_t *seed,
    uint32_t trials,
    equity_result_t *out_result
) {
    equity_result_t result;
    Hand exact_or_sampled_hands[MONTE_CARLO_MAX_SEATS];
    uint32_t sampled_seat_indices[MONTE_CARLO_MAX_SEATS];
    int sampled_seat_any_two[MONTE_CARLO_MAX_SEATS];
    int seat_result_indices[MONTE_CARLO_MAX_SEATS];
    uint32_t sampled_seat_count = 0;
    uint32_t active_seat_count = 0;
    uint64_t base_dead_mask = current_board.card_mask;
    uint32_t seat_index;

    monte_carlo_init_combo_tables();
    memset(&result, 0, sizeof(result));
    if (out_result != NULL) {
        memset(out_result, 0, sizeof(*out_result));
    }

    if (out_result == NULL || seats == NULL || seed == NULL || seat_count == 0u ||
        seat_count > MONTE_CARLO_MAX_SEATS || hero_index >= seat_count ||
        trials == 0u || current_board.count > 5u) {
        return POKER_CORE_STATUS_INVALID_INPUT;
    }

    for (seat_index = 0; seat_index < seat_count; ++seat_index) {
        exact_or_sampled_hands[seat_index] = monte_carlo_hand_empty();
        sampled_seat_any_two[seat_index] = 0;
        seat_result_indices[seat_index] = -1;

        switch (seats[seat_index].kind) {
            case MONTE_CARLO_SEAT_ABSENT:
                break;
            case MONTE_CARLO_SEAT_EXACT:
                if (seats[seat_index].hand.count != 2u ||
                    (seats[seat_index].hand.card_mask & base_dead_mask) != 0) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }
                exact_or_sampled_hands[seat_index] = seats[seat_index].hand;
                base_dead_mask |= seats[seat_index].hand.card_mask;
                seat_result_indices[seat_index] = (int)result.active_seat_count;
                result.seat_results[result.active_seat_count].seat_index = seat_index;
                ++result.active_seat_count;
                ++active_seat_count;
                break;
            case MONTE_CARLO_SEAT_ACTIVE_RANGE:
            case MONTE_CARLO_SEAT_FOLDED_RANGE: {
                uint32_t combo_index;

                if (!seat_range_has_weight(&seats[seat_index].range)) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }
                for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
                    if (!is_valid_weight(seats[seat_index].range.weights[combo_index])) {
                        return POKER_CORE_STATUS_INVALID_INPUT;
                    }
                }
                if (!seat_range_has_legal_weight(&seats[seat_index].range, base_dead_mask)) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }

                sampled_seat_indices[sampled_seat_count++] = seat_index;
                sampled_seat_any_two[seat_index] = range_is_any_two(&seats[seat_index].range);
                if (seats[seat_index].kind == MONTE_CARLO_SEAT_ACTIVE_RANGE) {
                    seat_result_indices[seat_index] = (int)result.active_seat_count;
                    result.seat_results[result.active_seat_count].seat_index = seat_index;
                    ++result.active_seat_count;
                    ++active_seat_count;
                }
                break;
            }
            default:
                return POKER_CORE_STATUS_INVALID_INPUT;
        }
    }

    if (!seat_is_active(seats[hero_index].kind) || active_seat_count == 0u) {
        return POKER_CORE_STATUS_INVALID_INPUT;
    }

    while (result.trials < trials) {
        Hand trial_hands[MONTE_CARLO_MAX_SEATS];
        int deadlock = 0;
        uint8_t drawn_board_cards[5];
        uint16_t best_score = 0;
        uint16_t scores[MONTE_CARLO_MAX_SEATS];
        uint32_t top_count = 0;

        if (!run_sampling_trial(
                seats,
                seat_count,
                exact_or_sampled_hands,
                sampled_seat_indices,
                sampled_seat_count,
                sampled_seat_any_two,
                base_dead_mask,
                current_board,
                seed,
                trial_hands,
                drawn_board_cards,
                &deadlock)) {
            ++result.retry_count;
            if (deadlock) {
                ++result.deadlock_count;
            }
            continue;
        }

        for (seat_index = 0; seat_index < seat_count; ++seat_index) {
            scores[seat_index] = 0;
            if (seat_is_active(seats[seat_index].kind)) {
                evaluator7_hand_t final_state = merge_states(trial_hands[seat_index].state, current_board.state);
                const uint8_t cards_to_draw = (uint8_t)(5u - current_board.count);
                uint8_t draw_index;
                uint16_t score;

                for (draw_index = 0; draw_index < cards_to_draw; ++draw_index) {
                    hand_add_card(&final_state, drawn_board_cards[draw_index]);
                }

                score = evaluate7(&final_state);
                scores[seat_index] = score;
                if (score > best_score) {
                    best_score = score;
                    top_count = 1u;
                } else if (score == best_score) {
                    ++top_count;
                }
            }
        }

        for (seat_index = 0; seat_index < seat_count; ++seat_index) {
            monte_carlo_seat_result_t *seat_result;

            if (!seat_is_active(seats[seat_index].kind)) {
                continue;
            }

            seat_result = &result.seat_results[seat_result_indices[seat_index]];
            if (scores[seat_index] == best_score) {
                if (top_count == 1u) {
                    ++seat_result->win_count;
                } else {
                    ++seat_result->tie_count;
                }
                seat_result->equity_units +=
                    (uint64_t)(MONTE_CARLO_EQUITY_UNIT_DENOM / top_count);
            } else {
                ++seat_result->loss_count;
            }
        }

        ++result.trials;
    }

    for (seat_index = 0; seat_index < result.active_seat_count; ++seat_index) {
        monte_carlo_seat_result_t *seat_result = &result.seat_results[seat_index];

        seat_result->win_pct = 100.0 * (double)seat_result->win_count / (double)result.trials;
        seat_result->loss_pct = 100.0 * (double)seat_result->loss_count / (double)result.trials;
        seat_result->tie_pct = 100.0 * (double)seat_result->tie_count / (double)result.trials;
        seat_result->equity_pct =
            100.0 * (double)seat_result->equity_units /
            ((double)MONTE_CARLO_EQUITY_UNIT_DENOM * (double)result.trials);

        if (seat_result->seat_index == hero_index) {
            result.hero_wins = seat_result->win_count;
            result.hero_losses = seat_result->loss_count;
            result.hero_ties = seat_result->tie_count;
            result.hero_equity_units = seat_result->equity_units;
            result.hero_win_pct = seat_result->win_pct;
            result.hero_loss_pct = seat_result->loss_pct;
            result.hero_tie_pct = seat_result->tie_pct;
            result.hero_equity_pct = seat_result->equity_pct;
        }
    }

    *out_result = result;
    return POKER_CORE_STATUS_OK;
}

equity_result_t calculate_equity(
    Hand hero,
    Hand villain,
    Board current_board,
    uint64_t *seed,
    uint32_t trials
) {
    Seat seats[2];
    equity_result_t result;

    seats[0] = monte_carlo_seat_from_hand(hero);
    seats[1] = monte_carlo_seat_from_hand(villain);
    memset(&result, 0, sizeof(result));
    if (calculate_range_equity(seats, 2u, 0u, current_board, seed, trials, &result) !=
        POKER_CORE_STATUS_OK) {
        memset(&result, 0, sizeof(result));
    }
    return result;
}

int monte_carlo_calculate_all_equities_hidden(
    const Seat *seats,
    uint32_t seat_count,
    Board current_board,
    uint64_t *seed,
    uint32_t trials,
    uint64_t *equity_units_out,
    uint32_t *retry_count_out,
    uint32_t *deadlock_count_out
) {
    Hand exact_or_sampled_hands[MONTE_CARLO_MAX_SEATS];
    uint32_t sampled_seat_indices[MONTE_CARLO_MAX_SEATS];
    int sampled_seat_any_two[MONTE_CARLO_MAX_SEATS];
    uint32_t sampled_seat_count = 0;
    uint32_t active_seat_count = 0;
    uint64_t base_dead_mask = current_board.card_mask;
    uint32_t seat_index;
    uint32_t retries = 0;
    uint32_t deadlocks = 0;
    uint32_t accepted_trials = 0;

    monte_carlo_init_combo_tables();

    if (equity_units_out != NULL) {
        memset(equity_units_out, 0, seat_count * sizeof(*equity_units_out));
    }
    if (retry_count_out != NULL) {
        *retry_count_out = 0;
    }
    if (deadlock_count_out != NULL) {
        *deadlock_count_out = 0;
    }

    if (seats == NULL || seed == NULL || equity_units_out == NULL ||
        seat_count == 0u || seat_count > MONTE_CARLO_MAX_SEATS ||
        trials == 0u || current_board.count > 5u) {
        return POKER_CORE_STATUS_INVALID_INPUT;
    }

    for (seat_index = 0; seat_index < seat_count; ++seat_index) {
        exact_or_sampled_hands[seat_index] = monte_carlo_hand_empty();
        sampled_seat_any_two[seat_index] = 0;

        switch (seats[seat_index].kind) {
            case MONTE_CARLO_SEAT_ABSENT:
                break;
            case MONTE_CARLO_SEAT_EXACT:
                if (seats[seat_index].hand.count != 2u ||
                    (seats[seat_index].hand.card_mask & base_dead_mask) != 0) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }
                exact_or_sampled_hands[seat_index] = seats[seat_index].hand;
                base_dead_mask |= seats[seat_index].hand.card_mask;
                ++active_seat_count;
                break;
            case MONTE_CARLO_SEAT_ACTIVE_RANGE:
            case MONTE_CARLO_SEAT_FOLDED_RANGE: {
                uint32_t combo_index;

                if (!seat_range_has_weight(&seats[seat_index].range)) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }
                for (combo_index = 0; combo_index < MONTE_CARLO_RANGE_COMBO_COUNT; ++combo_index) {
                    if (!is_valid_weight(seats[seat_index].range.weights[combo_index])) {
                        return POKER_CORE_STATUS_INVALID_INPUT;
                    }
                }
                if (!seat_range_has_legal_weight(&seats[seat_index].range, base_dead_mask)) {
                    return POKER_CORE_STATUS_INVALID_INPUT;
                }

                sampled_seat_indices[sampled_seat_count++] = seat_index;
                sampled_seat_any_two[seat_index] = range_is_any_two(&seats[seat_index].range);
                if (seats[seat_index].kind == MONTE_CARLO_SEAT_ACTIVE_RANGE) {
                    ++active_seat_count;
                }
                break;
            }
            default:
                return POKER_CORE_STATUS_INVALID_INPUT;
        }
    }

    if (active_seat_count == 0u) {
        return POKER_CORE_STATUS_INVALID_INPUT;
    }

    while (accepted_trials < trials) {
        Hand trial_hands[MONTE_CARLO_MAX_SEATS];
        uint8_t drawn_board_cards[5];
        int deadlock = 0;
        uint16_t best_score = 0;
        uint32_t top_count = 0;
        uint16_t scores[MONTE_CARLO_MAX_SEATS];

        if (!run_sampling_trial(
                seats,
                seat_count,
                exact_or_sampled_hands,
                sampled_seat_indices,
                sampled_seat_count,
                sampled_seat_any_two,
                base_dead_mask,
                current_board,
                seed,
                trial_hands,
                drawn_board_cards,
                &deadlock)) {
            ++retries;
            if (deadlock) {
                ++deadlocks;
            }
            continue;
        }

        for (seat_index = 0; seat_index < seat_count; ++seat_index) {
            scores[seat_index] = 0;
            if (seat_is_active(seats[seat_index].kind)) {
                evaluator7_hand_t final_state = merge_states(trial_hands[seat_index].state, current_board.state);
                const uint8_t cards_to_draw = (uint8_t)(5u - current_board.count);
                uint8_t draw_index;

                for (draw_index = 0; draw_index < cards_to_draw; ++draw_index) {
                    hand_add_card(&final_state, drawn_board_cards[draw_index]);
                }

                scores[seat_index] = evaluate7(&final_state);
                if (scores[seat_index] > best_score) {
                    best_score = scores[seat_index];
                    top_count = 1u;
                } else if (scores[seat_index] == best_score) {
                    ++top_count;
                }
            }
        }

        for (seat_index = 0; seat_index < seat_count; ++seat_index) {
            if (scores[seat_index] == best_score && top_count != 0u) {
                equity_units_out[seat_index] += (uint64_t)(MONTE_CARLO_EQUITY_UNIT_DENOM / top_count);
            }
        }

        ++accepted_trials;
    }

    if (retry_count_out != NULL) {
        *retry_count_out = retries;
    }
    if (deadlock_count_out != NULL) {
        *deadlock_count_out = deadlocks;
    }

    return POKER_CORE_STATUS_OK;
}
