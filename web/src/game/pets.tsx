import type { PetName, PetState } from "../types";

export type PetPose = "idle" | "run" | "jump" | "slip" | "splash" | "dizzy" | "cheer";

export const PET_THEME: Record<
  PetName,
  { body: string; belly: string; ear: string; line: string; accent: string; cheek: string }
> = {
  You: {
    body: "#ff8fab",
    belly: "#ffe4ec",
    ear: "#ff6d8d",
    line: "#e46884",
    accent: "#ffd166",
    cheek: "#ffb4c8",
  },
  Mochi: {
    body: "#fff1d0",
    belly: "#fffdf8",
    ear: "#f6c1c9",
    line: "#e3c49a",
    accent: "#f2a3c2",
    cheek: "#ffc2d1",
  },
  Pixel: {
    body: "#8ec8ff",
    belly: "#e7f6ff",
    ear: "#5aa4e6",
    line: "#4e94d6",
    accent: "#6ee7b7",
    cheek: "#ffc2d4",
  },
  Bruno: {
    body: "#d09258",
    belly: "#f6d7b4",
    ear: "#8d5a32",
    line: "#8a5a34",
    accent: "#ef6d5e",
    cheek: "#f0b08a",
  },
};

type Mood = "normal" | "happy" | "worry" | "dizzy";

export function poseFromPet(pet: PetState): PetPose {
  if (pet.water > 0 || pet.pinned) return "splash";
  if (pet.slip > 0) return "slip";
  if (pet.air > 0) return "jump";
  if (pet.finishTick !== null) return "cheer";
  if (!pet.racing && pet.lock > 0) return "dizzy";
  if (!pet.racing) return "idle";
  return "run";
}

function moodFor(name: PetName, pose: PetPose): Mood {
  if (pose === "splash" || pose === "slip") return "worry";
  if (pose === "dizzy") return "dizzy";
  if (name === "Mochi") return "happy";
  if (pose === "cheer" || pose === "jump") return "happy";
  return "normal";
}

function Face({ mood }: { mood: Mood }) {
  const ink = "#4a3540";
  if (mood === "happy") {
    return (
      <g fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round">
        <path d="M-9 -1 Q-5 -6 -1 -1" />
        <path d="M5 -1 Q9 -6 13 -1" />
        <ellipse cx="2" cy="4.5" rx="1.7" ry="1.2" fill="#f29aab" stroke="none" />
        <path d="M-1 8 Q2 11 5 8" />
      </g>
    );
  }
  if (mood === "dizzy") {
    return (
      <g fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round">
        <path d="M-11 0 q3 -5 6 0 t6 0" />
        <path d="M3 0 q3 -5 6 0 t6 0" />
      </g>
    );
  }
  const worried = mood === "worry";
  return (
    <g>
      {worried && (
        <g stroke={ink} strokeWidth="1.7" strokeLinecap="round" fill="none">
          <path d="M-12 -8 L-3 -6" />
          <path d="M16 -8 L7 -6" />
        </g>
      )}
      <ellipse cx="-6" cy="0" rx="4.7" ry={worried ? 5.3 : 4.8} fill="#fff" />
      <ellipse cx="8" cy="0" rx="4.7" ry={worried ? 5.3 : 4.8} fill="#fff" />
      <circle cx="-4.7" cy="0.9" r="2.3" fill={ink} />
      <circle cx="9.3" cy="0.9" r="2.3" fill={ink} />
      <circle cx="-4" cy="-0.4" r="0.9" fill="#fff" />
      <circle cx="10" cy="-0.4" r="0.9" fill="#fff" />
      <ellipse cx="1.2" cy="7.2" rx="2.2" ry="1.5" fill="#f29aab" />
    </g>
  );
}

