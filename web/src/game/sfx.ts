import type { RaceState } from "../types";

const KEY = "paw-society-mute";

let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  return localStorage.getItem(KEY) === "1";
}

export function setMuted(muted: boolean): void {
  localStorage.setItem(KEY, muted ? "1" : "0");
}

export function unlockAudio(): void {
  audio();
}

function audio(): AudioContext | null {
  const Ctx = window.AudioContext;
  if (!Ctx) return null;
  if (!ctx) ctx = new Ctx();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function beep(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slide = 0) {
  if (isMuted()) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp);
  amp.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function tone(kind: "go" | "jump" | "oops" | "zoom" | "blip" | "coin" | "finish") {
  if (kind === "go") {
    beep(523, 0.12, "triangle", 0.05);
    beep(659, 0.12, "triangle", 0.05, 0.09);
    beep(784, 0.18, "triangle", 0.06, 0.18);
  } else if (kind === "jump") {
    beep(520, 0.12, "sine", 0.04, 0, 240);
  } else if (kind === "oops") {
    beep(196, 0.18, "square", 0.03, 0, -60);
  } else if (kind === "zoom") {
    beep(420, 0.16, "sawtooth", 0.03, 0, 280);
  } else if (kind === "blip") {
    beep(680, 0.08, "sine", 0.04);
  } else if (kind === "coin") {
    beep(880, 0.1, "triangle", 0.05);
    beep(1175, 0.16, "triangle", 0.05, 0.08);
  } else {
    beep(523, 0.12, "triangle", 0.045);
    beep(659, 0.12, "triangle", 0.045, 0.1);
    beep(784, 0.2, "triangle", 0.05, 0.2);
  }
}

export function playEvent(prev: RaceState, next: RaceState): void {
  if (isMuted()) return;
  if (prev.generation !== next.generation) return;
  if (!prev.hints.goNow && next.hints.goNow) tone("go");
  if (prev.tick === next.tick) return;
  switch (next.lastEvent) {
    case "jump":
    case "clear":
    case "exit_water":
      tone("jump");
      break;
    case "crash":
    case "slip":
    case "false_start":
    case "red_pad":
    case "late_start":
      tone("oops");
      break;
    case "green_pad":
    case "start":
      tone("zoom");
      break;
    case "banana":
      tone("blip");
      break;
    case "finish":
      tone(next.stats.coins > 0 ? "coin" : "finish");
      break;
    default:
      break;
  }
}
