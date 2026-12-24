"""One Stadium per race, so two browsers never share a track."""

from __future__ import annotations

import uuid

import numpy as np

from stadium import COAST, INTERACT, JUMP, Stadium, heuristic_action

from server.serialize import blank_stats, decision_row, race_payload, softmax, tally
from server.store import PolicyStore

MODES = ("human", "heuristic", "network")


class RaceError(Exception):
    def __init__(self, status: int, detail: str) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail


class RaceSession:
    def __init__(self, store: PolicyStore, mode: str) -> None:
        if mode not in MODES:
            raise RaceError(400, "Pick human, heuristic, or network.")
        self.store = store
        self.id = uuid.uuid4().hex[:12]
        self.mode = mode
        self.stadium = Stadium()
        self.generation = 0
        self.seed = 0
        self.done = False
        self.decisions: list[dict] = []
        self.stats = blank_stats()
        self.last_action: int | None = None
        self.last_event: str | None = None
        self.final_info: dict | None = None

    def reset(self, seed: int | None = None, mode: str | None = None) -> dict:
        if mode is not None:
            if mode not in MODES:
                raise RaceError(400, "Pick human, heuristic, or network.")
            self.mode = mode
        if seed is None:
            seed = int(np.random.default_rng().integers(0, 1_000_000))
        self.seed = int(seed)
        self.stadium.reset(self.seed)
        self.generation += 1
        self.done = False
        self.decisions = []
        self.stats = blank_stats()
        self.last_action = None
        self.last_event = None
        self.final_info = None
        return self.to_dict()

    def set_mode(self, mode: str) -> dict:
        if mode not in MODES:
            raise RaceError(400, "Pick human, heuristic, or network.")
        self.mode = mode
        return self.to_dict()

    def step(self, action: int | None, generation: int | None = None) -> dict:
        if generation is not None and int(generation) != self.generation:
            return self.to_dict()
        if self.done:
            return self.to_dict()

        stadium = self.stadium
        tick = stadium.tick
        obs = stadium.observation()
        logits, value = self.store.infer(obs)
        probs = softmax(logits)
        model_action = int(np.argmax(probs))

        if self.mode == "human":
            chosen = COAST if action is None else int(action)
            if chosen not in (COAST, JUMP, INTERACT):
                raise RaceError(400, "Action must be coast, jump, or grab.")
        elif self.mode == "heuristic":
            chosen = heuristic_action(stadium.player, stadium.tick, stadium.go_tick)
        else:
            chosen = model_action

        _obs, _reward, done, info = stadium.step(chosen)
        event = info.get("event")
        self.last_action = chosen
        self.last_event = event
        self.done = bool(done)
        if done:
            self.final_info = info
        tally(self.stats, event)
        self.decisions.append(decision_row(tick, chosen, model_action, event, probs, value))
        return self.to_dict()

    def to_dict(self) -> dict:
        return race_payload(self)


class RaceManager:
    def __init__(self, store: PolicyStore) -> None:
        self.store = store
        self.races: dict[str, RaceSession] = {}
        self.order: list[str] = []

    def _get(self, race_id: str) -> RaceSession:
        try:
            return self.races[race_id]
        except KeyError as exc:
            raise RaceError(404, "That race has already left the stadium.") from exc

    def create(self, mode: str = "human", seed: int | None = None) -> dict:
        session = RaceSession(self.store, mode)
        session.reset(seed=seed)
        self.races[session.id] = session
        self.order.append(session.id)
        while len(self.order) > 24:
            stale = self.order.pop(0)
            self.races.pop(stale, None)
        return session.to_dict()

    def get(self, race_id: str) -> dict:
        return self._get(race_id).to_dict()

    def reset(
        self,
        race_id: str,
        seed: int | None = None,
        mode: str | None = None,
        random_seed: bool = False,
    ) -> dict:
        session = self._get(race_id)
        return session.reset(seed=None if random_seed else seed, mode=mode)

    def set_mode(self, race_id: str, mode: str) -> dict:
        return self._get(race_id).set_mode(mode)

    def step(self, race_id: str, action: int | None, generation: int | None = None) -> dict:
        return self._get(race_id).step(action, generation)