function Legs({
  color,
  pose,
  phase,
}: {
  color: string;
  pose: PetPose;
  phase: number;
}) {
  if (pose === "splash") {
    return (
      <g>
        <ellipse cx="-10" cy="-4" rx="6" ry="3.2" fill={color} />
        <ellipse cx="10" cy="-4" rx="6" ry="3.2" fill={color} />
      </g>
    );
  }
  const swing = pose === "run" ? Math.sin(phase) * 26 : pose === "cheer" ? Math.sin(phase) * 14 : 0;
  const back = pose === "jump" ? 24 : pose === "slip" ? 16 : -swing;
  const front = pose === "jump" ? -34 : pose === "slip" ? -12 : swing;
  return (
    <g>
      <g transform={`rotate(${back} -8 -14)`}>
        <rect x="-12" y="-14" width="8" height="16" rx="4" fill={color} />
      </g>
      <g transform={`rotate(${front} 8 -14)`}>
        <rect x="4" y="-16" width="8" height="18" rx="4" fill={color} />
      </g>
    </g>
  );
}

function YouCat({ pose, phase }: { pose: PetPose; phase: number }) {
  const theme = PET_THEME.You;
  const wag = Math.sin(phase * 0.9) * 18;
  return (
    <g>
      <g transform={`rotate(${wag} -18 -28)`}>
        <path d="M0 4 Q-16 -4 -8 -20" stroke={theme.body} strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
      <Legs color={theme.body} pose={pose} phase={phase} />
      <path d="M-6 -64 L2 -80 L10 -60 Z" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M8 -64 L16 -80 L24 -58 Z" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" strokeLinejoin="round" />
      <ellipse cx="-1" cy="-30" rx="17" ry="13.5" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="0" cy="-28" rx="10" ry="8" fill={theme.belly} />
      <circle cx="4" cy="-20" r="3.3" fill={theme.accent} stroke="#e0a53a" strokeWidth="1" />
      <ellipse cx="8" cy="-52" rx="16" ry="14.5" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="2" cy="-58" rx="4" ry="5" fill="#ffd0dc" />
      <ellipse cx="16" cy="-58" rx="4" ry="5" fill="#ffd0dc" />
      <ellipse cx="-1" cy="-48" rx="4" ry="2.2" fill={theme.cheek} />
      <ellipse cx="17" cy="-48" rx="4" ry="2.2" fill={theme.cheek} />
      <g transform="translate(8 -51)">
        <Face mood={moodFor("You", pose)} />
      </g>
      <g stroke={theme.line} strokeWidth="1.1" strokeLinecap="round" opacity="0.75">
        <path d="M20 -46 L30 -43" />
        <path d="M20 -43 L30 -44" />
        <path d="M-4 -46 L-14 -43" />
        <path d="M-4 -43 L-14 -44" />
      </g>
    </g>
  );
}

function Mochi({ pose, phase }: { pose: PetPose; phase: number }) {
  const theme = PET_THEME.Mochi;
  const wag = Math.sin(phase) * 12;
  return (
    <g>
      <g transform={`rotate(${wag} -18 -22)`}>
        <path d="M0 2 Q-10 -2 -6 -14" stroke={theme.line} strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      <ellipse cx="-9" cy="-5" rx="5.5" ry="3.4" fill={theme.body} stroke={theme.line} />
      <ellipse cx="9" cy="-5" rx="5.5" ry="3.4" fill={theme.body} stroke={theme.line} />
      <ellipse cx="-12" cy="-52" rx="6" ry="8" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <ellipse cx="12" cy="-52" rx="6" ry="8" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <ellipse cx="0" cy="-32" rx="22" ry="20" fill={theme.body} stroke={theme.line} strokeWidth="1.6" />
      <ellipse cx="1" cy="-28" rx="12" ry="10" fill={theme.belly} />
      <ellipse cx="16" cy="-44" rx="5" ry="3.2" fill={theme.accent} />
      <ellipse cx="20" cy="-47" rx="3.4" ry="2.3" fill={theme.accent} transform="rotate(28 20 -47)" />
      <circle cx="18" cy="-45" r="1.2" fill="#fff" />
      <ellipse cx="-8" cy="-30" rx="3.6" ry="2.1" fill={theme.cheek} />
      <ellipse cx="10" cy="-30" rx="3.6" ry="2.1" fill={theme.cheek} />
      <g transform="translate(1 -34)">
        <Face mood={moodFor("Mochi", pose)} />
      </g>
    </g>
  );
}

