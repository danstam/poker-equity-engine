#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum {
    RANK_COUNT = 13,
    FLUSH_LOOKUP_SIZE = 8192,
    PERF_HASH_ROW_SHIFT = 12,
    MIN_CARDS = 7,
    HAND_CATEGORY_SHIFT = 12,
    HIGH_CARD = 1 << HAND_CATEGORY_SHIFT,
    PAIR = 2 << HAND_CATEGORY_SHIFT,
    TWO_PAIR = 3 << HAND_CATEGORY_SHIFT,
    THREE_OF_A_KIND = 4 << HAND_CATEGORY_SHIFT,
    STRAIGHT = 5 << HAND_CATEGORY_SHIFT,
    FLUSH = 6 << HAND_CATEGORY_SHIFT,
    FULL_HOUSE = 7 << HAND_CATEGORY_SHIFT,
    FOUR_OF_A_KIND = 8 << HAND_CATEGORY_SHIFT,
    STRAIGHT_FLUSH = 9 << HAND_CATEGORY_SHIFT
};

typedef struct {
    uint32_t original_index;
    size_t count;
    uint32_t *keys;
} Row;

static const uint32_t RANKS[RANK_COUNT] = {
    0x2000u, 0x8001u, 0x11000u, 0x3a000u, 0x91000u, 0x176005u, 0x366000u,
    0x41a013u, 0x47802eu, 0x479068u, 0x48c0e4u, 0x48f211u, 0x494493u
};

static const uint16_t FLUSH_RANKS[RANK_COUNT] = {
    1u, 2u, 4u, 8u, 16u, 32u, 64u, 128u, 256u, 512u, 1024u, 2048u, 4096u
};

static const uint32_t MAX_KEY = 4u * 0x494493u + 3u * 0x48f211u;

static uint16_t *orig_lookup;
static uint16_t *dense_lookup;
static uint16_t flush_lookup[FLUSH_LOOKUP_SIZE];
static uint32_t *row_offsets;
static size_t dense_lookup_len;
static size_t row_count;

static void fail(const char *message) {
    fprintf(stderr, "generate_tables: %s\n", message);
    exit(1);
}

static void fail_perror(const char *message) {
    fprintf(stderr, "generate_tables: %s: %s\n", message, strerror(errno));
    exit(1);
}

static void *xcalloc(size_t count, size_t size) {
    void *ptr = calloc(count, size);

    if (ptr == NULL) {
        fail_perror("calloc failed");
    }

    return ptr;
}

static void *xmalloc(size_t size) {
    void *ptr = malloc(size);

    if (ptr == NULL) {
        fail_perror("malloc failed");
    }

    return ptr;
}

static unsigned get_biggest_straight(uint64_t ranks) {
    const uint64_t rank_mask =
        (0x1111111111111ULL & ranks) |
        ((0x2222222222222ULL & ranks) >> 1) |
        ((0x4444444444444ULL & ranks) >> 2);
    unsigned i;

    for (i = 9; i-- > 0;) {
        if (((rank_mask >> (4u * i)) & 0x11111ULL) == 0x11111ULL) {
            return i + 4u;
        }
    }

    if ((rank_mask & 0x1000000001111ULL) == 0x1000000001111ULL) {
        return 3u;
    }

    return 0u;
}

static unsigned get_key(uint64_t ranks, int flush) {
    unsigned key = 0;
    unsigned rank;

    for (rank = 0; rank < RANK_COUNT; ++rank) {
        const unsigned count = (unsigned)((ranks >> (4u * rank)) & 0xfULL);

        key += count * (flush ? FLUSH_RANKS[rank] : RANKS[rank]);
    }

    return key;
}

static unsigned populate_lookup(
    uint64_t ranks,
    unsigned ncards,
    unsigned hand_value,
    unsigned end_rank,
    unsigned max_pair,
    unsigned max_trips,
    unsigned max_straight,
    int flush
) {
    unsigned rank;

    if (ncards == 5u) {
        ++hand_value;
    }

    if (ncards >= MIN_CARDS || (flush && ncards >= 5u)) {
        const unsigned key = get_key(ranks, flush);

        if (flush) {
            if (flush_lookup[key] != 0 && flush_lookup[key] != hand_value) {
                fail("flush lookup collision with different value");
            }
            flush_lookup[key] = (uint16_t)hand_value;
        } else {
            if (orig_lookup[key] != 0 && orig_lookup[key] != hand_value) {
                fail("non-flush lookup collision with different value");
            }
            orig_lookup[key] = (uint16_t)hand_value;
        }

        if (ncards == 7u) {
            return hand_value;
        }
    }

    for (rank = 0; rank < end_rank; ++rank) {
        const uint64_t new_ranks = ranks + (1ULL << (4u * rank));
        const unsigned rank_count = (unsigned)((new_ranks >> (4u * rank)) & 0xfULL);

        if (rank_count == 2u && rank >= max_pair) {
            continue;
        }
        if (rank_count == 3u && rank >= max_trips) {
            continue;
        }
        if (rank_count >= 4u) {
            continue;
        }
        if (get_biggest_straight(new_ranks) > max_straight) {
            continue;
        }

        hand_value = populate_lookup(
            new_ranks,
            ncards + 1u,
            hand_value,
            rank + 1u,
            max_pair,
            max_trips,
            max_straight,
            flush
        );
    }

    return hand_value;
}

