"""API sessions stay on top of the real stadium and the saved network."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from stadium import Obstacle, Stadium

from server.serialize import JUMP_WINDOW, brain_from
from server.sessions import RaceManager
from server.store import PolicyStore
from server.trainer import JobManager


def _play(manager: RaceManager, mode: str, seed: int) -> dict:
    state = manager.create(mode, seed)
    guard = 0
    while not state["done"] and guard < 120:
        state = manager.step(state["id"], 0, state["generation"])
        guard += 1
    return state


class SessionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.store = PolicyStore()
        self.races = RaceManager(self.store)

    def test_same_seed_lays_out_the_same_course(self) -> None:
        first = self.races.create("network", 42)
        second = self.races.create("network", 42)
        self.assertEqual(first["goTick"], second["goTick"])
        self.assertEqual(first["length"], 80)
        self.assertEqual([pet["name"] for pet in first["pets"]], ["You", "Mochi", "Pixel", "Bruno"])
        self.assertEqual(
            [(o["kind"], o["x"]) for o in first["pets"][0]["obstacles"]],
            [(o["kind"], o["x"]) for o in second["pets"][0]["obstacles"]],
        )

    def test_network_playback_is_deterministic(self) -> None:
        first = _play(self.races, "network", 7)
        second = _play(self.races, "network", 7)
        self.assertTrue(first["done"])
        self.assertEqual(
            [row["action"] for row in first["decisions"]],
            [row["action"] for row in second["decisions"]],
        )
        self.assertEqual(
            [round(pet["x"], 4) for pet in first["pets"]],
            [round(pet["x"], 4) for pet in second["pets"]],
        )
        self.assertEqual(len(first["brain"]["probs"]), 3)

    def test_false_start_uses_the_real_rule(self) -> None:
        state = self.races.create("human", 11)
        self.assertGreaterEqual(state["goTick"], 4)
        state = self.races.step(state["id"], 1, state["generation"])
        you = state["pets"][0]
        self.assertEqual(state["lastEvent"], "false_start")
        self.assertEqual(you["x"], 0)
        self.assertGreater(you["lock"], 0)
        self.assertTrue(state["hints"]["falseStart"])
        self.assertEqual(state["stats"]["falseStarts"], 1)

    def test_stale_generation_does_not_move_the_race(self) -> None:
        state = self.races.create("human", 5)
        again = self.races.step(state["id"], 1, state["generation"] + 3)
        self.assertEqual(again["tick"], state["tick"])
        self.assertIsNone(again["lastEvent"])

    def test_jump_window_matches_the_network_input(self) -> None:
        stadium = Stadium()
        stadium.reset(seed=3)
        stadium.player.racing = True
        stadium.player.x = 28.5
        stadium.player.obstacles = [Obstacle(30.0, "hurdle")]
        obs = stadium.observation()
        brain = brain_from(self.store, stadium, obs)
        self.assertEqual(float(obs[JUMP_WINDOW]), 1.0)
        self.assertTrue(brain["jumpWindow"])
        self.assertEqual(brain["nextKind"], "hurdle")
        self.assertAlmostEqual(brain["distNext"], 1.5)

        stadium.player.x = 0.0
        obs = stadium.observation()
        brain = brain_from(self.store, stadium, obs)
        self.assertEqual(float(obs[JUMP_WINDOW]), 0.0)
        self.assertFalse(brain["jumpWindow"])
        self.assertAlmostEqual(brain["distNext"], 30.0)

    def test_mode_switch_hands_the_pet_to_the_script(self) -> None:
        state = self.races.create("human", 9)
        state = self.races.set_mode(state["id"], "heuristic")
        self.assertEqual(state["mode"], "heuristic")
        state = self.races.step(state["id"], 1, state["generation"])
        self.assertIn(state["lastActionName"], ("coast", "jump", "interact"))


class TrainingTests(unittest.TestCase):
    def test_short_practice_writes_a_private_weight_file(self) -> None:
        real = Path("weights.npz").read_bytes()
        with tempfile.TemporaryDirectory() as folder:
            store = PolicyStore(Path(folder) / "weights.npz")
            jobs = JobManager(store)
            jobs.start_training(races=15, epochs=1, seed=2, eval_n=5, heldout_n=5)
            jobs.wait(60)
            status = jobs.status()
            self.assertFalse(status["running"])
            self.assertEqual(status["phase"], "done", status)
            self.assertEqual(len(status["history"]), 1)
            self.assertIn("accuracy", status["history"][0])
            self.assertIsNotNone(status["heuristic"])
            self.assertIsNotNone(status["heldout"])
            self.assertTrue((Path(folder) / "weights.npz").exists())
        self.assertEqual(Path("weights.npz").read_bytes(), real)


if __name__ == "__main__":
    unittest.main()
