from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path


def main() -> int:
    repo_root = Path(__file__).resolve().parents[1]

    subprocess.run(["make", "shared"], cwd=repo_root, check=True)

    sys.path.insert(0, str(repo_root / "src" / "python"))
    import poker_api

    result = poker_api.get_equity(
        hero_cards=["As", "Ad"],
        list_of_villain_ranges=[
            {"KsKh": 1.0},
            {"QsQh": 1.0},
        ],
        board_cards=[],
        trials=20000,
        list_of_folded_ranges=[],
        seed=poker_api.MONTE_CARLO_DEFAULT_SEED,
    )

    if result["accepted_trials"] != 20000:
        raise RuntimeError(f"unexpected accepted trial count: {result['accepted_trials']}")

    total_pct = (
        result["hero_win_pct"] +
        result["hero_loss_pct"] +
        result["hero_tie_pct"]
    )
    if abs(total_pct - 100.0) > 1e-6:
        raise RuntimeError(f"percentages do not sum to 100: {total_pct}")

    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
