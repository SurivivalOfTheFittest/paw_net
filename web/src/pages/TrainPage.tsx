import { useEffect, useState } from "react";
import { Header } from "../components/Header";
import { api } from "../api";
import { percent } from "../format";
import { PetSprite } from "../game/pets";
import type { EpochStat, ScoreReport, TrainStatus, WeightInfo } from "../types";

const EMPTY: TrainStatus = {
  running: false,
  job: null,
  phase: "idle",
  message: "Ready to practice.",
  progress: 0,
  epoch: 0,
  epochs: 0,
  demoIndex: 0,
  demoTotal: 0,
  history: [],
  heuristic: null,
  heldout: null,
  evaluation: null,
  error: null,
};

export function TrainPage() {
  const [status, setStatus] = useState<TrainStatus>(EMPTY);
  const [weights, setWeights] = useState<WeightInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [races, setRaces] = useState(300);
  const [epochs, setEpochs] = useState(6);
  const [seed, setSeed] = useState(0);
  const [warmStart, setWarmStart] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stop = false;
    const pull = async () => {
      try {
        const [nextStatus, nextWeights] = await Promise.all([api.trainStatus(), api.weights()]);
        if (stop) return;
        setStatus(nextStatus);
        setWeights(nextWeights);
        setError(null);
      } catch (err) {
        if (stop) return;
        setError(err instanceof Error ? err.message : "The practice room did not answer.");
      }
    };
    void pull();
    const timer = window.setInterval(() => void pull(), 700);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, []);

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  const comparison = status.heldout ?? status.evaluation;
  const latest = status.history[status.history.length - 1];

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <section className="panel p-6 sm:p-8">
          <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-[#d07a92]">Practice room</p>
          <h1 className="mt-1 font-display text-4xl text-ink">Copy the scripted racer</h1>
          <p className="mt-3 max-w-3xl font-bold leading-relaxed text-ink/75">
            This is supervised imitation learning. The network studies the choices the scripted racer would make —
            when to jump, when to grab a banana, when to step on a green pad — and practices copying them. It is not
            trained with reinforcement learning. The value head is still there, and the race page shows it, but these
            passes only fit the actor to the demonstrations.
          </p>
        </section>

        {error && <p className="mt-4 rounded-2xl bg-[#ffe1ea] px-4 py-3 font-extrabold text-[#a84868]">{error}</p>}

        <section className="panel mt-4 p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Demonstration races" value={races} min={10} max={2000} onChange={setRaces} />
            <Field label="Supervised passes" value={epochs} min={1} max={30} onChange={setEpochs} />
            <Field label="Seed" value={seed} min={0} max={1000000000} onChange={setSeed} />
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm font-extrabold text-ink">
            <input type="checkbox" checked={warmStart} onChange={(event) => setWarmStart(event.target.checked)} />
            Begin from the saved weights instead of a fresh network
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="candy candy-pink px-6 py-3 text-lg"
              disabled={status.running || busy}
              onClick={() => void run(() => api.startTrain({ races, epochs, seed, warmStart }))}
            >
              {status.running && status.job === "train" ? "Practicing…" : "Train model"}
            </button>
            <button
              className="candy candy-blue px-5 py-3"
              disabled={status.running || busy}
              onClick={() => void run(() => api.startEval(40))}
            >
              Check 40 races
            </button>
          </div>
          <p className="mt-3 text-sm font-bold text-ink/70">
            A full command-line run is still <code className="font-extrabold">python train.py</code> (800 races, 8
            passes). Training here replaces the network on the track. The previous file is copied to{" "}
            <code className="font-extrabold">weights.backup.npz</code> first.
          </p>

          <div className="relative mt-6">
            <div className="h-5 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#ffb3c7] to-[#ff8fab]"
                style={{ width: `${Math.round(status.progress * 100)}%` }}
              />
            </div>
            {status.running && (
              <div
                className="run-bob absolute -top-9"
                style={{ left: `clamp(0px, calc(${status.progress * 100}% - 18px), calc(100% - 36px))` }}
              >
                <svg viewBox="0 0 80 74" className="h-10 w-10 max-w-none">
                  <g transform="translate(40 72)">
                    <PetSprite name="You" pose="run" phase={2} />
                  </g>
                </svg>
              </div>
            )}
          </div>
          <p className="mt-3 font-extrabold text-ink">{status.message}</p>
          {status.phase === "demos" && (
            <p className="text-sm font-bold text-ink/60">
              Collected {status.demoIndex} / {status.demoTotal}
            </p>
          )}
          {status.phase === "epoch" && (
            <p className="text-sm font-bold text-ink/60">
              Pass {status.epoch} / {status.epochs}
            </p>
          )}
        </section>

        <section className="mt-4 grid gap-4 md:grid-cols-3">
          <ScoreCard title="Latest copy accuracy" value={latest ? percent(latest.accuracy) : "—"} detail="How often the actor matches the demonstration on the last batch." />
          <ScoreCard
            title="Latest win rate"
            value={latest ? percent(latest.winRate) : "—"}
            detail={latest ? `Mean place ${latest.meanPlace.toFixed(2)} over ${latest.races} races.` : "Filled in after the first pass."}
          />
          <ScoreCard
            title="Scripted racer"
            value={status.heuristic ? percent(status.heuristic.winRate) : "—"}
            detail={
              status.heuristic
                ? `Mean place ${status.heuristic.meanPlace.toFixed(2)} on the practice set.`
                : "Scored before training starts."
            }
          />
        </section>

        <section className="panel mt-4 p-6">
          <h2 className="font-display text-2xl text-ink">Training history</h2>
          <HistoryChart history={status.history} heuristic={status.heuristic} />
          {status.history.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm font-bold">
                <thead className="text-xs uppercase tracking-wide text-[#c4899a]">
                  <tr>
                    <th className="py-2">Pass</th>
                    <th>Accuracy</th>
                    <th>Win rate</th>
                    <th>Mean place</th>
                    <th>Coins / race</th>
                  </tr>
                </thead>
                <tbody>
                  {status.history.map((row) => (
                    <tr key={row.epoch} className="border-t border-[#ffe1ea]">
                      <td className="py-2">{row.epoch}</td>
                      <td>{percent(row.accuracy)}</td>
                      <td>{percent(row.winRate)}</td>
                      <td>{row.meanPlace.toFixed(2)}</td>
                      <td>{Math.round(row.coinsPerRace)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {comparison && (
          <section className="mt-4 grid gap-4 md:grid-cols-2">
            <CompareCard
              title="Your network"
              report={comparison.network}
              blurb={`Same ${comparison.races} courses, seed ${comparison.seed0}.`}
            />
            <CompareCard title="Scripted racer" report={comparison.heuristic} blurb="The teacher, on those exact courses." />
          </section>
        )}

        <section className="panel mt-4 p-6">
          <h2 className="font-display text-2xl text-ink">Saved weights</h2>
          <p className="mt-1 text-sm font-bold text-ink/70">
            {weights === null
              ? "Looking for weights.npz…"
              : weights.exists
                ? `${weights.path} · ${weights.hidden} hidden units · ${weights.obsDim} inputs · updated ${weights.modified ?? "just now"}`
                : "No weights.npz yet."}
            {weights?.loaded ? " The race page is using a loaded network." : weights ? " The race page is using an untrained network." : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="candy candy-green px-4 py-2 text-sm" disabled={status.running || busy} onClick={() => void run(() => api.saveWeights())}>
              Save
            </button>
            <button className="candy candy-blue px-4 py-2 text-sm" disabled={status.running || busy} onClick={() => void run(() => api.loadWeights())}>
              Load
            </button>
            <button
              className="candy candy-amber px-4 py-2 text-sm"
              disabled={status.running || busy || !weights?.backup}
              onClick={() => void run(() => api.restoreWeights())}
            >
              Restore backup
            </button>
            <a className="candy candy-cream inline-flex items-center px-4 py-2 text-sm" href="/api/weights/download">
              Download
            </a>
            <label className="candy candy-cream cursor-pointer px-4 py-2 text-sm">
              Upload
              <input
                className="hidden"
                type="file"
                accept=".npz"
                disabled={status.running || busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void run(() => api.uploadWeights(file));
                }}
              />
            </label>
          </div>
        </section>
      </main>
    </div>
  );
}

function Field({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-sm font-extrabold text-ink">
      {label}
      <input
        className="mt-1 w-full rounded-2xl border-2 border-[#ffd0dc] bg-white px-3 py-2"
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function ScoreCard({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <article className="panel p-4">
      <p className="text-xs font-extrabold uppercase tracking-wide text-[#c4899a]">{title}</p>
      <p className="font-display text-4xl text-ink">{value}</p>
      <p className="text-sm font-bold text-ink/65">{detail}</p>
    </article>
  );
}

function CompareCard({ title, report, blurb }: { title: string; report: ScoreReport; blurb: string }) {
  return (
    <article className="panel p-5">
      <h3 className="font-display text-2xl text-ink">{title}</h3>
      <p className="font-display text-4xl text-[#e56b8a]">{percent(report.winRate)} wins</p>
      <p className="font-bold text-ink/70">
        Mean place {report.meanPlace.toFixed(2)} · {Math.round(report.coinsPerRace)} coins / race
      </p>
      <p className="mt-1 text-sm font-bold text-ink/55">{blurb}</p>
    </article>
  );
}

function HistoryChart({ history, heuristic }: { history: EpochStat[]; heuristic: ScoreReport | null }) {
  const w = 680;
  const h = 240;
  const pad = { l: 42, r: 16, t: 18, b: 32 };
  if (history.length === 0) {
    return (
      <p className="mt-4 rounded-3xl bg-white px-4 py-8 text-center font-bold text-ink/60">
        The learning curve shows up here after the first supervised pass.
      </p>
    );
  }
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const x = (index: number) =>
    pad.l + (history.length === 1 ? innerW / 2 : (index / (history.length - 1)) * innerW);
  const y = (value: number) => pad.t + (1 - value) * innerH;
  const path = (key: "accuracy" | "winRate") =>
    history.map((row, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(row[key]).toFixed(1)}`).join(" ");

  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full">
        {[0, 0.5, 1].map((tick) => (
          <g key={tick}>
            <line x1={pad.l} x2={w - pad.r} y1={y(tick)} y2={y(tick)} stroke="#ffe1ea" />
            <text x={pad.l - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#c4899a" fontFamily="Nunito, sans-serif">
              {Math.round(tick * 100)}%
            </text>
          </g>
        ))}
        {heuristic && (
          <line
            x1={pad.l}
            x2={w - pad.r}
            y1={y(heuristic.winRate)}
            y2={y(heuristic.winRate)}
            stroke="#b7a08a"
            strokeDasharray="6 5"
          />
        )}
        <path d={path("accuracy")} fill="none" stroke="#ff8fab" strokeWidth="3" strokeLinejoin="round" />
        <path d={path("winRate")} fill="none" stroke="#69c97a" strokeWidth="3" strokeLinejoin="round" />
        {history.map((row, index) => (
          <g key={row.epoch}>
            <circle cx={x(index)} cy={y(row.accuracy)} r="4" fill="#ff8fab" />
            <circle cx={x(index)} cy={y(row.winRate)} r="4" fill="#69c97a" />
            <text x={x(index)} y={h - 10} textAnchor="middle" fontSize="11" fill="#a37b68" fontFamily="Nunito, sans-serif">
              {row.epoch}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-4 text-xs font-extrabold">
        <span className="text-[#e56b8a]">Accuracy</span>
        <span className="text-[#3eaa55]">Win rate</span>
        <span className="text-[#b7a08a]">Scripted win rate</span>
      </div>
    </div>
  );
}