static void build_tables(void) {
    static const unsigned rc = RANK_COUNT;
    unsigned hand_value;
    unsigned rank;
    unsigned rank1;
    unsigned rank2;

    orig_lookup = xcalloc((size_t)MAX_KEY + 1u, sizeof(*orig_lookup));

    hand_value = HIGH_CARD;
    hand_value = populate_lookup(0ULL, 0u, hand_value, rc, 0u, 0u, 0u, 0);

    hand_value = PAIR;
    for (rank = 0; rank < rc; ++rank) {
        hand_value = populate_lookup(2ULL << (4u * rank), 2u, hand_value, rc, 0u, 0u, 0u, 0);
    }

    hand_value = TWO_PAIR;
    for (rank1 = 0; rank1 < rc; ++rank1) {
        for (rank2 = 0; rank2 < rank1; ++rank2) {
            hand_value = populate_lookup(
                (2ULL << (4u * rank1)) + (2ULL << (4u * rank2)),
                4u,
                hand_value,
                rc,
                rank2,
                0u,
                0u,
                0
            );
        }
    }

    hand_value = THREE_OF_A_KIND;
    for (rank = 0; rank < rc; ++rank) {
        hand_value = populate_lookup(3ULL << (4u * rank), 3u, hand_value, rc, 0u, rank, 0u, 0);
    }

    hand_value = STRAIGHT;
    hand_value = populate_lookup(0x1000000001111ULL, 5u, hand_value, rc, rc, rc, 3u, 0);
    for (rank = 4; rank < rc; ++rank) {
        hand_value = populate_lookup(0x11111ULL << (4u * (rank - 4u)), 5u, hand_value, rc, rc, rc, rank, 0);
    }

    hand_value = FLUSH;
    hand_value = populate_lookup(0ULL, 0u, hand_value, rc, 0u, 0u, 0u, 1);

    hand_value = FULL_HOUSE;
    for (rank1 = 0; rank1 < rc; ++rank1) {
        for (rank2 = 0; rank2 < rc; ++rank2) {
            if (rank1 == rank2) {
                continue;
            }
            hand_value = populate_lookup(
                (3ULL << (4u * rank1)) + (2ULL << (4u * rank2)),
                5u,
                hand_value,
                rc,
                rank2,
                rank1,
                rc,
                0
            );
        }
    }

    hand_value = FOUR_OF_A_KIND;
    for (rank = 0; rank < rc; ++rank) {
        hand_value = populate_lookup(4ULL << (4u * rank), 4u, hand_value, rc, rc, rc, rc, 0);
    }

    hand_value = STRAIGHT_FLUSH;
    hand_value = populate_lookup(0x1000000001111ULL, 5u, hand_value, rc, 0u, 0u, 3u, 1);
    for (rank = 4; rank < rc; ++rank) {
        hand_value = populate_lookup(0x11111ULL << (4u * (rank - 4u)), 5u, hand_value, rc, 0u, 0u, rank, 1);
    }
}

static int compare_rows_desc(const void *lhs, const void *rhs) {
    const Row *a = (const Row *)lhs;
    const Row *b = (const Row *)rhs;

    if (a->count < b->count) {
        return 1;
    }
    if (a->count > b->count) {
        return -1;
    }
    if (a->original_index < b->original_index) {
        return -1;
    }
    if (a->original_index > b->original_index) {
        return 1;
    }
    return 0;
}

static int row_fits(const Row *row, size_t offset) {
    size_t i;

    for (i = 0; i < row->count; ++i) {
        const uint32_t key = row->keys[i];
        const size_t new_index = (size_t)(key & ((1u << PERF_HASH_ROW_SHIFT) - 1u)) + offset;
        const uint16_t current = dense_lookup[new_index];
        const uint16_t incoming = orig_lookup[key];

        if (new_index > (size_t)MAX_KEY) {
            fail("perfect hash exceeded dense lookup allocation");
        }

        if (current != 0 && current != incoming) {
            return 0;
        }
    }

    return 1;
}

static void place_row(const Row *row, size_t offset, size_t *max_index) {
    size_t i;

    for (i = 0; i < row->count; ++i) {
        const uint32_t key = row->keys[i];
        const size_t new_index = (size_t)(key & ((1u << PERF_HASH_ROW_SHIFT) - 1u)) + offset;

        if (new_index > (size_t)MAX_KEY) {
            fail("perfect hash placement exceeded dense lookup allocation");
        }
        if (new_index > *max_index) {
            *max_index = new_index;
        }
        dense_lookup[new_index] = orig_lookup[key];
    }
}

