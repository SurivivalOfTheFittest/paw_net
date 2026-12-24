"""Turn a live Stadium into JSON the track can draw.

Feature indexes match `observe` in stadium.py. The jump window, pad colour,
and GO flash shown in the UI are the same signals the network receives.
"""

from __future__ import annotations

import numpy as np

from play import EVENT_LABELS
from stadium import (
    LENGTH,
    MAX_TICKS,
    PAD_RADIUS,
    Pet,
    Stadium,
    ahead,
    pad_is_green,
    place_of,
    step_distance,
)

# stadium.observe feature positions.
GO_FLASH = 2
PAD_READY = 12
JUMP_WINDOW = 13
WATER_EXIT = 14

BANANA_REACH = 5.5

ACTION_KEYS = ("coast", "jump", "interact")
ACTION_LABELS = ("Coast", "Jump", "Grab")


def softmax(logits: np.ndarray) -> np.ndarray:
    z = np.asarray(logits, dtype=np.float64).reshape(-1)
    z = z - np.max(z)
    exp = np.exp(z)
    return exp / np.sum(exp)


def _moving(pet: Pet) -> bool:
    return pet.racing and not pet.pinned and pet.lock == 0 and pet.finish_tick is None


def _speed(pet: Pet) -> float:
    if not _moving(pet):
        return 0.0
    return float(step_distance(pet))


def pet_payload(pet: Pet, field: list[Pet]) -> dict:
    place, sole = place_of(pet, field)
    return {
        "name": pet.name,
        "x": float(pet.x),
        "racing": bool(pet.racing),
        "lock": int(pet.lock),
        "air": int(pet.air),
        "water": int(pet.water),
        "slip": int(pet.slip),
        "boost": int(pet.boost),
        "pinned": bool(pet.pinned),
        "pace": float(pet.pace),
        "finishTick": None if pet.finish_tick is None else int(pet.finish_tick),
        "place": int(place),
        "sole": bool(sole),
        "speed": _speed(pet),
        "obstacles": [
            {"x": float(o.x), "kind": o.kind, "cleared": bool(o.cleared)} for o in pet.obstacles
        ],
    }


def brain_from(store, stadium: Stadium, obs: np.ndarray | None = None) -> dict:
    if obs is None:
        obs = stadium.observation()
    logits, value = store.infer(obs)
    probs = softmax(logits)
    action = int(np.argmax(probs))
    pet = stadium.player
    upcoming = ahead(pet)
    nxt = upcoming[0] if upcoming else None
    dist = None if nxt is None else float(nxt.x - pet.x)
    return {
        "action": action,
        "actionName": ACTION_KEYS[action],
        "actionLabel": ACTION_LABELS[action],
        "probs": [float(p) for p in probs],
        "confidence": float(np.max(probs)),
        "value": float(value),
        "jumpWindow": bool(float(obs[JUMP_WINDOW]) >= 0.5),
        "waterExit": bool(float(obs[WATER_EXIT]) >= 0.5),
        "distNext": dist,
        "nextKind": None if nxt is None else nxt.kind,
        "speed": _speed(pet),
        "nearPadGreen": bool(float(obs[PAD_READY]) >= 0.5),
        "goFlash": bool(float(obs[GO_FLASH]) >= 0.5),
    }


def focus_for(stadium: Stadium, obs: np.ndarray) -> dict | None:
    """Which obstacle the scripted racer would care about on this tick."""
    pet = stadium.player
    if float(obs[GO_FLASH]) >= 0.5:
        return {"kind": "start", "x": 0.0, "reason": "jump"}
    if float(obs[WATER_EXIT]) >= 0.5:
        return {"kind": "water", "x": float(pet.x), "reason": "jump"}
    if pet.water > 0:
        return {"kind": "water", "x": float(pet.x), "reason": "wait"}
    if float(obs[JUMP_WINDOW]) >= 0.5:
        for obstacle in ahead(pet):
            if obstacle.kind == "hurdle":
                return {"kind": "hurdle", "x": float(obstacle.x), "reason": "jump"}
    if float(obs[PAD_READY]) >= 0.5:
        pads = [o for o in pet.obstacles if o.kind == "pad" and abs(pet.x - o.x) <= PAD_RADIUS]
        if pads:
            nearest = min(pads, key=lambda o: abs(pet.x - o.x))
            return {"kind": "pad", "x": float(nearest.x), "reason": "grab"}
    for obstacle in pet.obstacles:
        if obstacle.kind != "banana" or obstacle.cleared:
            continue
        dist = obstacle.x - pet.x
        if 0 <= dist <= BANANA_REACH:
            return {"kind": "banana", "x": float(obstacle.x), "reason": "grab"}
    pads = [o for o in pet.obstacles if o.kind == "pad" and abs(pet.x - o.x) <= PAD_RADIUS]
    if pads:
        nearest = min(pads, key=lambda o: abs(pet.x - o.x))
        return {"kind": "pad", "x": float(nearest.x), "reason": "wait"}
    return None


