import { ordinal } from "../format";
import { PET_THEME } from "../game/pets";
import type { RaceState } from "../types";

export function Standings({ state }: { state: RaceState }) {
  const ordered = [...state.pets].sort((a, b) => a.place - b.place || b.x - a.x);
  return (
    <section className="panel p-4">
      <h2 className="font-display text-xl text-ink">Live places</h2>
      <ol className="mt-3 space-y-3">
        {ordered.map((pet) => {
          const theme = PET_THEME[pet.name];
          return (
            <li key={pet.name} data-testid={`place-${pet.name}`}>
              <div className="flex items-center justify-between text-sm font-extrabold">
                <span style={{ color: theme.line }}>
                  {state.phase === "countdown" ? pet.name : `${ordinal(pet.place)} ${pet.name}`}
                </span>
                <span className="text-ink/70">
                  {pet.finishTick === null ? `${pet.x.toFixed(0)} / ${state.length}` : `tick ${pet.finishTick}`}
                </span>
              </div>
              <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#ffe4ec]">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{ width: `${(pet.x / state.length) * 100}%`, background: theme.body }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
