"""Background supervised imitation, matching train.py.

The network copies the scripted racer's choices. It is not trained with
reinforcement learning. The request thread stays free while this runs.
"""

from __future__ import annotations

import copy
import shutil
import threading

import numpy as np

from policy import ActorCritic
from server.store import PolicyStore, clone_policy
from train import evaluate, rollout


def _pct(value: float) -> str:
    """Same half-up rounding the page uses for Math.round(value * 100)."""
    return f"{int(float(value) * 100 + 0.5)}%"


def _report(raw: dict, races: int, seed0: int) -> dict:
    return {
        "winRate": float(raw["win_rate"]),
        "meanPlace": float(raw["mean_place"]),
        "coinsPerRace": float(raw["coins_per_race"]),
        "races": int(races),
        "seed0": int(seed0),
    }


def _fresh_status() -> dict:
    return {
        "running": False,
        "job": None,
        "phase": "idle",
        "message": "Ready to practice.",
        "progress": 0.0,
        "epoch": 0,
        "epochs": 0,
        "demoIndex": 0,
        "demoTotal": 0,
        "history": [],
        "heuristic": None,
        "heldout": None,
        "evaluation": None,
        "error": None,
    }


class JobManager:
    def __init__(self, store: PolicyStore) -> None:
        self.store = store
        self._lock = threading.Lock()
        self._status = _fresh_status()
        self._thread: threading.Thread | None = None

    def status(self) -> dict:
        with self._lock:
            return copy.deepcopy(self._status)

    def _update(self, **kwargs) -> None:
        with self._lock:
            self._status.update(kwargs)

    def wait(self, timeout: float | None = None) -> None:
        thread = self._thread
        if thread is not None:
            thread.join(timeout)

    def _ensure_idle(self) -> None:
        with self._lock:
            if self._status["running"]:
                raise RuntimeError("busy")

    def start_training(
        self,
        races: int = 400,
        epochs: int = 6,
        seed: int = 0,
        warm_start: bool = False,
        eval_n: int = 40,
        heldout_n: int = 80,
    ) -> dict:
        self._ensure_idle()
        self._update(
            running=True,
            job="train",
            phase="baseline",
            message="Watching the scripted racer on a practice set.",
            progress=0.02,
            epoch=0,
            epochs=int(epochs),
            demoIndex=0,
            demoTotal=int(races),
            history=[],
            heuristic=None,
            heldout=None,
            error=None,
        )
        self._thread = threading.Thread(
            target=self._train_guard,
            kwargs={
                "races": int(races),
                "epochs": int(epochs),
                "seed": int(seed),
                "warm_start": bool(warm_start),
                "eval_n": int(eval_n),
                "heldout_n": int(heldout_n),
            },
            daemon=True,
        )
        self._thread.start()
        return self.status()

    def start_evaluation(self, n: int = 40, seed0: int = 80_000) -> dict:
        self._ensure_idle()
        self._update(
            running=True,
            job="evaluate",
            phase="evaluate",
            message="Racing the saved network against the scripted racer.",
            progress=0.08,
            error=None,
            evaluation=None,
        )
        self._thread = threading.Thread(
            target=self._eval_guard,
            kwargs={"n": int(n), "seed0": int(seed0)},
            daemon=True,
        )
        self._thread.start()
        return self.status()

    def _train_guard(self, **kwargs) -> None:
        try:
            self._train(**kwargs)
        except Exception as exc:  # noqa: BLE001 — surface the failure on the dashboard
            self._update(
                phase="error",
                error=str(exc),
                message="Practice stopped before the weights were saved.",
                progress=0.0,
            )
            if self.store.path.exists():
                try:
                    self.store.load(self.store.path)
                except Exception:
                    pass
        finally:
            self._update(running=False, job=None)
            self._thread = None

    def _eval_guard(self, n: int, seed0: int) -> None:
        try:
            self._evaluate(n, seed0)
        except Exception as exc:  # noqa: BLE001
            self._update(phase="error", error=str(exc), message="The check-up did not finish.")
        finally:
            self._update(running=False, job=None)
            self._thread = None

    def _train(
        self,
        races: int,
        epochs: int,
        seed: int,
        warm_start: bool,
        eval_n: int,
        heldout_n: int,
    ) -> None:
        if self.store.path.exists():
            self.store.backup_path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.store.path, self.store.backup_path)
            self._update(message="Saved a backup of the current weights.")

        baseline_seed = 50_000
        heur = evaluate(None, n=eval_n, seed0=baseline_seed, heuristic=True)
        self._update(
            heuristic=_report(heur, eval_n, baseline_seed),
            phase="demos",
            progress=0.12,
            message="Collecting demonstration races from the scripted racer.",
        )

        observations = []
        actions = []
        for i in range(races):
            steps, _info = rollout(None, seed + i, heuristic=True)
            for obs, action, _reward, _value in steps:
                observations.append(obs)
                actions.append(action)
            if i % 20 == 0 or i + 1 == races:
                self._update(
                    demoIndex=i + 1,
                    progress=0.12 + 0.33 * ((i + 1) / max(races, 1)),
                    message=f"Demonstration race {i + 1} of {races}.",
                )

        if not actions:
            raise RuntimeError("No demonstration steps were collected.")

        obs_arr = np.stack(observations)
        act_arr = np.asarray(actions, dtype=np.int64)
        policy = ActorCritic(seed=seed, lr=4e-3)
        if warm_start and self.store.path.exists():
            policy.load(self.store.path)

        rng = np.random.default_rng(seed)
        order = np.arange(len(act_arr))
        batch = 512
        history: list[dict] = []

        for epoch in range(epochs):
            rng.shuffle(order)
            stats = {"loss": 0.0, "accuracy": 0.0}
            starts = list(range(0, len(order), batch))
            for bi, start in enumerate(starts):
                sl = order[start : start + batch]
                stats = policy.supervised(obs_arr[sl], act_arr[sl])
                if bi % 3 == 0 or bi + 1 == len(starts):
                    frac = (epoch + (bi + 1) / max(len(starts), 1)) / max(epochs, 1)
                    self._update(
                        phase="epoch",
                        epoch=epoch + 1,
                        progress=0.45 + 0.40 * frac,
                        message=(
                            f"Supervised pass {epoch + 1} of {epochs}. "
                            f"Copy accuracy {_pct(stats['accuracy'])}."
                        ),
                    )

            seed0 = 50_000 + epoch * 100
            report = evaluate(policy, n=eval_n, seed0=seed0, greedy=True)
            row = {
                "epoch": epoch + 1,
                "loss": float(stats["loss"]),
                "accuracy": float(stats["accuracy"]),
                "winRate": float(report["win_rate"]),
                "meanPlace": float(report["mean_place"]),
                "coinsPerRace": float(report["coins_per_race"]),
                "races": int(eval_n),
            }
            history.append(row)
            self.store.replace(clone_policy(policy))
            self._update(history=copy.deepcopy(history), epoch=epoch + 1)
            print(
                f"epoch {epoch + 1}  accuracy {stats['accuracy']:.0%}  "
                f"win {report['win_rate']:.0%}  place {report['mean_place']:.2f}",
                flush=True,
            )

        self._update(phase="heldout", progress=0.9, message="Scoring a fresh set of courses.")
        held_seed = 80_000
        net = evaluate(policy, n=heldout_n, seed0=held_seed, greedy=True)
        held_heur = evaluate(None, n=heldout_n, seed0=held_seed, heuristic=True)
        policy.save(self.store.path)
        self.store.replace(clone_policy(policy))
        heldout = {
            "network": _report(net, heldout_n, held_seed),
            "heuristic": _report(held_heur, heldout_n, held_seed),
            "seed0": held_seed,
            "races": int(heldout_n),
        }
        self._update(
            phase="done",
            progress=1.0,
            heldout=heldout,
            message=(
                f"Saved weights.npz. Held-out win rate {_pct(net['win_rate'])}, "
                f"scripted racer {_pct(held_heur['win_rate'])} on the same courses."
            ),
        )

    def _evaluate(self, n: int, seed0: int) -> None:
        policy = self.store.snapshot_copy()
        self._update(progress=0.25, message="The network is running its races.")
        net = evaluate(policy, n=n, seed0=seed0, greedy=True)
        self._update(progress=0.65, message="The scripted racer is running the same courses.")
        heur = evaluate(None, n=n, seed0=seed0, heuristic=True)
        self._update(
            phase="done",
            progress=1.0,
            evaluation={
                "network": _report(net, n, seed0),
                "heuristic": _report(heur, n, seed0),
                "seed0": int(seed0),
                "races": int(n),
            },
            message=(
                f"Check-up on {n} shared courses: network {_pct(net['win_rate'])}, "
                f"scripted {_pct(heur['win_rate'])}."
            ),
        )
