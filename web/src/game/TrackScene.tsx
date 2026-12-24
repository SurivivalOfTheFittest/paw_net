import { useEffect, useMemo, useRef, useState } from "react";
import type { Obstacle, RaceState } from "../types";
import { PET_THEME, PetSprite, poseFromPet, type PetPose } from "./pets";

const VB_W = 1000;
const VB_H = 640;
const MIN_WORLD = 34;
const MAX_WORLD = 68;
const LANE_TOP = 196;
const LANE_H = 102;
const LANE_COLORS = ["#f8d7b0", "#fbe6c8", "#f3d3a4", "#f8dcc0"];
const BUBBLES: Record<string, string> = {
  start: "GO!",
  late_start: "Late!",
  false_start: "Oops!",
  jump: "Boing!",
  clear: "Clear!",
  crash: "Splash!",
  banana: "Got it!",
  slip: "Whoa!",
  green_pad: "Zoom!",
  red_pad: "Too soon!",
  exit_water: "Hop!",
  stuck_water: "Stuck",
  finish: "Finish!",
};

const SPECTATORS = [
  { x: 70, color: "#ff8fab", delay: 0 },
  { x: 118, color: "#8ec8ff", delay: 0.1 },
  { x: 166, color: "#ffd56a", delay: 0.2 },
  { x: 214, color: "#c7b0ff", delay: 0.05 },
  { x: 262, color: "#9be7a4", delay: 0.18 },
  { x: 720, color: "#ffb36b", delay: 0.12 },
  { x: 768, color: "#ff8fab", delay: 0.22 },
  { x: 816, color: "#8ec8ff", delay: 0.04 },
  { x: 864, color: "#fff1d0", delay: 0.16 },
  { x: 912, color: "#c7b0ff", delay: 0.08 },
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function liftOf(air: number) {
  if (air >= 2) return 22;
  if (air === 1) return 12;
  return 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Cloud({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#fff">
      <ellipse cx="0" cy="10" rx="30" ry="16" />
      <ellipse cx="-24" cy="14" rx="18" ry="12" />
      <ellipse cx="22" cy="14" rx="20" ry="13" />
      <ellipse cx="-4" cy="0" rx="16" ry="13" />
    </g>
  );
}

function Flower({
  x,
  y,
  color,
  scale,
  sway,
}: {
  x: number;
  y: number;
  color: string;
  scale: number;
  sway: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${sway}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse key={deg} cx="0" cy="-6" rx="3.1" ry="5" fill={color} transform={`rotate(${deg})`} />
      ))}
      <circle r="2.5" fill="#fff4c2" />
    </g>
  );
}

function Hurdle({ glow, now }: { glow: boolean; now: number }) {
  const pulse = glow ? 0.35 + Math.sin(now / 90) * 0.2 : 0;
  return (
    <g>
      {glow && <ellipse cx="0" cy="-16" rx="28" ry="24" fill="#ffe38a" opacity={0.35 + pulse} />}
      <rect x="-16" y="-40" width="7" height="40" rx="2" fill="#e7b15a" stroke="#c48a3a" />
      <rect x="9" y="-40" width="7" height="40" rx="2" fill="#e7b15a" stroke="#c48a3a" />
      <rect x="-20" y="-44" width="40" height="9" rx="3" fill="#ffd56a" stroke="#e09a2e" />
      <rect x="-20" y="-36" width="40" height="5" rx="2" fill="#fff1b8" opacity="0.8" />
    </g>
  );
}

function Banana({ cleared }: { cleared: boolean }) {
  if (cleared) {
    return (
      <g opacity="0.55">
        <path d="M-4 -8 L0 -16 L4 -8" fill="#ffe38a" />
        <path d="M0 -4 L6 2" stroke="#ffe38a" strokeWidth="2" />
      </g>
    );
  }
  return (
    <g>
      <path d="M-10 0 Q-2 -26 14 -4 Q2 -16 -10 0" fill="#ffe14a" stroke="#e0a820" strokeWidth="1.4" />
      <path d="M-8 -2 Q0 -8 8 -4" fill="none" stroke="#fff6b0" strokeWidth="1.5" />
    </g>
  );
}

