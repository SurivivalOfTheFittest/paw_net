"""Shared copy of the trained actor-critic.

Races read it. Training publishes a fresh copy when an epoch finishes.
The architecture and observation width stay exactly as policy.py defines them.
"""

from __future__ import annotations

import threading
from pathlib import Path

import numpy as np

from policy import ActorCritic
from stadium import N_ACTIONS, OBS_DIM
from train import WEIGHTS

PARAM_NAMES = ("W1", "b1", "W2", "b2", "Wpi", "bpi", "Wv", "bv")


def clone_policy(src: ActorCritic) -> ActorCritic:
    dst = ActorCritic(hidden=int(src.hidden), seed=0, lr=float(src.lr))
    for name in PARAM_NAMES:
        setattr(dst, name, np.array(getattr(src, name), copy=True))
    return dst


def _check_shapes(policy: ActorCritic) -> None:
    if tuple(policy.W1.shape) != (OBS_DIM, 64):
        raise ValueError("This file is not a Paw Society network.")
    if tuple(policy.Wpi.shape) != (64, N_ACTIONS):
        raise ValueError("This file is not a Paw Society network.")
    if tuple(policy.Wv.shape) != (64, 1):
        raise ValueError("This file is not a Paw Society network.")


class PolicyStore:
    def __init__(self, path: Path | None = None) -> None:
        self.path = Path(path) if path is not None else WEIGHTS
        self.backup_path = self.path.with_name("weights.backup.npz")
        self._lock = threading.Lock()
        self.policy = ActorCritic()
        self.loaded_from_disk = False
        if self.path.exists():
            self.policy.load(self.path)
            _check_shapes(self.policy)
            self.loaded_from_disk = True

    def infer(self, obs: np.ndarray) -> tuple[np.ndarray, float]:
        with self._lock:
            logits, value, _ = self.policy.forward(obs)
        return np.asarray(logits, dtype=np.float64), float(value)

    def replace(self, policy: ActorCritic) -> None:
        _check_shapes(policy)
        with self._lock:
            self.policy = policy
            self.loaded_from_disk = True

    def save(self, path: Path | None = None) -> None:
        target = self.path if path is None else Path(path)
        with self._lock:
            self.policy.save(target)

    def load(self, path: Path | None = None) -> None:
        target = self.path if path is None else Path(path)
        trial = ActorCritic()
        trial.load(target)
        _check_shapes(trial)
        with self._lock:
            self.policy = trial
            self.loaded_from_disk = True

    def snapshot_copy(self) -> ActorCritic:
        with self._lock:
            return clone_policy(self.policy)

    def info(self) -> dict:
        exists = self.path.exists()
        modified = None
        size = None
        if exists:
            stat = self.path.stat()
            from datetime import datetime

            modified = datetime.fromtimestamp(stat.st_mtime).isoformat(timespec="seconds")
            size = int(stat.st_size)
        return {
            "loaded": self.loaded_from_disk,
            "exists": exists,
            "path": self.path.name,
            "backup": self.backup_path.exists(),
            "hidden": 64,
            "obsDim": OBS_DIM,
            "actions": N_ACTIONS,
            "bytes": size,
            "modified": modified,
        }
