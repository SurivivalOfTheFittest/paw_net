"""Rules of the local stadium, plus a check that a careful racer beats the field."""

from __future__ import annotations

import unittest

from stadium import (
    AIR_TICKS,
    COAST,
    INTERACT,
    JUMP,
    LENGTH,
    OBS_DIM,
    Obstacle,
    Pet,
    Stadium,
    advance,
    heuristic_action,
    observe,
)
from train import evaluate


class RuleTests(unittest.TestCase):
    def test_observation_width(self) -> None:
        stadium = Stadium()
        obs = stadium.reset(seed=1)
        self.assertEqual(obs.shape, (OBS_DIM,))

    def test_false_start_holds_the_pet(self) -> None:
        pet = Pet("You", obstacles=[Obstacle(20.0, "hurdle")])
        reward, event = advance(pet, JUMP, tick=0, go_tick=5)
        self.assertEqual(event, "false_start")
        self.assertLess(reward, 0)
        self.assertEqual(pet.x, 0)
        self.assertGreater(pet.lock, 0)

    def test_go_jump_clears_a_close_hurdle(self) -> None:
        pet = Pet("You", racing=True, x=10.0, obstacles=[Obstacle(11.4, "hurdle")])
        _, event = advance(pet, JUMP, tick=3, go_tick=1)
        self.assertEqual(event, "clear")
        self.assertGreater(pet.x, 11.4)
        self.assertEqual(pet.water, 0)

    def test_missing_the_hurdle_drops_you_in_water(self) -> None:
        pet = Pet("You", racing=True, x=10.0, obstacles=[Obstacle(11.4, "hurdle")])
        _, event = advance(pet, COAST, tick=3, go_tick=1)
        self.assertEqual(event, "crash")
        self.assertLess(pet.x, 12.0)
        self.assertGreater(pet.water, 0)

    def test_banana_click_avoids_the_slip(self) -> None:
        banana = Obstacle(12.0, "banana")
        pet = Pet("You", racing=True, x=10.5, obstacles=[banana])
        _, event = advance(pet, INTERACT, tick=3, go_tick=1)
        self.assertEqual(event, "banana")
        self.assertTrue(banana.cleared)
        self.assertEqual(pet.slip, 0)
        self.assertGreater(pet.x, 12.0)

    def test_green_pad_boosts(self) -> None:
        pet = Pet("You", racing=True, x=10.0, obstacles=[Obstacle(10.0, "pad")])
        # tick % 8 >= 6 is green
        _, event = advance(pet, INTERACT, tick=6, go_tick=1)
        self.assertEqual(event, "green_pad")
        self.assertGreater(pet.boost, 0)

    def test_water_jump_waits_when_the_hurdle_is_close(self) -> None:
        pet = Pet(
            "You",
            racing=True,
            x=10.0,
            water=4,
            obstacles=[Obstacle(20.0, "hurdle")],
        )
        _, event = advance(pet, JUMP, tick=4, go_tick=1)
        self.assertEqual(event, "stuck_water")
        self.assertGreater(pet.water, 0)

    def test_scripted_racer_wins_the_field(self) -> None:
        report = evaluate(None, n=40, seed0=100, heuristic=True)
        self.assertGreater(report["win_rate"], 0.8)
        self.assertLess(report["mean_place"], 1.25)

    def test_heuristic_jumps_only_inside_the_window(self) -> None:
        pet = Pet("You", racing=True, x=0.0, obstacles=[Obstacle(30.0, "hurdle")])
        self.assertEqual(heuristic_action(pet, tick=10, go_tick=4), COAST)
        pet.x = 30.0 - 1.0
        self.assertEqual(heuristic_action(pet, tick=10, go_tick=4), JUMP)

    def test_airtime_is_long_enough_to_cross(self) -> None:
        self.assertGreaterEqual(AIR_TICKS, 1)
        pet = Pet("You", racing=True, x=LENGTH - 1.0, obstacles=[])
        _, event = advance(pet, COAST, tick=9, go_tick=1)
        self.assertEqual(event, "finish")
        self.assertEqual(pet.finish_tick, 9)

    def test_observe_marks_the_go_flash(self) -> None:
        pet = Pet("You", obstacles=[])
        obs = observe(pet, tick=5, go_tick=5, opponents=[])
        self.assertEqual(obs[2], 1.0)
        pet.racing = True
        obs = observe(pet, tick=5, go_tick=5, opponents=[])
        self.assertEqual(obs[2], 0.0)


if __name__ == "__main__":
    unittest.main()
