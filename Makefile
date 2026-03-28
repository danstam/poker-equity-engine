CC ?= cc
BASE_CFLAGS := -O3 -DNDEBUG -std=c11 -Wall -Wextra -Wpedantic
ifeq ($(NATIVE),1)
CPU_CFLAGS := -march=native
endif
CFLAGS ?= $(BASE_CFLAGS) $(CPU_CFLAGS)
PYTHON ?= python3

BUILD_DIR := build
GENERATOR := $(BUILD_DIR)/generate_tables
BENCHMARK := $(BUILD_DIR)/benchmark
CORRECTNESS := $(BUILD_DIR)/test_correctness
EQUITY := $(BUILD_DIR)/test_equity
WEIGHTED_RANGES := $(BUILD_DIR)/test_weighted_ranges
ENGINE_VALIDATION := $(BUILD_DIR)/test_engine_validation
SEAT_EQUITY := $(BUILD_DIR)/test_seat_equity
TABLES := src/tables.c

UNAME_S := $(shell uname -s)
ifeq ($(OS),Windows_NT)
SHARED_EXT := dll
SHARED_LDFLAGS := -shared
else ifeq ($(UNAME_S),Darwin)
SHARED_EXT := dylib
SHARED_LDFLAGS := -dynamiclib -Wl,-install_name,@rpath/libpoker_core.$(SHARED_EXT)
else
SHARED_EXT := so
SHARED_LDFLAGS := -shared
endif
SHARED_CFLAGS := $(CFLAGS) -fPIC -DPOKER_CORE_BUILD_SHARED
SHARED_LIB := $(BUILD_DIR)/libpoker_core.$(SHARED_EXT)

.PHONY: all generate shared benchmark correctness equity weighted_ranges engine_validation seat_equity python_bridge test backend frontend dev bundle bundle_backend clean

all: $(SHARED_LIB) $(BENCHMARK) $(CORRECTNESS) $(EQUITY) $(WEIGHTED_RANGES) $(ENGINE_VALIDATION) $(SEAT_EQUITY)

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR) src

$(GENERATOR): tools/generate_tables.c | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(GENERATOR) tools/generate_tables.c

$(TABLES): $(GENERATOR) include/evaluator7.h | $(BUILD_DIR)
	$(GENERATOR) $(TABLES)

$(SHARED_LIB): src/monte_carlo.c $(TABLES) include/evaluator7.h include/monte_carlo.h | $(BUILD_DIR)
	$(CC) $(SHARED_CFLAGS) -fvisibility=hidden -Iinclude $(SHARED_LDFLAGS) -o $(SHARED_LIB) src/monte_carlo.c $(TABLES)

$(BENCHMARK): tests/benchmark.c $(TABLES) include/evaluator7.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(BENCHMARK) tests/benchmark.c $(TABLES)

$(CORRECTNESS): tests/test_correctness.c $(TABLES) include/evaluator7.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(CORRECTNESS) tests/test_correctness.c $(TABLES)

$(EQUITY): tests/test_equity.c src/monte_carlo.c $(TABLES) include/evaluator7.h include/monte_carlo.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(EQUITY) tests/test_equity.c src/monte_carlo.c $(TABLES)

$(WEIGHTED_RANGES): tests/test_weighted_ranges.c src/monte_carlo.c $(TABLES) include/evaluator7.h include/monte_carlo.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(WEIGHTED_RANGES) tests/test_weighted_ranges.c src/monte_carlo.c $(TABLES)

$(ENGINE_VALIDATION): tests/test_engine_validation.c src/monte_carlo.c $(TABLES) include/evaluator7.h include/monte_carlo.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(ENGINE_VALIDATION) tests/test_engine_validation.c src/monte_carlo.c $(TABLES)

$(SEAT_EQUITY): tests/test_seat_equity.c src/monte_carlo.c $(TABLES) include/evaluator7.h include/monte_carlo.h | $(BUILD_DIR)
	$(CC) $(CFLAGS) -Iinclude -o $(SEAT_EQUITY) tests/test_seat_equity.c src/monte_carlo.c $(TABLES)

generate: $(TABLES)

shared: $(SHARED_LIB)

benchmark: $(BENCHMARK)

correctness: $(CORRECTNESS)
	$(CORRECTNESS)

equity: $(EQUITY)
	$(EQUITY)

weighted_ranges: $(WEIGHTED_RANGES)
	$(WEIGHTED_RANGES)

engine_validation: $(ENGINE_VALIDATION)
	$(ENGINE_VALIDATION)

seat_equity: $(SEAT_EQUITY)
	$(SEAT_EQUITY)

python_bridge: $(SHARED_LIB)
	$(PYTHON) tests/test_python_bridge.py

test: correctness equity weighted_ranges engine_validation seat_equity

backend: $(SHARED_LIB)
	./scripts/run_backend.sh

frontend:
	cd frontend && npm run dev -- --host 127.0.0.1

dev: $(SHARED_LIB)
	./scripts/dev.sh

bundle:
	./scripts/bundle_project.sh

bundle_backend:
	./scripts/bundle_project.sh project_bundle_backend.json --backend-only

clean:
	rm -rf $(BUILD_DIR) $(TABLES)
