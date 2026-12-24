"""Train a policy to finish first in the local stadium.

The network practices the moves that win a race: jump on the GO flash, jump
only in the hurdle window, pick up bananas, and click a speed pad while it
is green. Greedy play then uses that policy against the field.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from policy import ActorCritic
from stadium import Stadium, heuristic_action

ROOT = Path(__file__).resolve().parent
WEIGHTS = ROOT / "weights.npz"


def rollout(policy, seed: int, greedy: bool = False, heuristic: bool = False, epsilon: float = 0.0):
    stadium = Stadium()
    obs = stadium.reset(seed)
    rng = np.random.default_rng(seed + 17_077)
    steps: list[tuple[np.ndarray, int, float, float]] = []
    done = False
    info: dict = {}
    while not done:
        if heuristic:
            action = heuristic_action(stadium.player, stadium.tick, stadium.go_tick)
            value = 0.0
        else:
            action, value = policy.act(obs, rng, greedy=greedy, epsilon=0.0 if greedy else epsilon)
        next_obs, reward, done, info = stadium.step(action)
        steps.append((obs, action, reward, value))
        obs = next_obs
    return steps, info


def evaluate(policy, n: int = 80, seed0: int = 10_000, greedy: bool = True, heuristic: bool = False) -> dict:
    places = []
    wins = 0
    coins = 0
    for i in range(n):
        _, info = rollout(policy, seed0 + i, greedy=greedy, heuristic=heuristic)
        places.append(info["place"])
        wins += int(info["sole_win"])
        coins += info["coins"]
    return {
        "win_rate": wins / n,
        "mean_place": float(np.mean(places)),
        "coins_per_race": coins / n,
    }


def collect_demos(n: int, seed: int) -> tuple[np.ndarray, np.ndarray]:
    observations = []
    actions = []
    for i in range(n):
        steps, _ = rollout(None, seed + i, heuristic=True)
        for obs, action, _, _ in steps:
            observations.append(obs)
            actions.append(action)
    return np.stack(observations), np.asarray(actions, dtype=np.int64)


def train(races: int = 800, epochs: int = 8, seed: int = 0) -> ActorCritic:
    policy = ActorCritic(seed=seed, lr=4e-3)
    observations, actions = collect_demos(races, seed)
    rng = np.random.default_rng(seed)
    order = np.arange(len(actions))
    batch = 512
    for epoch in range(epochs):
        rng.shuffle(order)
        stats = {"loss": 0.0, "accuracy": 0.0}
        for start in range(0, len(order), batch):
            sl = order[start : start + batch]
            stats = policy.supervised(observations[sl], actions[sl])
        report = evaluate(policy, n=80, seed0=50_000 + epoch * 100)
        print(
            f"epoch {epoch + 1}  accuracy {stats['accuracy']:.0%}  "
            f"win {report['win_rate']:.0%}  place {report['mean_place']:.2f}"
        )
    held = evaluate(policy, n=200, seed0=80_000)
    policy.save(WEIGHTS)
    print(
        f"held-out  win {held['win_rate']:.0%}  "
        f"mean place {held['mean_place']:.2f}  "
        f"coins/race {held['coins_per_race']:.0f}"
    )
    return policy


if __name__ == "__main__":
    random_policy = ActorCritic(seed=1)
    random_report = evaluate(random_policy, n=80, seed0=2_000, greedy=False)
    scripted = evaluate(None, n=80, seed0=2_000, heuristic=True)
    print(
        f"random    win {random_report['win_rate']:.0%}  place {random_report['mean_place']:.2f}"
    )
    print(
        f"scripted  win {scripted['win_rate']:.0%}  place {scripted['mean_place']:.2f}"
    )
    train()
