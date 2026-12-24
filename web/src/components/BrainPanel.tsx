import { useState } from "react";
import { percent } from "../format";
import type { Brain, RaceState } from "../types";

const BARS: { key: Brain["actionName"]; label: string; color: string }[] = [
  { key: "coast", label: "Coast", color: "#f0b7c6" },
  { key: "jump", label: "Jump", color: "#7eb6ff" },
  { key: "interact", label: "Grab", color: "#ffc14d" },
];

export function BrainPanel({ state }: { state: RaceState }) {
  const [open, setOpen] = useState(true);
  const brain = state.brain;
  const jumping = brain.actionName === "jump";

  return (
    <section className="panel overflow-hidden">
      <button
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span>
          <span className="block font-display text-xl text-ink">AI Brain</span>
          <span className="text-xs font-extrabold uppercase tracking-wide text-[#d07a92]">
            {open ? "Hide" : "Show"} the network
          </span>
        </span>
        <span className={`rounded-full px-3 py-2 text-sm font-extrabold ${jumping ? "lamp-on" : "bg-white"}`}>
          {jumping ? "Jump!" : brain.actionLabel} {percent(brain.confidence)}
        </span>
      </button>
      {open && (
        <div className="space-y-4 px-4 pb-4">
          <div className={`rounded-3xl px-4 py-3 ${jumping ? "lamp-on" : "bg-white"}`}>
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#a37b68]">Next move</p>
            <p className="font-display text-3xl text-ink">{brain.actionLabel}</p>
            <p className="text-sm font-bold text-ink/70">
              Confidence {percent(brain.confidence)}
              {state.lastActionLabel ? ` · just played ${state.lastActionLabel}` : ""}
            </p>
          </div>

          <div className="space-y-2">
            {BARS.map((bar, index) => (
              <div key={bar.key}>
                <div className="mb-1 flex justify-between text-xs font-extrabold text-ink/80">
                  <span>{bar.label}</span>
                  <span>{percent(brain.probs[index] ?? 0)}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-[#fff1f4]">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{ width: `${(brain.probs[index] ?? 0) * 100}%`, background: bar.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <dl className="grid grid-cols-2 gap-2 text-sm">
            <Stat label="Next obstacle" value={brain.distNext === null ? "Clear" : brain.distNext.toFixed(1)} />
            <Stat label="Kind" value={brain.nextKind ?? "—"} />
            <Stat label="Speed" value={brain.speed.toFixed(2)} />
            <Stat label="Predicted value" value={brain.value.toFixed(2)} />
          </dl>

          <p
            className={`rounded-full px-3 py-2 text-center text-sm font-extrabold ${
              brain.jumpWindow ? "bg-[#d9f7c8] text-[#2f7a3a]" : "bg-white text-ink/60"
            }`}
          >
            {brain.jumpWindow
              ? state.hints.waitInWater
                ? "Hurdle window is open, and the water is holding you"
                : "Model sees the jump window"
              : "No jump window right now"}
          </p>
          <p className="text-xs font-bold leading-relaxed text-ink/60">
            These are the actor probabilities and the critic’s predicted value. Practice on the Training page is
            supervised imitation, not reinforcement learning.
          </p>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white px-3 py-2">
      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[#c4899a]">{label}</dt>
      <dd className="font-display text-lg capitalize text-ink">{value}</dd>
    </div>
  );
}
