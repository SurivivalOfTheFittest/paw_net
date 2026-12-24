"""Small actor-critic policy. NumPy only, so training stays local and light."""

from __future__ import annotations

from pathlib import Path

import numpy as np

from stadium import N_ACTIONS, OBS_DIM


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.sum(exp, axis=-1, keepdims=True)


class ActorCritic:
    def __init__(self, hidden: int = 64, seed: int = 0, lr: float = 2.5e-3) -> None:
        rng = np.random.default_rng(seed)
        self.hidden = hidden
        self.lr = lr

        def weight(n_in: int, n_out: int, scale: float | None = None) -> np.ndarray:
            if scale is None:
                scale = np.sqrt(2.0 / n_in)
            return rng.normal(0.0, scale, size=(n_in, n_out)).astype(np.float64)

        self.W1 = weight(OBS_DIM, hidden)
        self.b1 = np.zeros(hidden)
        self.W2 = weight(hidden, hidden)
        self.b2 = np.zeros(hidden)
        self.Wpi = weight(hidden, N_ACTIONS, scale=0.01)
        self.bpi = np.zeros(N_ACTIONS)
        self.Wv = weight(hidden, 1, scale=0.01)
        self.bv = np.zeros(1)

        self._params = ["W1", "b1", "W2", "b2", "Wpi", "bpi", "Wv", "bv"]
        self._m = {name: np.zeros_like(getattr(self, name)) for name in self._params}
        self._v = {name: np.zeros_like(getattr(self, name)) for name in self._params}
        self._step = 0

    def forward(self, obs: np.ndarray) -> tuple[np.ndarray, np.ndarray, dict]:
        x = np.asarray(obs, dtype=np.float64)
        single = x.ndim == 1
        if single:
            x = x[None, :]
        z1 = x @ self.W1 + self.b1
        h1 = np.maximum(z1, 0.0)
        z2 = h1 @ self.W2 + self.b2
        h2 = np.maximum(z2, 0.0)
        logits = h2 @ self.Wpi + self.bpi
        value = (h2 @ self.Wv + self.bv).reshape(-1)
        cache = {"x": x, "z1": z1, "h1": h1, "z2": z2, "h2": h2, "logits": logits}
        if single:
            return logits[0], float(value[0]), cache
        return logits, value, cache

    def act(
        self,
        obs: np.ndarray,
        rng: np.random.Generator,
        greedy: bool = False,
        epsilon: float = 0.0,
    ) -> tuple[int, float]:
        logits, value, _ = self.forward(obs)
        probs = _softmax(logits)
        if greedy:
            action = int(np.argmax(probs))
        elif rng.random() < epsilon:
            action = int(rng.integers(0, N_ACTIONS))
        else:
            action = int(rng.choice(N_ACTIONS, p=probs))
        return action, float(value)

    def supervised(self, obs: np.ndarray, actions: np.ndarray) -> dict[str, float]:
        """Fit the policy to demonstrated race actions."""
        logits, _, cache = self.forward(obs)
        probs = _softmax(logits)
        log_probs = np.log(np.clip(probs, 1e-8, 1.0))
        chosen = log_probs[np.arange(len(actions)), actions]
        counts = np.bincount(actions, minlength=N_ACTIONS).astype(np.float64)
        weights = counts.sum() / np.maximum(counts, 1.0)
        weights /= weights.mean()
        sample_w = weights[actions]

        dlogits = probs.copy()
        dlogits[np.arange(len(actions)), actions] -= 1.0
        dlogits *= sample_w[:, None]
        dlogits /= len(actions)
        grads = self._backward(cache, dlogits, np.zeros((len(actions), 1)))
        self._adam(grads)
        accuracy = float(np.mean(np.argmax(logits, axis=1) == actions))
        return {"loss": float(-np.mean(chosen * sample_w)), "accuracy": accuracy}

    def _backward(self, cache: dict, dlogits: np.ndarray, dvalue: np.ndarray) -> dict[str, np.ndarray]:
        h2 = cache["h2"]
        h1 = cache["h1"]
        x = cache["x"]
        grads = {
            "Wpi": h2.T @ dlogits,
            "bpi": dlogits.sum(axis=0),
            "Wv": h2.T @ dvalue,
            "bv": dvalue.sum(axis=0),
        }
        dh2 = dlogits @ self.Wpi.T + dvalue @ self.Wv.T
        dz2 = dh2 * (cache["z2"] > 0)
        grads["W2"] = h1.T @ dz2
        grads["b2"] = dz2.sum(axis=0)
        dh1 = dz2 @ self.W2.T
        dz1 = dh1 * (cache["z1"] > 0)
        grads["W1"] = x.T @ dz1
        grads["b1"] = dz1.sum(axis=0)
        return grads

    def _adam(self, grads: dict[str, np.ndarray]) -> None:
        self._step += 1
        b1, b2, eps = 0.9, 0.999, 1e-8
        clip = 1.0
        norm = np.sqrt(sum(float(np.sum(g * g)) for g in grads.values()))
        scale = clip / norm if norm > clip else 1.0
        for name in self._params:
            grad = grads[name] * scale
            self._m[name] = b1 * self._m[name] + (1.0 - b1) * grad
            self._v[name] = b2 * self._v[name] + (1.0 - b2) * (grad * grad)
            mhat = self._m[name] / (1.0 - b1**self._step)
            vhat = self._v[name] / (1.0 - b2**self._step)
            param = getattr(self, name)
            param -= self.lr * mhat / (np.sqrt(vhat) + eps)

    def save(self, path: str | Path) -> None:
        payload = {name: getattr(self, name) for name in self._params}
        payload["hidden"] = np.array([self.hidden])
        np.savez(path, **payload)

    def load(self, path: str | Path) -> None:
        data = np.load(path)
        for name in self._params:
            setattr(self, name, data[name])
        self._m = {name: np.zeros_like(getattr(self, name)) for name in self._params}
        self._v = {name: np.zeros_like(getattr(self, name)) for name in self._params}
        self._step = 0
