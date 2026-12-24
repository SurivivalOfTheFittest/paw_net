"""HTTP API in front of the existing stadium, policy, and trainer."""

from __future__ import annotations

import sys
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server.sessions import MODES, RaceError, RaceManager  # noqa: E402
from server.store import PolicyStore  # noqa: E402
from server.trainer import JobManager  # noqa: E402

DIST = ROOT / "web" / "dist"

store = PolicyStore()
races = RaceManager(store)
jobs = JobManager(store)

app = FastAPI(title="Paw Society Stadium", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CreateBody(BaseModel):
    mode: str = "human"
    seed: int | None = Field(default=None, ge=0, le=1_000_000_000)


class StepBody(BaseModel):
    action: int | None = None
    generation: int | None = None


class ResetBody(BaseModel):
    mode: str | None = None
    seed: int | None = Field(default=None, ge=0, le=1_000_000_000)
    randomSeed: bool = False


class ModeBody(BaseModel):
    mode: str


class TrainBody(BaseModel):
    races: int = Field(default=400, ge=10, le=2000)
    epochs: int = Field(default=6, ge=1, le=30)
    seed: int = Field(default=0, ge=0, le=1_000_000_000)
    warmStart: bool = False
    evalRaces: int = Field(default=40, ge=5, le=200)
    heldoutRaces: int = Field(default=80, ge=5, le=400)


class EvalBody(BaseModel):
    n: int = Field(default=40, ge=5, le=400)
    seed0: int = Field(default=80_000, ge=0, le=1_000_000_000)


def _mode(value: str) -> str:
    if value not in MODES:
        raise HTTPException(400, "Pick human, heuristic, or network.")
    return value


def _call(fn):
    try:
        return fn()
    except RaceError as exc:
        raise HTTPException(exc.status, exc.detail) from exc
    except RuntimeError as exc:
        if str(exc) == "busy":
            raise HTTPException(409, "The pets are already busy. Wait for practice to finish.") from exc
        raise


@app.get("/api/health")
def health() -> dict:
    info = store.info()
    return {"ok": True, "weights": info["loaded"], "hidden": info["hidden"]}


@app.post("/api/races")
def create_race(body: CreateBody) -> dict:
    return _call(lambda: races.create(_mode(body.mode), body.seed))


@app.get("/api/races/{race_id}")
def get_race(race_id: str) -> dict:
    return _call(lambda: races.get(race_id))


@app.post("/api/races/{race_id}/step")
def step_race(race_id: str, body: StepBody) -> dict:
    return _call(lambda: races.step(race_id, body.action, body.generation))


@app.post("/api/races/{race_id}/reset")
def reset_race(race_id: str, body: ResetBody) -> dict:
    mode = None if body.mode is None else _mode(body.mode)
    return _call(lambda: races.reset(race_id, body.seed, mode, body.randomSeed))


@app.post("/api/races/{race_id}/mode")
def set_mode(race_id: str, body: ModeBody) -> dict:
    return _call(lambda: races.set_mode(race_id, _mode(body.mode)))


@app.get("/api/races/{race_id}/brain")
def race_brain(race_id: str) -> dict:
    payload = _call(lambda: races.get(race_id))
    return payload["brain"]


@app.post("/api/train")
def start_train(body: TrainBody) -> dict:
    return _call(
        lambda: jobs.start_training(
            races=body.races,
            epochs=body.epochs,
            seed=body.seed,
            warm_start=body.warmStart,
            eval_n=body.evalRaces,
            heldout_n=body.heldoutRaces,
        )
    )


@app.get("/api/train")
def train_status() -> dict:
    return jobs.status()


@app.post("/api/evaluate")
def start_eval(body: EvalBody) -> dict:
    return _call(lambda: jobs.start_evaluation(n=body.n, seed0=body.seed0))


@app.get("/api/weights")
def weights_info() -> dict:
    return store.info()


@app.post("/api/weights/save")
def weights_save() -> dict:
    def run():
        if jobs.status()["running"]:
            raise RuntimeError("busy")
        store.save()
        return store.info()

    return _call(run)


@app.post("/api/weights/load")
def weights_load() -> dict:
    def run():
        if jobs.status()["running"]:
            raise RuntimeError("busy")
        if not store.path.exists():
            raise RaceError(404, "There is no weights.npz to load yet.")
        store.load()
        return store.info()

    return _call(run)


@app.post("/api/weights/restore")
def weights_restore() -> dict:
    def run():
        if jobs.status()["running"]:
            raise RuntimeError("busy")
        if not store.backup_path.exists():
            raise RaceError(404, "No backup yet. Start a practice run to create one.")
        store.load(store.backup_path)
        store.save(store.path)
        return store.info()

    return _call(run)


@app.get("/api/weights/download")
def weights_download() -> Response:
    if not store.path.exists():
        raise HTTPException(404, "There is no weights.npz to download yet.")
    return FileResponse(store.path, filename="weights.npz", media_type="application/octet-stream")


@app.post("/api/weights/upload")
async def weights_upload(file: UploadFile = File(...)) -> dict:
    if jobs.status()["running"]:
        raise HTTPException(409, "The pets are already busy. Wait for practice to finish.")
    raw = await file.read()
    if not raw:
        raise HTTPException(400, "That file was empty.")
    tmp = store.path.with_name("weights.upload.npz")
    tmp.write_bytes(raw)
    try:
        store.load(tmp)
        store.save(store.path)
    except Exception as exc:  # noqa: BLE001
        tmp.unlink(missing_ok=True)
        raise HTTPException(400, "That file is not a Paw Society network.") from exc
    tmp.unlink(missing_ok=True)
    return store.info()


@app.get("/")
def root():
    page = DIST / "index.html"
    if page.exists():
        return FileResponse(page)
    return {
        "ok": True,
        "service": "Paw Society",
        "message": "API is up. Start the web app from paw_net/web with npm run dev.",
    }


def _mount_spa() -> None:
    index = DIST / "index.html"
    if not index.exists():
        return

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        if full_path.startswith("api") or full_path in {"docs", "redoc", "openapi.json"}:
            raise HTTPException(404)
        target = (DIST / full_path).resolve()
        if not str(target).startswith(str(DIST.resolve())):
            raise HTTPException(404)
        if target.is_file():
            return FileResponse(target)
        return FileResponse(index)


_mount_spa()
