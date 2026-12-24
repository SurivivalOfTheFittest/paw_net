import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Mode, RaceState } from "../types";
import { playEvent, unlockAudio } from "./sfx";

export type RaceStatus = "loading" | "ready" | "running" | "paused" | "finished" | "error";

export function useRace() {
  const [state, setState] = useState<RaceState | null>(null);
  const [status, setStatus] = useState<RaceStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [tickMs, setTickMs] = useState(460);
  const [queued, setQueued] = useState<0 | 1 | 2>(0);

  const stateRef = useRef<RaceState | null>(null);
  const statusRef = useRef<RaceStatus>("loading");
  const tickMsRef = useRef(tickMs);
  const actionRef = useRef<0 | 1 | 2>(0);
  const epochRef = useRef(0);
  const doStepRef = useRef<() => Promise<void>>(async () => {});

  tickMsRef.current = tickMs;

  function setRunStatus(next: RaceStatus) {
    statusRef.current = next;
    setStatus(next);
  }

  function adopt(next: RaceState) {
    stateRef.current = next;
    setState(next);
  }

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const race = await api.createRace({ mode: "human" });
        if (cancel) return;
        adopt(race);
        setRunStatus("ready");
      } catch (err) {
        if (cancel) return;
        setError(err instanceof Error ? err.message : "The stadium did not answer.");
        setRunStatus("error");
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  doStepRef.current = async () => {
    const current = stateRef.current;
    if (!current || current.done || statusRef.current !== "running") return;
    const my = epochRef.current;
    const action = actionRef.current;
    actionRef.current = 0;
    setQueued(0);
    try {
      const next = await api.step(current.id, action, current.generation);
      if (my !== epochRef.current) return;
      playEvent(current, next);
      adopt(next);
      if (next.done) setRunStatus("finished");
    } catch (err) {
      if (my !== epochRef.current) return;
      setError(err instanceof Error ? err.message : "Lost the race for a moment.");
      setRunStatus("paused");
    }
  };

  useEffect(() => {
    if (status !== "running") return;
    let cancelled = false;
    let timer = 0;
    const run = async () => {
      if (cancelled) return;
      const started = performance.now();
      await doStepRef.current();
      if (cancelled || statusRef.current !== "running") return;
      const wait = Math.max(40, tickMsRef.current - (performance.now() - started));
      timer = window.setTimeout(run, wait);
    };
    timer = window.setTimeout(run, tickMsRef.current);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [status, tickMs, state?.id]);

  function press(action: 1 | 2) {
    if (statusRef.current !== "running") return;
    if (stateRef.current?.mode !== "human") return;
    actionRef.current = action;
    setQueued(action);
  }

  function start() {
    unlockAudio();
    if (statusRef.current === "ready" || statusRef.current === "paused") {
      setError(null);
      (document.activeElement as HTMLElement | null)?.blur?.();
      setRunStatus("running");
    }
  }

  function pause() {
    if (statusRef.current !== "running") return;
    actionRef.current = 0;
    setQueued(0);
    setRunStatus("paused");
  }

  async function setMode(mode: Mode) {
    const current = stateRef.current;
    if (!current) return;
    try {
      adopt(await api.setMode(current.id, mode));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch drivers.");
    }
  }

  async function reset(options: { seed: number | null; randomSeed: boolean; autostart: boolean }) {
    const current = stateRef.current;
    if (!current) return;
    epochRef.current += 1;
    const my = epochRef.current;
    actionRef.current = 0;
    setQueued(0);
    setRunStatus("loading");
    try {
      const next = await api.reset(current.id, {
        mode: current.mode,
        seed: options.seed ?? undefined,
        randomSeed: options.randomSeed,
      });
      if (my !== epochRef.current) return;
      adopt(next);
      setError(null);
      setRunStatus(options.autostart ? "running" : "ready");
    } catch (err) {
      if (my !== epochRef.current) return;
      setError(err instanceof Error ? err.message : "Could not line up a new race.");
      setRunStatus("error");
    }
  }

  async function retry() {
    setError(null);
    setRunStatus("loading");
    try {
      const race = await api.createRace({ mode: "human" });
      adopt(race);
      setRunStatus("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The stadium did not answer.");
      setRunStatus("error");
    }
  }

  return {
    state,
    status,
    error,
    tickMs,
    setTickMs,
    queued,
    press,
    start,
    pause,
    setMode,
    retry,
    raceAgain: () => reset({ seed: null, randomSeed: true, autostart: true }),
    replay: () => reset({ seed: stateRef.current?.seed ?? null, randomSeed: false, autostart: true }),
    newCourse: (seed: number | null) =>
      reset({
        seed,
        randomSeed: seed === null,
        autostart: statusRef.current === "running" || statusRef.current === "finished",
      }),
  };
}
