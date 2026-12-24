"""Watch the trained pet run one stadium race."""

from __future__ import annotations

import argparse

import numpy as np

from policy import ActorCritic
from stadium import Stadium
from train import WEIGHTS

EVENT_LABELS = {
    "start": "GO — clean start",
    "late_start": "late off the line",
    "false_start": "false start",
    "jump": "jump",
    "clear": "cleared a hurdle",
    "crash": "hit a hurdle and landed in the water",
    "banana": "picked up a banana",
    "slip": "slipped on a banana",
    "green_pad": "green speed pad",
    "red_pad": "stepped on the pad too early",
    "exit_water": "jumped out of the water",
    "stuck_water": "stayed in the water, hurdle is close",
    "finish": "crossed the line",
}


def watch(seed: int) -> dict:
    if not WEIGHTS.exists():
        raise SystemExit("No weights yet. Run python train.py first.")
    policy = ActorCritic()
    policy.load(WEIGHTS)
    stadium = Stadium()
    obs = stadium.reset(seed)
    rng = np.random.default_rng(0)
    done = False
    info: dict = {}
    print(f"Course: {', '.join(stadium.course_kinds)}")
    print(f"GO flash on tick {stadium.go_tick}")
    while not done:
        action, _ = policy.act(obs, rng, greedy=True)
        obs, _, done, info = stadium.step(action)
    for tick, event in stadium.log:
        label = EVENT_LABELS.get(event, event)
        print(f"  t={tick:3d}  {label}")
    names = {"You": "You", "Mochi": "Mochi", "Pixel": "Pixel", "Bruno": "Bruno"}
    print()
    for name, finish, position in info["field"]:
        if finish is None:
            line = f"still on the track at {position:.0f}"
        else:
            line = f"finished on tick {finish}"
        print(f"  {names[name]:6}  {line}")
    place = info["place"]
    coins = info["coins"]
    print()
    if info["sole_win"]:
        print(f"1st place. {coins} coins.")
    else:
        print(f"Place {place}. {coins} coins.")
    return info


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run one local Paw Society race")
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()
    watch(args.seed)