def hints_for(stadium: Stadium, obs: np.ndarray) -> dict:
    pet = stadium.player
    tick = stadium.tick
    go_tick = stadium.go_tick
    banana = False
    pad = False
    for obstacle in pet.obstacles:
        if obstacle.kind == "banana" and not obstacle.cleared:
            dist = obstacle.x - pet.x
            if 0 <= dist <= BANANA_REACH:
                banana = True
        elif obstacle.kind == "pad" and abs(pet.x - obstacle.x) <= PAD_RADIUS:
            pad = True
    waiting = not pet.racing and pet.lock == 0 and tick < go_tick
    return {
        "bananaInRange": banana,
        "padInRange": pad,
        "padGreen": bool(pad_is_green(tick)),
        "jumpWindow": bool(float(obs[JUMP_WINDOW]) >= 0.5),
        "waterExit": bool(float(obs[WATER_EXIT]) >= 0.5),
        "goNow": bool(float(obs[GO_FLASH]) >= 0.5),
        "countdown": int(go_tick - tick) if waiting else None,
        "falseStart": bool(pet.lock > 0 and not pet.racing),
        "late": bool(tick > go_tick and not pet.racing and pet.lock == 0),
        "lock": int(pet.lock),
        "waitInWater": bool(pet.water > 0 and float(obs[WATER_EXIT]) < 0.5),
    }


def blank_stats() -> dict:
    return {
        "successfulJumps": 0,
        "crashes": 0,
        "bananas": 0,
        "slips": 0,
        "boosts": 0,
        "falseStarts": 0,
        "coins": 0,
        "place": None,
        "soleWin": False,
    }


def tally(stats: dict, event: str | None) -> None:
    if event == "clear":
        stats["successfulJumps"] += 1
    elif event == "crash":
        stats["crashes"] += 1
    elif event == "banana":
        stats["bananas"] += 1
    elif event in ("slip", "red_pad"):
        stats["slips"] += 1
    elif event == "green_pad":
        stats["boosts"] += 1
    elif event == "false_start":
        stats["falseStarts"] += 1


def decision_row(
    tick: int,
    action: int,
    model_action: int,
    event: str | None,
    probs: np.ndarray,
    value: float,
) -> dict:
    return {
        "tick": int(tick),
        "action": int(action),
        "actionName": ACTION_KEYS[action],
        "actionLabel": ACTION_LABELS[action],
        "modelAction": int(model_action),
        "modelActionName": ACTION_KEYS[model_action],
        "modelActionLabel": ACTION_LABELS[model_action],
        "event": event,
        "eventLabel": None if event is None else EVENT_LABELS.get(event, event),
        "probs": [float(p) for p in probs],
        "value": float(value),
        "confidence": float(np.max(probs)),
    }


def race_payload(session) -> dict:
    stadium: Stadium = session.stadium
    obs = stadium.observation()
    field = [stadium.player, *stadium.opponents]
    brain = brain_from(session.store, stadium, obs)
    stats = dict(session.stats)
    if session.done and session.final_info:
        stats["place"] = int(session.final_info["place"])
        stats["soleWin"] = bool(session.final_info["sole_win"])
        stats["coins"] = int(session.final_info["coins"])
    else:
        place, _ = place_of(stadium.player, field)
        stats["place"] = int(place)
        stats["soleWin"] = False
        stats["coins"] = 0

    if session.done:
        phase = "finished"
    elif stadium.tick < stadium.go_tick:
        phase = "countdown"
    else:
        phase = "racing"

    last_action = session.last_action
    last_event = session.last_event
    return {
        "id": session.id,
        "seed": int(session.seed),
        "mode": session.mode,
        "generation": int(session.generation),
        "tick": int(stadium.tick),
        "goTick": int(stadium.go_tick),
        "length": float(LENGTH),
        "maxTicks": int(MAX_TICKS),
        "done": bool(session.done),
        "phase": phase,
        "padGreen": bool(pad_is_green(stadium.tick)),
        "padPhase": int(stadium.tick % 8),
        "pets": [pet_payload(pet, field) for pet in field],
        "lastAction": None if last_action is None else int(last_action),
        "lastActionName": None if last_action is None else ACTION_KEYS[last_action],
        "lastActionLabel": None if last_action is None else ACTION_LABELS[last_action],
        "lastEvent": last_event,
        "lastEventLabel": None if last_event is None else EVENT_LABELS.get(last_event, last_event),
        "stats": stats,
        "brain": brain,
        "hints": hints_for(stadium, obs),
        "focus": focus_for(stadium, obs),
        "decisions": session.decisions,
    }
