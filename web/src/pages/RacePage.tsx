import { useEffect, useState, type ReactNode } from "react";
import { Header } from "../components/Header";
import { BrainPanel } from "../components/BrainPanel";
import { ResultsModal } from "../components/ResultsModal";
import { Standings } from "../components/Standings";
import { hintLine, ordinal } from "../format";
import { TrackScene } from "../game/TrackScene";
import { unlockAudio } from "../game/sfx";
import { useRace } from "../game/useRace";
import type { Mode } from "../types";

const MODES: { id: Mode; label: string }[] = [
  { id: "human", label: "You drive" },
  { id: "network", label: "Neural net" },
  { id: "heuristic", label: "Scripted" },
];

const SPEEDS = [
  { label: "Chill", ms: 720 },
  { label: "Race", ms: 460 },
  { label: "Turbo", ms: 220 },
];

export function RacePage() {
  const race = useRace();
  const { state, status } = race;
  const [seedText, setSeedText] = useState("");
  const [hideResults, setHideResults] = useState(false);

  useEffect(() => {
    if (state) setSeedText(String(state.seed));
  }, [state?.id, state?.generation]);

  useEffect(() => {
    if (state?.done) setHideResults(false);
  }, [state?.generation, state?.done]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.code === "Space") {
        if (tag === "BUTTON") return;
        event.preventDefault();
        if (event.repeat || state?.done) return;
        if (status === "ready" || status === "paused") race.start();
        else race.press(1);
      } else if (event.code === "KeyF" || event.code === "KeyE") {
        if (event.repeat) return;
        event.preventDefault();
        race.press(2);
      } else if (event.code === "KeyP") {
        event.preventDefault();
        if (status === "running") race.pause();
        else if (status === "paused") race.start();
      } else if (event.code === "Enter" && state?.done) {
        event.preventDefault();
        void race.raceAgain();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const human = state?.mode === "human";
  const driving = human && status === "running";
  const cue = state ? hintLine(state.hints) : null;
  const jumpHot = Boolean(
    state && (state.hints.goNow || state.hints.waterExit || (state.hints.jumpWindow && !state.hints.waitInWater)),
  );
  const grabHot = Boolean(state && (state.hints.bananaInRange || (state.hints.padInRange && state.hints.padGreen)));

  function useSeed() {
    const parsed = Number(seedText);
    if (!Number.isInteger(parsed) || parsed < 0) return;
    void race.newCourse(parsed);
  }

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-[1280px] px-4 py-5">
        {!state && status === "error" && (
          <div className="panel mx-auto max-w-xl p-8 text-center">
            <h1 className="font-display text-3xl text-ink">The stadium lights are off</h1>
            <p className="mt-2 font-bold text-ink/70">{race.error}</p>
            <p className="mt-2 text-sm font-bold text-ink/60">Start the API with python -m server from the paw_net folder.</p>
            <button className="candy candy-pink mt-4 px-5 py-2" onClick={() => void race.retry()}>
              Try again
            </button>
          </div>
        )}

        {!state && status === "loading" && (
          <div className="stage flex h-[420px] items-center justify-center">
            <p className="font-display text-3xl text-white drop-shadow">Opening the gates…</p>
          </div>
        )}

        {state && (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section>
              <div className="stage">
                <TrackScene
                  state={state}
                  tickMs={race.tickMs}
                  running={status === "running"}
                  onJump={() => {
                    unlockAudio();
                    race.press(1);
                  }}
                />
                <div className="pointer-events-none absolute inset-0">
                  {status === "ready" && (
                    <div className="flex h-full items-start justify-center pt-4">
                      <button
                        className="candy candy-green pointer-events-auto px-8 py-3 text-2xl"
                        onClick={race.start}
                      >
                        Start race
                      </button>
                    </div>
                  )}
                  {status === "paused" && (
                    <div className="flex h-full items-center justify-center">
                      <button className="candy candy-blue pointer-events-auto px-8 py-4 text-2xl" onClick={race.start}>
                        Resume
                      </button>
                    </div>
                  )}
                  {status === "running" && state.hints.countdown !== null && (
                    <div className="pop-in absolute left-1/2 top-8 -translate-x-1/2 rounded-full bg-white/90 px-8 py-3 text-center shadow">
                      <div className="font-display text-6xl leading-none text-[#ff8fab]" data-testid="countdown">
                        {state.hints.countdown}
                      </div>
                      <div className="text-xs font-extrabold uppercase tracking-widest text-[#d07a92]">Get set</div>
                    </div>
                  )}
                  {status === "running" && state.hints.goNow && (
                    <div className="pop-in absolute left-1/2 top-8 -translate-x-1/2 rounded-full bg-[#d9f7c8] px-8 py-3 text-center shadow">
                      <div className="font-display text-6xl leading-none text-[#2f7a3a]" data-testid="countdown">
                        GO!
                      </div>
                    </div>
                  )}
                  {state.hints.falseStart && (
                    <div className="pop-in absolute left-1/2 top-8 -translate-x-1/2 rounded-full bg-[#ffe1ea] px-6 py-3 text-center">
                      <div className="font-display text-3xl text-[#e56b8a]">False start!</div>
                    </div>
                  )}
                </div>
              </div>

              {race.error && (
                <p className="mt-3 rounded-2xl bg-[#ffe1ea] px-4 py-2 text-sm font-extrabold text-[#a84868]">{race.error}</p>
              )}

              <div className="panel mt-4 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {MODES.map((mode) => (
                    <button
                      key={mode.id}
                      className={`candy px-4 py-2 text-sm ${state.mode === mode.id ? "candy-pink" : "candy-cream"}`}
                      aria-pressed={state.mode === mode.id}
                      onClick={() => void race.setMode(mode.id)}
                    >
                      {mode.label}
                    </button>
                  ))}
                  <span className="ml-auto text-sm font-extrabold text-ink/60" data-testid="tick">
                    Tick {state.tick}
                    {state.phase === "countdown" ? ` · GO on ${state.goTick}` : ""}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    className={`candy candy-pink px-8 py-3 text-xl ${jumpHot && driving ? "pulse-ring" : ""}`}
                    disabled={!driving}
                    onClick={() => {
                      unlockAudio();
                      race.press(1);
                    }}
                  >
                    Jump{race.queued === 1 ? " · set" : ""}
                  </button>
                  <button
                    className={`candy candy-amber px-8 py-3 text-xl ${grabHot && driving ? "pulse-ring" : ""}`}
                    disabled={!driving}
                    onClick={() => race.press(2)}
                  >
                    Grab{race.queued === 2 ? " · set" : ""}
                  </button>
                  {status === "running" ? (
                    <button className="candy candy-cream px-4 py-3" onClick={race.pause}>
                      Pause
                    </button>
                  ) : (
                    <button
                      className="candy candy-green px-4 py-3"
                      onClick={race.start}
                      disabled={status === "loading" || state.done}
                    >
                      {status === "paused" ? "Resume" : "Start"}
                    </button>
                  )}
                  <p className="min-h-6 text-sm font-extrabold text-[#c45b78]">{human ? cue : "The pet is driving itself."}</p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#c4899a]">Speed pads</p>
                    <div className="mt-1 flex gap-1" aria-label="Speed pad colour cycle">
                      {Array.from({ length: 8 }, (_, i) => (
                        <span
                          key={i}
                          className="h-3 w-3 rounded-full"
                          style={{
                            background: i >= 6 ? "#5ddea0" : "#ff8b8b",
                            outline: i === state.padPhase ? "2px solid #5c4636" : "none",
                            outlineOffset: 2,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Pill>{state.phase === "countdown" ? "At the gate" : `Place ${ordinal(state.stats.place)}`}</Pill>
                    <Pill>Jumps {state.stats.successfulJumps}</Pill>
                    <Pill>Crashes {state.stats.crashes}</Pill>
                    <Pill>Coins {state.stats.coins}</Pill>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {SPEEDS.map((speed) => (
                    <button
                      key={speed.label}
                      className={`candy px-3 py-1.5 text-sm ${race.tickMs === speed.ms ? "candy-blue" : "candy-cream"}`}
                      onClick={() => race.setTickMs(speed.ms)}
                    >
                      {speed.label}
                    </button>
                  ))}
                  <label className="ml-auto flex items-center gap-2 text-sm font-extrabold text-ink/70">
                    Seed
                    <input
                      className="w-24 rounded-full border-2 border-[#ffd0dc] bg-white px-3 py-1.5 text-ink"
                      value={seedText}
                      inputMode="numeric"
                      onChange={(event) => setSeedText(event.target.value)}
                    />
                  </label>
                  <button className="candy candy-cream px-3 py-1.5 text-sm" onClick={useSeed}>
                    Use seed
                  </button>
                  <button className="candy candy-grape px-3 py-1.5 text-sm" onClick={() => void race.newCourse(null)}>
                    Shuffle
                  </button>
                </div>

                <details className="mt-3 text-sm font-bold text-ink/70">
                  <summary className="cursor-pointer font-extrabold text-[#d07a92]">How to race</summary>
                  <p className="mt-2 leading-relaxed">
                    Space, or a click on the track, jumps. F or Grab picks up a banana and steps on a speed pad.
                    Jump on the GO flash for a boost. Jump only as you reach a hurdle — too late and you splash.
                    Grab a banana before you run over it. Pads turn green for two ticks out of every eight; grabbing a
                    red one makes you slip. Jumping before GO is a false start. P pauses.
                  </p>
                </details>
              </div>
            </section>

            <aside className="space-y-4">
              <Standings state={state} />
              <BrainPanel state={state} />
              {state.done && hideResults && (
                <button className="candy candy-amber w-full py-3" onClick={() => setHideResults(false)}>
                  Show podium
                </button>
              )}
            </aside>
          </div>
        )}
      </main>

      {state?.done && !hideResults && (
        <ResultsModal
          state={state}
          busy={status === "loading"}
          onAgain={() => void race.raceAgain()}
          onReplay={() => void race.replay()}
          onHide={() => setHideResults(true)}
        />
      )}
    </div>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-white px-3 py-1 text-sm font-extrabold text-ink">{children}</span>;
}