static void calculate_perfect_hash(void) {
    size_t *counts;
    size_t *write_positions;
    Row *rows;
    size_t row_index;
    uint32_t key;
    size_t max_index = 0;

    row_count = ((size_t)MAX_KEY >> PERF_HASH_ROW_SHIFT) + 1u;
    counts = xcalloc(row_count, sizeof(*counts));
    write_positions = xcalloc(row_count, sizeof(*write_positions));
    row_offsets = xcalloc(row_count, sizeof(*row_offsets));
    dense_lookup = xcalloc((size_t)MAX_KEY + 1u, sizeof(*dense_lookup));
    rows = xcalloc(row_count, sizeof(*rows));

    for (key = 0; key <= MAX_KEY; ++key) {
        if (orig_lookup[key] != 0) {
            ++counts[key >> PERF_HASH_ROW_SHIFT];
        }
    }

    for (row_index = 0; row_index < row_count; ++row_index) {
        rows[row_index].original_index = (uint32_t)row_index;
        rows[row_index].count = counts[row_index];
        if (counts[row_index] != 0) {
            rows[row_index].keys = xmalloc(counts[row_index] * sizeof(*rows[row_index].keys));
        }
    }

    for (key = 0; key <= MAX_KEY; ++key) {
        if (orig_lookup[key] != 0) {
            const size_t row = (size_t)(key >> PERF_HASH_ROW_SHIFT);
            rows[row].keys[write_positions[row]++] = key;
        }
    }

    qsort(rows, row_count, sizeof(*rows), compare_rows_desc);

    for (row_index = 0; row_index < row_count; ++row_index) {
        const Row *row = &rows[row_index];
        size_t offset = 0;

        while (!row_fits(row, offset)) {
            ++offset;
        }

        row_offsets[row->original_index] = (uint32_t)(int32_t)(
            (int64_t)offset - ((int64_t)row->original_index << PERF_HASH_ROW_SHIFT)
        );
        place_row(row, offset, &max_index);
    }

    dense_lookup_len = max_index + 1u;

    for (row_index = 0; row_index < row_count; ++row_index) {
        free(rows[row_index].keys);
    }
    free(rows);
    free(write_positions);
    free(counts);
}

static void write_u16_array(FILE *out, const char *declaration, const uint16_t *values, size_t count) {
    size_t i;

    fprintf(out, "%s[%zu] = {\n", declaration, count);
    for (i = 0; i < count; ++i) {
        if (i % 8u == 0u) {
            fputs("    ", out);
        }
        fprintf(out, "%u", (unsigned)values[i]);
        if (i + 1u != count) {
            fputs(", ", out);
        }
        if (i % 8u == 7u || i + 1u == count) {
            fputc('\n', out);
        }
    }
    fputs("};\n\n", out);
}

static void write_u32_array(FILE *out, const char *declaration, const uint32_t *values, size_t count) {
    size_t i;

    fprintf(out, "%s[%zu] = {\n", declaration, count);
    for (i = 0; i < count; ++i) {
        if (i % 6u == 0u) {
            fputs("    ", out);
        }
        fprintf(out, "0x%08x", values[i]);
        if (i + 1u != count) {
            fputs(", ", out);
        }
        if (i % 6u == 5u || i + 1u == count) {
            fputc('\n', out);
        }
    }
    fputs("};\n", out);
}

static void write_tables_file(const char *output_path) {
    FILE *out = fopen(output_path, "w");

    if (out == NULL) {
        fail_perror("failed to open output file");
    }

    fputs("/* Auto-generated by tools/generate_tables.c. Do not edit manually. */\n", out);
    fputs("#include <stdint.h>\n", out);
    fputs("#include \"evaluator7.h\"\n\n", out);

    write_u16_array(out, "const uint16_t FLUSH_LOOKUP", flush_lookup, FLUSH_LOOKUP_SIZE);
    write_u16_array(out, "const uint16_t LOOKUP", dense_lookup, dense_lookup_len);
    write_u32_array(out, "const uint32_t PERF_HASH_ROW_OFFSETS", row_offsets, row_count);

    if (fclose(out) != 0) {
        fail_perror("failed to close output file");
    }
}

int main(int argc, char **argv) {
    const char *output_path = "src/tables.c";

    if (argc > 2) {
        fprintf(stderr, "usage: %s [output_path]\n", argv[0]);
        return 1;
    }
    if (argc == 2) {
        output_path = argv[1];
    }

    build_tables();
    calculate_perfect_hash();
    write_tables_file(output_path);

    free(row_offsets);
    free(dense_lookup);
    free(orig_lookup);

    return 0;
}
