"""Local Paw Society stadium.

The pet runs on its own. A policy only has to time the start and the clicks:
jump the hurdle window, pick up bananas, step on a speed pad while it is green,
and jump out of the water when the next hurdle is not sitting on top of you.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

LENGTH = 80.0
BASE_SPEED = 2.4
AIR_TICKS = 3
AIR_SLOW = 0.75
PAD_RADIUS = 8.0
MAX_TICKS = 100
N_ACTIONS = 3

COAST = 0
JUMP = 1
INTERACT = 2

PLACE_REWARD = {1: 1.0, 2: 0.1, 3: -0.2, 4: -0.45}
OPPONENT_NOISE = (0.50, 0.25, 0.10)
OPPONENT_PACE = (0.86, 0.92, 0.96)
OPPONENT_NAMES = ("Mochi", "Pixel", "Bruno")


@dataclass
class Obstacle:
    x: float
    kind: str
    cleared: bool = False


@dataclass
class Pet:
    name: str
    x: float = 0.0
    racing: bool = False
    lock: int = 0
    air: int = 0
    water: int = 0
    slip: int = 0
    boost: int = 0
    pinned: bool = False
    pace: float = 1.0
    finish_tick: int | None = None
    obstacles: list[Obstacle] = field(default_factory=list)


def _copy_course(course: list[Obstacle]) -> list[Obstacle]:
    return [Obstacle(o.x, o.kind) for o in course]


def make_course(rng: np.random.Generator) -> list[Obstacle]:
    kinds = ["hurdle", "hurdle", "hurdle", "hurdle", "banana", "banana", "pad", "pad"]
    rng.shuffle(kinds)
    obstacles: list[Obstacle] = []
    x = 14.0
    for kind in kinds:
        obstacles.append(Obstacle(float(x), kind))
        x += float(rng.uniform(8.0, 10.5))
        if x > LENGTH - 6:
            break
    return obstacles


def speed_multiplier(pet: Pet, include_air: bool = True) -> float:
    mult = 1.0
    if pet.water > 0:
        mult *= 0.45
    if pet.slip > 0:
        mult *= 0.65
    if pet.boost > 0:
        mult *= 1.55
    if include_air and pet.air > 0:
        mult *= AIR_SLOW
    return mult


def step_distance(pet: Pet, include_air: bool = True) -> float:
    return BASE_SPEED * pet.pace * speed_multiplier(pet, include_air=include_air)


def hurdle_distances(pet: Pet) -> list[float]:
    return [o.x - pet.x for o in ahead(pet) if o.kind == "hurdle"]


def water_jump_ok(pet: Pet) -> bool:
    """Jumping leaves the water. Skip it when a later hurdle is too close."""
    dists = hurdle_distances(pet)
    if pet.pinned:
        nxt = None if len(dists) < 2 else dists[1]
    else:
        nxt = None if not dists else dists[0]
    return nxt is None or nxt > 12


def ahead(pet: Pet) -> list[Obstacle]:
    upcoming = [
        o
        for o in pet.obstacles
        if o.x >= pet.x - 0.2 and not (o.kind == "banana" and o.cleared)
    ]
    upcoming.sort(key=lambda o: o.x)
    return upcoming


def pad_is_green(tick: int) -> bool:
    return (tick % 8) >= 6


def _decay(pet: Pet) -> None:
    if pet.air > 0:
        pet.air -= 1
    if pet.water > 0:
        pet.water -= 1
    if pet.slip > 0:
        pet.slip -= 1
    if pet.boost > 0:
        pet.boost -= 1


def heuristic_action(pet: Pet, tick: int, go_tick: int) -> int:
    """Scripted racer used as the rest of the field."""
    if pet.finish_tick is not None or pet.lock > 0:
        return COAST
    if not pet.racing:
        return JUMP if tick >= go_tick else COAST
    if pet.water > 0:
        return JUMP if water_jump_ok(pet) else COAST

    upcoming = ahead(pet)
    if not upcoming:
        return COAST
    nxt = upcoming[0]
    dist = nxt.x - pet.x
    # Jump on the tick that would otherwise run into the hurdle.
    if nxt.kind == "hurdle" and 0 < dist <= step_distance(pet, include_air=False) + 0.2:
        return JUMP
    if pad_is_green(tick) and any(
        o.kind == "pad" and abs(pet.x - o.x) <= PAD_RADIUS for o in pet.obstacles
    ):
        return INTERACT
    if nxt.kind == "banana" and 0 <= dist <= 5.5:
        return INTERACT
    return COAST


def _interact(pet: Pet, tick: int) -> tuple[float, str | None]:
    for obstacle in pet.obstacles:
        if obstacle.kind != "banana" or obstacle.cleared:
            continue
        dist = obstacle.x - pet.x
        if 0 <= dist <= 5.5:
            obstacle.cleared = True
            return 0.12, "banana"
    for obstacle in pet.obstacles:
        if obstacle.kind == "pad" and abs(pet.x - obstacle.x) <= PAD_RADIUS:
            if pad_is_green(tick):
                pet.boost = max(pet.boost, 8)
                return 0.1, "green_pad"
            pet.slip = max(pet.slip, 2)
            return -0.05, "red_pad"
    return 0.0, None


def advance(pet: Pet, action: int, tick: int, go_tick: int) -> tuple[float, str | None]:
    """Move one pet for this tick. Returns a shaping reward and an event name."""
    if pet.finish_tick is not None:
        return 0.0, None

    if pet.lock > 0:
        pet.lock -= 1
        if pet.lock == 0 and tick > go_tick and not pet.racing:
            pet.racing = True
        _decay(pet)
        return 0.0, None

    reward = 0.0
    event: str | None = None
    if not pet.racing:
        if action == JUMP and tick < go_tick:
            pet.lock = 4
            return -0.2, "false_start"
        if tick < go_tick:
            return 0.0, None
        pet.racing = True
        if action == JUMP and tick == go_tick:
            pet.boost = max(pet.boost, 6)
            reward += 0.35
            event = "start"
        else:
            reward -= 0.25
            event = "late_start"

    if action == JUMP:
        if pet.water > 0:
            if water_jump_ok(pet):
                pet.water = 0
                pet.pinned = False
                if pet.air == 0:
                    pet.air = AIR_TICKS
                reward += 0.05
                event = "exit_water"
            else:
                event = event or "stuck_water"
        elif pet.air == 0:
            pet.air = AIR_TICKS
            event = event or "jump"
    elif action == INTERACT:
        bonus, interact_event = _interact(pet, tick)
        reward += bonus
        if interact_event is not None:
            event = interact_event

    # A crash leaves the pet in the water against the hurdle. It stays there
    # until it jumps the hurdle or the water timer runs out.
    if pet.pinned and event != "exit_water":
        _decay(pet)
        if pet.water == 0:
            pet.pinned = False
        return reward - 0.002, event

    dx = step_distance(pet)
    new_x = pet.x + dx
    crossed = [
        o
        for o in pet.obstacles
        if pet.x < o.x <= new_x and not (o.kind == "banana" and o.cleared)
    ]
    crossed.sort(key=lambda o: o.x)
    for obstacle in crossed:
        if obstacle.kind == "hurdle":
            if pet.air > 0:
                reward += 0.1
                event = "clear"
            else:
                pet.x = obstacle.x - 0.05
                pet.water = 7
                pet.air = 0
                pet.pinned = True
                _decay(pet)
                return reward - 0.15, "crash"
        elif obstacle.kind == "banana":
            if pet.air <= 0:
                pet.slip = 5
                reward -= 0.08
                event = "slip"

    pet.x = new_x
    if pet.x >= LENGTH:
        pet.x = LENGTH
        pet.finish_tick = tick
        event = "finish"
    _decay(pet)
    return reward - 0.002, event


def _one_hot_kind(kind: str | None) -> tuple[float, float, float]:
    return (
        1.0 if kind == "hurdle" else 0.0,
        1.0 if kind == "banana" else 0.0,
        1.0 if kind == "pad" else 0.0,
    )


def observe(pet: Pet, tick: int, go_tick: int, opponents: list[Pet]) -> np.ndarray:
    upcoming = ahead(pet)
    nxt = upcoming[0] if upcoming else None
    second = upcoming[1] if len(upcoming) > 1 else None
    step = step_distance(pet, include_air=False)
    raw_dist = None if nxt is None else nxt.x - pet.x
    jump_window = 0.0
    if nxt is not None and nxt.kind == "hurdle" and raw_dist is not None:
        if 0 < raw_dist <= step + 0.2:
            jump_window = 1.0
    water_exit = 1.0 if pet.water > 0 and water_jump_ok(pet) else 0.0
    near_pad = any(
        o.kind == "pad" and abs(pet.x - o.x) <= PAD_RADIUS for o in pet.obstacles
    )
    green = pad_is_green(tick)
    nxt_kind = _one_hot_kind(None if nxt is None else nxt.kind)
    second_kind = _one_hot_kind(None if second is None else second.kind)
    opp_x = max((o.x for o in opponents), default=0.0)
    n_ahead = sum(1 for o in opponents if o.x > pet.x + 1e-6)
    features = [
        pet.x / LENGTH,
        1.0 if pet.racing else 0.0,
        1.0 if (tick == go_tick and not pet.racing and pet.lock == 0) else 0.0,
        (max(go_tick - tick, 0) / 8.0) if not pet.racing else 0.0,
        pet.water / 7.0,
        pet.slip / 5.0,
        pet.boost / 8.0,
        pet.air / AIR_TICKS,
        0.0 if raw_dist is None else float(np.clip(raw_dist / 15.0, 0.0, 2.0)),
        *nxt_kind,
        1.0 if near_pad and green else 0.0,
        jump_window,
        water_exit,
        0.0 if second is None else float(np.clip((second.x - pet.x) / 20.0, 0.0, 2.0)),
        *second_kind,
        opp_x / LENGTH,
        n_ahead / 3.0,
        (tick % 8) / 8.0,
    ]
    return np.asarray(features, dtype=np.float32)


OBS_DIM = 22


def _better(a: Pet, b: Pet) -> bool:
    """True when a is strictly ahead of b in the standings."""
    if a.finish_tick is not None and b.finish_tick is None:
        return True
    if a.finish_tick is None and b.finish_tick is not None:
        return False
    if a.finish_tick is not None and b.finish_tick is not None:
        return a.finish_tick < b.finish_tick
    return a.x > b.x


def place_of(pet: Pet, field: list[Pet]) -> tuple[int, bool]:
    others = [racer for racer in field if racer is not pet]
    place = 1 + sum(1 for other in others if _better(other, pet))
    tied = any(
        other.finish_tick is not None
        and pet.finish_tick is not None
        and other.finish_tick == pet.finish_tick
        for other in others
    )
    return place, not tied


class Stadium:
    """One race. The learning pet is `player`; three scripted pets share the course."""

    def __init__(self) -> None:
        self.player = Pet("You")
        self.opponents = [Pet(name) for name in OPPONENT_NAMES]
        self.tick = 0
        self.go_tick = 5
        self.rng = np.random.default_rng()
        self.log: list[tuple[int, str]] = []
        self._noises = OPPONENT_NOISE

    def reset(self, seed: int | None = None) -> np.ndarray:
        self.rng = np.random.default_rng(seed)
        course = make_course(self.rng)
        self.go_tick = int(self.rng.integers(4, 8))
        self.tick = 0
        self.log = []
        self.player = Pet("You", obstacles=_copy_course(course))
        self.opponents = [
            Pet(name, obstacles=_copy_course(course), pace=pace)
            for name, pace in zip(OPPONENT_NAMES, OPPONENT_PACE)
        ]
        return self.observation()

    def observation(self) -> np.ndarray:
        return observe(self.player, self.tick, self.go_tick, self.opponents)

    def step(self, action: int) -> tuple[np.ndarray, float, bool, dict]:
        action = int(action)
        reward, event = advance(self.player, action, self.tick, self.go_tick)
        if event is not None:
            self.log.append((self.tick, event))

        for opponent, noise in zip(self.opponents, self._noises):
            if self.rng.random() < noise:
                opp_action = int(self.rng.integers(0, N_ACTIONS))
            else:
                opp_action = heuristic_action(opponent, self.tick, self.go_tick)
            advance(opponent, opp_action, self.tick, self.go_tick)

        self.tick += 1
        field = [self.player, *self.opponents]
        done = all(pet.finish_tick is not None for pet in field) or self.tick >= MAX_TICKS
        info: dict = {"event": event, "x": self.player.x}
        if done:
            place, sole = place_of(self.player, [self.player, *self.opponents])
            reward += PLACE_REWARD[place]
            if place == 1 and sole:
                reward += 0.2
            info.update(
                {
                    "place": place,
                    "sole_win": place == 1 and sole,
                    "finish_tick": self.player.finish_tick,
                    "coins": 300 if place == 1 and sole else 0,
                    "field": self.field_result(),
                }
            )
        return self.observation(), float(reward), done, info

    def field_result(self) -> list[tuple[str, int | None, float]]:
        racers = [self.player, *self.opponents]
        racers.sort(key=lambda pet: (pet.finish_tick is None, pet.finish_tick or 0, -pet.x))
        return [(pet.name, pet.finish_tick, pet.x) for pet in racers]

    @property
    def course_kinds(self) -> list[str]:
        return [o.kind for o in self.player.obstacles]
