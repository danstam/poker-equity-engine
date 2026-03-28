#include "evaluator7.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    const char *name;
    const char *cards[7];
    uint16_t expected_category;
} test_case_t;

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

static uint16_t evaluate_spec(const char *const cards[7]) {
    evaluator7_hand_t hand = hand_empty();
    size_t i;

    for (i = 0; i < 7u; ++i) {
        hand_add_card(&hand, parse_card(cards[i]));
    }

    return evaluate7(&hand);
}

int main(void) {
    static const test_case_t cases[] = {
        {
            "high-card",
            {"As", "Kd", "9c", "7h", "5s", "4d", "2c"},
            1u
        },
        {
            "pair",
            {"As", "Ad", "Kc", "9h", "7s", "5d", "2c"},
            2u
        },
        {
            "two-pair",
            {"As", "Ad", "Kc", "Kh", "7s", "5d", "2c"},
            3u
        },
        {
            "trips",
            {"As", "Ad", "Ac", "Kh", "9s", "5d", "2c"},
            4u
        },
        {
            "straight",
            {"As", "Kd", "Qc", "Jh", "Ts", "4d", "2c"},
            5u
        },
        {
            "flush",
            {"Ah", "Jh", "8h", "5h", "2h", "Kc", "9d"},
            6u
        },
        {
            "full-house",
            {"As", "Ad", "Ac", "Kh", "Kc", "5d", "2c"},
            7u
        },
        {
            "quads",
            {"As", "Ad", "Ac", "Ah", "Kc", "5d", "2c"},
            8u
        },
        {
            "straight-flush",
            {"9s", "8s", "7s", "6s", "5s", "Kc", "2d"},
            9u
        }
    };
    uint16_t scores[sizeof(cases) / sizeof(cases[0])];
    size_t i;

    for (i = 0; i < sizeof(cases) / sizeof(cases[0]); ++i) {
        const uint16_t score = evaluate_spec(cases[i].cards);
        const uint16_t category = (uint16_t)(score >> EVALUATOR7_HAND_CATEGORY_SHIFT);

        scores[i] = score;
        if (category != cases[i].expected_category) {
            fprintf(
                stderr,
                "category mismatch for %s: expected=%u actual=%u score=%u\n",
                cases[i].name,
                (unsigned)cases[i].expected_category,
                (unsigned)category,
                (unsigned)score
            );
            return 1;
        }
    }

    for (i = 1; i < sizeof(cases) / sizeof(cases[0]); ++i) {
        if (scores[i - 1] >= scores[i]) {
            fprintf(
                stderr,
                "hierarchy violation: %s score=%u should be lower than %s score=%u\n",
                cases[i - 1].name,
                (unsigned)scores[i - 1],
                cases[i].name,
                (unsigned)scores[i]
            );
            return 1;
        }
    }

    for (i = 0; i < sizeof(cases) / sizeof(cases[0]); ++i) {
        printf("%s score=%u category=%u\n",
               cases[i].name,
               (unsigned)scores[i],
               (unsigned)(scores[i] >> EVALUATOR7_HAND_CATEGORY_SHIFT));
    }

    puts("correctness tests passed");

    return 0;
}
