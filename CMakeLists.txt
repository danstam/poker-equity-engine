cmake_minimum_required(VERSION 3.20)

project(evaluator7 C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

enable_testing()

if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release CACHE STRING "Build type" FORCE)
endif()

add_executable(generate_tables
    tools/generate_tables.c
)

if(MSVC)
    target_compile_options(generate_tables PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(generate_tables PRIVATE -O3 -DNDEBUG -Wall -Wextra -Wpedantic)
endif()

set(GENERATED_TABLES "${CMAKE_CURRENT_SOURCE_DIR}/src/tables.c")

add_custom_command(
    OUTPUT "${GENERATED_TABLES}"
    COMMAND "${CMAKE_COMMAND}" -E make_directory "${CMAKE_CURRENT_SOURCE_DIR}/src"
    COMMAND $<TARGET_FILE:generate_tables> "${GENERATED_TABLES}"
    DEPENDS generate_tables tools/generate_tables.c include/evaluator7.h
    BYPRODUCTS "${GENERATED_TABLES}"
    COMMENT "Generating src/tables.c"
    VERBATIM
)

add_custom_target(generate_evaluator7_tables
    DEPENDS "${GENERATED_TABLES}"
)

add_library(poker_core SHARED
    src/monte_carlo.c
    "${GENERATED_TABLES}"
)

add_dependencies(poker_core generate_evaluator7_tables)
target_include_directories(poker_core PUBLIC include)
target_compile_definitions(poker_core PRIVATE POKER_CORE_BUILD_SHARED)
set_target_properties(poker_core PROPERTIES
    OUTPUT_NAME poker_core
    POSITION_INDEPENDENT_CODE ON
)

if(MSVC)
    target_compile_options(poker_core PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(poker_core PRIVATE -O3 -DNDEBUG -fvisibility=hidden -march=native -Wall -Wextra -Wpedantic)
    target_link_options(poker_core PRIVATE -O3)
    set_target_properties(poker_core PROPERTIES C_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN YES)
endif()

add_executable(benchmark
    tests/benchmark.c
    "${GENERATED_TABLES}"
)

add_dependencies(benchmark generate_evaluator7_tables)
target_include_directories(benchmark PRIVATE include)

if(MSVC)
    target_compile_options(benchmark PRIVATE /O2 /GL /W4 /wd4204)
else()
    target_compile_options(benchmark PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(benchmark PRIVATE -O3)
endif()

add_executable(test_correctness
    tests/test_correctness.c
    "${GENERATED_TABLES}"
)

add_dependencies(test_correctness generate_evaluator7_tables)
target_include_directories(test_correctness PRIVATE include)

if(MSVC)
    target_compile_options(test_correctness PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(test_correctness PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(test_correctness PRIVATE -O3)
endif()

add_test(NAME evaluator7_correctness COMMAND test_correctness)

add_executable(test_equity
    tests/test_equity.c
    src/monte_carlo.c
    "${GENERATED_TABLES}"
)

add_dependencies(test_equity generate_evaluator7_tables)
target_include_directories(test_equity PRIVATE include)

if(MSVC)
    target_compile_options(test_equity PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(test_equity PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(test_equity PRIVATE -O3)
endif()

add_test(NAME monte_carlo_equity COMMAND test_equity)

add_executable(test_weighted_ranges
    tests/test_weighted_ranges.c
    src/monte_carlo.c
    "${GENERATED_TABLES}"
)

add_dependencies(test_weighted_ranges generate_evaluator7_tables)
target_include_directories(test_weighted_ranges PRIVATE include)

if(MSVC)
    target_compile_options(test_weighted_ranges PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(test_weighted_ranges PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(test_weighted_ranges PRIVATE -O3)
endif()

add_test(NAME monte_carlo_weighted_ranges COMMAND test_weighted_ranges)

add_executable(test_engine_validation
    tests/test_engine_validation.c
    src/monte_carlo.c
    "${GENERATED_TABLES}"
)

add_dependencies(test_engine_validation generate_evaluator7_tables)
target_include_directories(test_engine_validation PRIVATE include)

if(MSVC)
    target_compile_options(test_engine_validation PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(test_engine_validation PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(test_engine_validation PRIVATE -O3)
endif()

add_test(NAME monte_carlo_engine_validation COMMAND test_engine_validation)

add_executable(test_seat_equity
    tests/test_seat_equity.c
    src/monte_carlo.c
    "${GENERATED_TABLES}"
)

add_dependencies(test_seat_equity generate_evaluator7_tables)
target_include_directories(test_seat_equity PRIVATE include)

if(MSVC)
    target_compile_options(test_seat_equity PRIVATE /O2 /W4 /wd4204)
else()
    target_compile_options(test_seat_equity PRIVATE -O3 -DNDEBUG -march=native -Wall -Wextra -Wpedantic)
    target_link_options(test_seat_equity PRIVATE -O3)
endif()

add_test(NAME monte_carlo_seat_equity COMMAND test_seat_equity)
