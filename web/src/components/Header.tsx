import { useState } from "react";
import { NavLink } from "react-router-dom";
import { isMuted, setMuted, unlockAudio } from "../game/sfx";

function Paw() {
  return (
    <svg viewBox="0 0 64 64" className="h-11 w-11 max-w-none" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#ff8fab" />
      <circle cx="32" cy="36" r="13" fill="#fff6ea" />
      <circle cx="18" cy="20" r="7" fill="#fff6ea" />
      <circle cx="32" cy="15" r="7" fill="#fff6ea" />
      <circle cx="46" cy="20" r="7" fill="#fff6ea" />
      <circle cx="27" cy="35" r="2" fill="#5c4636" />
      <circle cx="37" cy="35" r="2" fill="#5c4636" />
      <path d="M29 41 Q32 44 35 41" fill="none" stroke="#5c4636" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Header() {
  const [muted, setMutedState] = useState(isMuted);

  return (
    <header className="sticky top-0 z-20 border-b border-white/70 bg-[#fff8ef]/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3">
        <NavLink to="/" className="flex items-center gap-3">
          <Paw />
          <span>
            <span className="block font-display text-2xl leading-none text-ink">Paw Society</span>
            <span className="text-sm font-extrabold text-[#d07a92]">Sunny Stadium</span>
          </span>
        </NavLink>
        <nav className="flex items-center gap-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `candy px-4 py-2 text-sm ${isActive ? "candy-pink" : "candy-cream"}`}
          >
            Race
          </NavLink>
          <NavLink
            to="/train"
            className={({ isActive }) => `candy px-4 py-2 text-sm ${isActive ? "candy-grape" : "candy-cream"}`}
          >
            Training
          </NavLink>
          <button
            className="candy candy-cream px-4 py-2 text-sm"
            onClick={() => {
              unlockAudio();
              const next = !muted;
              setMuted(next);
              setMutedState(next);
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
        </nav>
      </div>
    </header>
  );
}