function Pixel({ pose, phase }: { pose: PetPose; phase: number }) {
  const theme = PET_THEME.Pixel;
  const wag = Math.sin(phase * 1.3) * 22;
  const tongue = pose === "run" || pose === "cheer" || pose === "jump";
  return (
    <g>
      <g transform={`rotate(${wag} -20 -24)`}>
        <path d="M0 0 Q-12 6 -16 -8" stroke={theme.body} strokeWidth="5" fill="none" strokeLinecap="round" />
      </g>
      <Legs color={theme.body} pose={pose} phase={phase} />
      <ellipse cx="-4" cy="-28" rx="18" ry="13" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="-2" cy="-26" rx="11" ry="8" fill={theme.belly} />
      <path d="M-16 -24 Q-22 -8 -8 -16" fill="#6eb6f2" />
      <ellipse cx="12" cy="-50" rx="15" ry="14" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="-2" cy="-58" rx="6" ry="9" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <ellipse cx="8" cy="-60" rx="5" ry="8" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <ellipse cx="20" cy="-46" rx="7" ry="5" fill={theme.belly} stroke={theme.line} strokeWidth="1" />
      <ellipse cx="24" cy="-46" rx="2.2" ry="1.6" fill="#3d2c33" />
      <ellipse cx="4" cy="-48" rx="3.5" ry="2" fill={theme.cheek} />
      <ellipse cx="18" cy="-52" rx="3.2" ry="2" fill={theme.cheek} />
      <g transform="translate(10 -52)">
        <Face mood={moodFor("Pixel", pose)} />
      </g>
      {tongue && <ellipse cx="22" cy="-40" rx="2.4" ry="3.4" fill="#ff8fa3" />}
      <path d="M-2 -20 Q6 -14 12 -20" fill="none" stroke={theme.accent} strokeWidth="3.4" strokeLinecap="round" />
    </g>
  );
}

function Bruno({ pose, phase }: { pose: PetPose; phase: number }) {
  const theme = PET_THEME.Bruno;
  const wag = Math.sin(phase) * 8;
  return (
    <g>
      <g transform={`rotate(${wag} -18 -22)`}>
        <ellipse cx="-6" cy="-2" rx="5" ry="4" fill={theme.ear} />
      </g>
      <Legs color={theme.body} pose={pose} phase={phase} />
      <ellipse cx="-2" cy="-28" rx="19" ry="15" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="-1" cy="-25" rx="11" ry="9" fill={theme.belly} />
      <path d="M4 -18 L16 -14 L8 -10 Z" fill={theme.accent} />
      <circle cx="-2" cy="-64" r="6" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <circle cx="16" cy="-64" r="6" fill={theme.ear} stroke={theme.line} strokeWidth="1.2" />
      <ellipse cx="8" cy="-50" rx="17" ry="15" fill={theme.body} stroke={theme.line} strokeWidth="1.5" />
      <ellipse cx="16" cy="-46" rx="8" ry="6" fill={theme.belly} stroke={theme.line} strokeWidth="1" />
      <ellipse cx="20" cy="-46" rx="2.4" ry="1.8" fill="#5c3b28" />
      <ellipse cx="2" cy="-46" rx="3.6" ry="2.1" fill={theme.cheek} />
      <ellipse cx="16" cy="-52" rx="3.4" ry="2" fill={theme.cheek} />
      <g transform="translate(8 -52)">
        <Face mood={moodFor("Bruno", pose)} />
      </g>
    </g>
  );
}

export function PetSprite({
  name,
  pose,
  phase,
}: {
  name: PetName;
  pose: PetPose;
  phase: number;
}) {
  if (name === "Mochi") return <Mochi pose={pose} phase={phase} />;
  if (name === "Pixel") return <Pixel pose={pose} phase={phase} />;
  if (name === "Bruno") return <Bruno pose={pose} phase={phase} />;
  return <YouCat pose={pose} phase={phase} />;
}
