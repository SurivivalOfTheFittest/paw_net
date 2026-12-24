import { ordinal, percent } from "../format";
import { PET_THEME, PetSprite } from "../game/pets";
import type { RaceState } from "../types";

const CONFETTI = ["#ff8fab", "#ffd56a", "#8ec8ff", "#9be7a4", "#c7b0ff", "#fff"];

export function ResultsModal({
  state,
  busy,
  onAgain,
  onReplay,
  onHide,
}: {
  state: RaceState;
  busy: boolean;
  onAgain: () => void;
  onReplay: () => void;
  onHide: () => void;
}) {
  const ordered = [...state.pets].sort((a, b) => a.place - b.place || (a.finishTick ?? 999) - (b.finishTick ?? 999));
  const podium = [ordered[1], ordered[0], ordered[2]];
  const heights = ["h-24", "h-36", "h-16"];
  const metals = ["#e7eef5", "#ffe08a", "#f3c7a8"];
  const notable = state.decisions.filter((row) => row.event || row.action !== 0);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#5c4636]/35 px-4 py-8 backdrop-blur-sm">
      <div className="relative mx-auto max-w-3xl">
        {CONFETTI.map((color, index) => (
          <span
            key={color + index}
            className="confetti"
            style={{
              left: `${8 + ((index * 17) % 84)}%`,
              background: color,
              animationDelay: `${index * 0.08}s`,
            }}
          />
        ))}
        <div className="panel relative p-6 sm:p-8">
          <p className="text-center text-sm font-extrabold uppercase tracking-[0.2em] text-[#d07a92]">
            {state.mode === "network" ? "Neural net" : state.mode === "heuristic" ? "Scripted racer" : "You"} · course{" "}
            {state.seed}
          </p>
          <h2 className="mt-1 text-center font-display text-4xl text-ink">
            {state.stats.place === 1 && !state.stats.soleWin ? "Tied for 1st" : `${ordinal(state.stats.place)} place`}
          </h2>
          <p className="text-center font-bold text-ink/70">
            {state.stats.coins > 0
              ? `${state.stats.coins} coins for a solo win.`
              : state.stats.place === 1
                ? "Tied for first, so the coin purse stays shut."
                : "A solo first place pays 300 coins."}
          </p>

          <div className="mt-6 flex items-end justify-center gap-3">
            {podium.map((pet, index) =>
              pet ? (
                <div key={pet.name} className="flex w-28 flex-col items-center">
                  <svg viewBox="0 0 80 78" className={`w-20 max-w-none ${index === 1 ? "run-bob" : ""}`}>
                    <g transform="translate(40 76)">
                      <PetSprite name={pet.name} pose="cheer" phase={0.6} />
                    </g>
                  </svg>
                  <div
                    className={`${heights[index]} flex w-full flex-col items-center justify-start rounded-t-3xl pt-3`}
                    style={{ background: metals[index] }}
                  >
                    <span className="font-display text-lg text-ink">{ordinal(pet.place)}</span>
                    <span className="text-sm font-extrabold" style={{ color: PET_THEME[pet.name].line }}>
                      {pet.name}
                    </span>
                  </div>
                </div>
              ) : null,
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Cookie label="Race ticks" value={String(state.tick)} />
            <Cookie label="Successful jumps" value={String(state.stats.successfulJumps)} />
            <Cookie label="Crashes" value={String(state.stats.crashes)} />
            <Cookie label="Coins" value={String(state.stats.coins)} />
          </div>

          <ol className="mt-5 space-y-2">
            {ordered.map((pet) => (
              <li key={pet.name} className="flex items-center justify-between rounded-2xl bg-white px-4 py-2 text-sm font-extrabold">
                <span style={{ color: PET_THEME[pet.name].line }}>
                  {ordinal(pet.place)} {pet.name}
                </span>
                <span className="text-ink/70">
                  {pet.finishTick === null ? `still at ${pet.x.toFixed(0)}` : `finished on tick ${pet.finishTick}`}
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-5">
            <h3 className="font-display text-lg text-ink">AI decisions</h3>
            <p className="text-xs font-bold text-ink/60">Pink coast, blue jump, gold grab. Every tick the network scored.</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {state.decisions.map((row) => (
                <span
                  key={row.tick}
                  title={`t${row.tick} played ${row.actionLabel}, model ${row.modelActionLabel} ${percent(row.confidence)}${row.eventLabel ? `, ${row.eventLabel}` : ""}`}
                  className="h-3 w-3 rounded-sm"
                  style={{
                    background: row.actionName === "jump" ? "#7eb6ff" : row.actionName === "interact" ? "#ffc14d" : "#f3c2cf",
                  }}
                />
              ))}
            </div>
            <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto pr-1 text-sm">
              {notable.map((row) => (
                <li key={`${row.tick}-${row.action}-${row.event}`} className="flex flex-wrap gap-x-2 rounded-xl bg-white/80 px-3 py-1">
                  <span className="font-extrabold text-[#d07a92]">t{row.tick}</span>
                  <span className="font-extrabold">{row.actionLabel}</span>
                  {row.eventLabel && <span>{row.eventLabel}</span>}
                  <span className="text-ink/50">model {row.modelActionLabel} {percent(row.confidence)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button className="candy candy-green px-6 py-3 text-lg" onClick={onAgain} disabled={busy}>
              {busy ? "Lining up…" : "Race again"}
            </button>
            <button className="candy candy-blue px-5 py-3" onClick={onReplay} disabled={busy}>
              Replay this course
            </button>
            <button className="candy candy-cream px-5 py-3" onClick={onHide}>
              Look at the track
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Cookie({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white px-3 py-3 text-center">
      <div className="font-display text-3xl text-ink">{value}</div>
      <div className="text-xs font-extrabold uppercase tracking-wide text-[#c4899a]">{label}</div>
    </div>
  );
}