function Pad({ green, now, wait }: { green: boolean; now: number; wait: boolean }) {
  const pulse = green ? 1 + Math.sin(now / 120) * 0.08 : 1;
  return (
    <g transform={`scale(${pulse})`}>
      <ellipse cx="0" cy="2" rx="20" ry="8" fill="rgba(120,80,40,0.15)" />
      <ellipse cx="0" cy="0" rx="18" ry="8" fill={green ? "#5ddea0" : "#ff7b7b"} stroke={green ? "#2eae6a" : "#e25555"} strokeWidth="2" />
      <ellipse cx="-2" cy="-2" rx="10" ry="3.2" fill="#fff" opacity="0.45" />
      {wait && <ellipse cx="0" cy="0" rx="24" ry="12" fill="none" stroke="#ffd0d0" strokeWidth="2" />}
    </g>
  );
}

function poseTilt(pose: PetPose, phase: number) {
  if (pose === "slip") return -22 + Math.sin(phase * 2) * 6;
  if (pose === "dizzy") return -8;
  if (pose === "jump") return -10;
  if (pose === "run") return -4;
  return 0;
}

export function TrackScene({
  state,
  tickMs,
  running,
  onJump,
}: {
  state: RaceState;
  tickMs: number;
  running: boolean;
  onJump: () => void;
}) {
  const [now, setNow] = useState(0);
  const prevRef = useRef<RaceState | null>(null);
  const currRef = useRef<RaceState | null>(null);
  const t0Ref = useRef(0);
  const camRef = useRef(0);
  const worldRef = useRef(MIN_WORLD);
  const camGen = useRef<number | null>(null);

  useEffect(() => {
    let frame = 0;
    const loop = (t: number) => {
      setNow(t);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  const scenery = useMemo(() => {
    const rand = mulberry32(state.seed);
    const colors = ["#ff8fab", "#ffd56a", "#c7b0ff", "#ffffff", "#ffb36b"];
    const blades = Array.from({ length: 64 }, () => ({
      x: -6 + rand() * 98,
      band: rand() > 0.5 ? "top" : "bottom",
      h: 8 + rand() * 14,
      shade: rand() > 0.5 ? "#67c15b" : "#8ed56a",
    }));
    const flowers = Array.from({ length: 18 }, (_, i) => ({
      x: -4 + rand() * 94,
      band: rand() > 0.42 ? "top" : "bottom",
      color: colors[i % colors.length],
      scale: 0.75 + rand() * 0.5,
      phase: rand() * 6,
    }));
    return { blades, flowers };
  }, [state.seed]);

  if (currRef.current === null || currRef.current.generation !== state.generation) {
    prevRef.current = state;
    currRef.current = state;
    t0Ref.current = performance.now();
  } else if (currRef.current.tick !== state.tick) {
    prevRef.current = currRef.current;
    currRef.current = state;
    t0Ref.current = performance.now();
  }

  const reduce =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prev = prevRef.current ?? state;
  const raw = clamp((now - t0Ref.current) / Math.max(tickMs, 1), 0, 1);
  const motionWindow = state.mode === "human" ? 0.45 : 0.88;
  const motion = clamp(raw / motionWindow, 0, 1);
  const ease = !running || reduce ? 1 : 1 - Math.pow(1 - motion, 3);

  const framed = state.pets.map((pet) => {
    const earlier = prev.pets.find((racer) => racer.name === pet.name) ?? pet;
    return lerp(earlier.x, pet.x, ease);
  });
  const minX = Math.min(...framed);
  const maxX = Math.max(...framed);
  const worldTarget = clamp(maxX - minX + 18, MIN_WORLD, MAX_WORLD);
  if (camGen.current !== state.generation || reduce) {
    worldRef.current = worldTarget;
  } else {
    worldRef.current = lerp(worldRef.current, worldTarget, 0.08);
  }
  const world = worldRef.current;
  const scale = VB_W / world;
  const spriteScale = clamp(MIN_WORLD / world, 0.78, 1);
  let target = minX - world * 0.22;
  if (maxX > target + world - 5) target = maxX - world + 5;
  const maxCam = Math.max(-2.4, state.length - world + 4);
  target = clamp(target, -2.4, maxCam);
  if (camGen.current !== state.generation || reduce) {
    camRef.current = target;
    camGen.current = state.generation;
  } else {
    camRef.current = lerp(camRef.current, target, 0.14);
  }
  const camera = camRef.current;
  const phase = now / 110;

  const bubble = state.lastEvent
    ? BUBBLES[state.lastEvent]
    : state.lastActionName === "jump"
      ? "Boing!"
      : state.lastActionName === "interact"
        ? "Tap!"
        : null;

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="block h-auto w-full max-w-none"
      role="img"
      aria-label="Four-lane Paw Society racetrack. Click to jump."
      onClick={onJump}
    >
      <title>Sunny Stadium</title>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9fd8ff" />
          <stop offset="55%" stopColor="#d9f3ff" />
          <stop offset="100%" stopColor="#fff6ea" />
        </linearGradient>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b6ef86" />
          <stop offset="100%" stopColor="#7ed36a" />
        </linearGradient>
        <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="2" stdDeviation="1.4" floodColor="#8a6248" floodOpacity="0.28" />
        </filter>
      </defs>

      <rect width={VB_W} height={VB_H} fill="url(#sky)" />
      <ellipse cx={240 - camera * 7} cy="168" rx="230" ry="46" fill="#c9eeb0" />
      <ellipse cx={700 - camera * 5} cy="176" rx="280" ry="50" fill="#b7e39a" />

      <Cloud x={((now / 40) % 1200) - 160} y={36} scale={1} />
      <Cloud x={((now / 55 + 380) % 1200) - 160} y={78} scale={0.72} />
      <Cloud x={((now / 48 + 760) % 1200) - 160} y={28} scale={0.85} />

      <g transform={`translate(${(now / 28) % 1180} 54)`} fill="none" stroke="#8ab4d4" strokeWidth="2" strokeLinecap="round">
        <path d="M0 4 Q6 -4 12 4" />
        <path d="M12 4 Q18 -4 24 4" />
      </g>

      <g transform="translate(900 62)">
        <g transform={`rotate(${now / 70})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x="-3"
              y="-46"
              width="6"
              height="12"
              rx="3"
              fill="#ffd56a"
              transform={`rotate(${i * 45})`}
            />
          ))}
        </g>
        <circle r="26" fill="#ffe38a" />
        <circle r="20" fill="#fff6c8" />
        <circle cx="-7" cy="-2" r="2.1" fill="#7a5436" />
        <circle cx="7" cy="-2" r="2.1" fill="#7a5436" />
        <path d="M-6 6 Q0 12 6 6" fill="none" stroke="#e0a53a" strokeWidth="2" strokeLinecap="round" />
      </g>

      <rect x="0" y="112" width={VB_W} height="58" fill="#f6c98a" />
      <rect x="0" y="164" width={VB_W} height="14" fill="#e7b56a" />
      {SPECTATORS.map((fan) => (
        <g key={fan.x} className="cheer" style={{ animationDelay: `${fan.delay}s` }}>
          <line x1={fan.x - 10} y1={146} x2={fan.x - 16} y2={132} stroke={fan.color} strokeWidth="3" strokeLinecap="round" />
          <line x1={fan.x + 10} y1={146} x2={fan.x + 16} y2={132} stroke={fan.color} strokeWidth="3" strokeLinecap="round" />
          <ellipse cx={fan.x} cy={152} rx="10" ry="8" fill={fan.color} />
          <circle cx={fan.x} cy={138} r="7.5" fill={fan.color} />
          <circle cx={fan.x - 2.4} cy={137} r="1.1" fill="#4a3540" />
          <circle cx={fan.x + 2.4} cy={137} r="1.1" fill="#4a3540" />
        </g>
      ))}
      <g>
        <rect x="370" y="118" width="260" height="36" rx="12" fill="#ffe3b0" stroke="#e2b07a" strokeWidth="3" />
        <text x="500" y="142" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontSize="18" fill="#7a5436">
          SUNNY STADIUM
        </text>
      </g>

      <g transform={`translate(${-camera * scale} 0)`}>
        <rect x={-8 * scale} y={168} width={(state.length + 24) * scale} height={36} fill="url(#grass)" />
        <rect x={-8 * scale} y={LANE_TOP + LANE_H * 4} width={(state.length + 24) * scale} height={48} fill="url(#grass)" />

        {scenery.blades.map((blade, i) => {
          const y = blade.band === "top" ? 196 : 628;
          const sway = Math.sin(now / 380 + blade.x) * 4;
          return (
            <path
              key={`blade-${i}`}
              d={`M0 0 Q ${sway} ${-blade.h / 2} 0 ${-blade.h}`}
              transform={`translate(${blade.x * scale} ${y})`}
              stroke={blade.shade}
              strokeWidth="2.4"
              fill="none"
              strokeLinecap="round"
            />
          );
        })}
        {scenery.flowers.map((flower, i) => (
          <Flower
            key={`flower-${i}`}
            x={flower.x * scale}
            y={flower.band === "top" ? 188 : 622}
            color={flower.color}
            scale={flower.scale}
            sway={Math.sin(now / 500 + flower.phase) * 6}
          />
        ))}

        {LANE_COLORS.map((color, lane) => (
          <g key={color}>
            <rect
              x={-6 * scale}
              y={LANE_TOP + lane * LANE_H}
              width={(state.length + 18) * scale}
              height={LANE_H - 4}
              fill={color}
            />
            {lane === 0 && (
              <rect
                x={-6 * scale}
                y={LANE_TOP}
                width={(state.length + 18) * scale}
                height={LANE_H - 4}
                fill="#ffe1ea"
                opacity="0.35"
              />
            )}
            {lane < 3 && (
              <line
                x1={-4 * scale}
                y1={LANE_TOP + (lane + 1) * LANE_H - 2}
                x2={(state.length + 8) * scale}
                y2={LANE_TOP + (lane + 1) * LANE_H - 2}
                stroke="white"
                strokeWidth="3"
                strokeDasharray="14 10"
                opacity="0.85"
              />
            )}
          </g>
        ))}

        {[20, 40, 60].map((mark) => (
          <g key={mark} transform={`translate(${mark * scale} ${LANE_TOP - 8})`}>
            <rect x="-14" y="-16" width="28" height="16" rx="6" fill="#fffaf3" stroke="#f0c2a4" />
            <text textAnchor="middle" y="-4" fontFamily="Fredoka, sans-serif" fontSize="11" fill="#7a5436">
              {mark}
            </text>
          </g>
        ))}

        <line
          x1={0}
          y1={LANE_TOP}
          x2={0}
          y2={LANE_TOP + LANE_H * 4}
          stroke={state.focus?.kind === "start" ? "#fff4b0" : "white"}
          strokeWidth={state.focus?.kind === "start" ? 8 : 5}
        />
        <g transform={`translate(${-46} ${LANE_TOP + 28})`}>
          <rect width="40" height="22" rx="8" fill="#fff" />
          <text x="20" y="16" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontSize="12" fill="#e56b8a">
            START
          </text>
        </g>

        <g transform={`translate(${state.length * scale} ${LANE_TOP})`}>
          {Array.from({ length: Math.ceil((LANE_H * 4) / 10) }, (_, row) =>
            [0, 1, 2].map((col) => (
              <rect
                key={`${row}-${col}`}
                x={col * 10}
                y={row * 10}
                width="10"
                height="10"
                fill={(row + col) % 2 === 0 ? "#3d2c33" : "#fff"}
              />
            )),
          )}
        </g>
        <g transform={`translate(${state.length * scale + 36} ${LANE_TOP + 18})`}>
          <rect width="78" height="26" rx="10" fill="#fff" stroke="#ff8fab" strokeWidth="2" />
          <text x="39" y="18" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontSize="14" fill="#e56b8a">
            FINISH
          </text>
        </g>

        {state.pets.map((pet, lane) =>
          pet.obstacles.map((obstacle) => (
            <ObstacleSprite
              key={`${pet.name}-${obstacle.kind}-${obstacle.x}`}
              obstacle={obstacle}
              lane={lane}
              state={state}
              now={now}
              scale={scale}
              spriteScale={spriteScale}
            />
          )),
        )}

        {state.pets.map((pet, lane) => {
          const earlier = prev.pets.find((racer) => racer.name === pet.name) ?? pet;
          const displayX = lerp(earlier.x, pet.x, ease);
          const jump = lerp(liftOf(earlier.air), liftOf(pet.air), ease);
          let pose = poseFromPet(pet);
          if ((pose === "run" || pose === "idle") && jump > 8) pose = "jump";
          const ground = LANE_TOP + (lane + 1) * LANE_H - 16;
          const sink = pose === "splash" ? 2 : 0;
          const dizzy = pose === "dizzy" ? Math.sin(phase * 3) * 3 : 0;
          const theme = PET_THEME[pet.name];
          const showBubble = pet.name === "You" && bubble;
          return (
            <g key={pet.name}>
              {(pet.water > 0 || pet.pinned) && (
                <g transform={`translate(${displayX * scale} ${ground + 2})`}>
                  <ellipse cx="0" cy="0" rx={26 + pet.water} ry="8" fill="#8ed4f2" />
                  <ellipse cx="-6" cy="-2" rx="10" ry="3" fill="#e7f8ff" opacity="0.8" />
                  <circle cx={Math.sin(now / 180) * 12} cy={-10 - (now / 80) % 8} r="2.2" fill="#dff4ff" />
                  <circle cx={10} cy={-8 - (now / 100) % 10} r="1.6" fill="#dff4ff" />
                </g>
              )}
              <ellipse
                cx={displayX * scale}
                cy={ground + 2}
                rx={pose === "jump" ? 12 : 16}
                ry="4"
                fill="rgba(120, 80, 40, 0.18)"
              />
              <g
                transform={`translate(${displayX * scale + dizzy} ${ground + sink - jump}) rotate(${poseTilt(pose, phase)}) scale(${spriteScale})`}
                filter="url(#soft)"
                data-testid={`pet-${pet.name}`}
              >
                {pet.boost > 0 && pose !== "splash" && (
                  <g opacity="0.9">
                    <ellipse cx="-30" cy="-24" rx="11" ry="4" fill="#ffb703" />
                    <ellipse cx="-42" cy="-22" rx="7" ry="3" fill="#ffe08a" />
                  </g>
                )}
                {pose === "slip" && (
                  <g fill="#ffd56a" fontSize="12" fontFamily="Fredoka, sans-serif">
                    <text x="-24" y="-48">
                      ✦
                    </text>
                    <text x="-8" y="-62">
                      ✦
                    </text>
                  </g>
                )}
                {pose === "dizzy" && (
                  <g fill="#ffd56a" fontSize="13">
                    <text x="-18" y="-78">
                      ✦
                    </text>
                    <text x="16" y="-82">
                      ✦
                    </text>
                  </g>
                )}
                <PetSprite name={pet.name} pose={pose} phase={phase} />
              </g>
              <g transform={`translate(${displayX * scale} ${ground + sink - jump - 78})`}>
                <rect x="-34" y="-14" width="68" height="18" rx="9" fill="white" opacity="0.92" />
                <text
                  textAnchor="middle"
                  y="0"
                  fontFamily="Fredoka, sans-serif"
                  fontSize="12"
                  fill={theme.line}
                >
                  {state.phase === "countdown" ? pet.name : `${pet.place} ${pet.name}`}
                </text>
              </g>
              {showBubble && (
                <g transform={`translate(${displayX * scale + 28} ${ground - jump - 96})`} className="pop-in">
                  <rect x="-28" y="-16" width="64" height="22" rx="11" fill="#fff" stroke="#ffd0dc" />
                  <text textAnchor="middle" y="0" fontFamily="Fredoka, sans-serif" fontSize="12" fill="#e56b8a">
                    {bubble}
                  </text>
                </g>
              )}
              {(pet.water > 0 || pet.pinned) && (
                <ellipse
                  cx={displayX * scale}
                  cy={ground + 4}
                  rx="20"
                  ry="5"
                  fill="#b7e7f8"
                  opacity="0.55"
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function ObstacleSprite({
  obstacle,
  lane,
  state,
  now,
  scale,
  spriteScale,
}: {
  obstacle: Obstacle;
  lane: number;
  state: RaceState;
  now: number;
  scale: number;
  spriteScale: number;
}) {
  const ground = LANE_TOP + (lane + 1) * LANE_H - 18;
  const focus = lane === 0 && state.focus && Math.abs(state.focus.x - obstacle.x) < 0.08;
  const glow = Boolean(focus && state.focus?.kind === obstacle.kind && state.focus.reason === "jump");
  const wait = Boolean(focus && obstacle.kind === "pad" && state.focus?.reason === "wait");
  return (
    <g transform={`translate(${obstacle.x * scale} ${ground}) scale(${spriteScale})`}>
      {obstacle.kind === "hurdle" && <Hurdle glow={glow} now={now} />}
      {obstacle.kind === "banana" && <Banana cleared={obstacle.cleared} />}
      {obstacle.kind === "pad" && <Pad green={state.padGreen} now={now} wait={wait} />}
      {focus && state.focus?.reason === "grab" && obstacle.kind !== "hurdle" && (
        <ellipse cx="0" cy="-8" rx="24" ry="16" fill="none" stroke="#fff4b0" strokeWidth="3" />
      )}
    </g>
  );
}
