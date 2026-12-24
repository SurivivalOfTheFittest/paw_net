export type Mode = "human" | "heuristic" | "network";

export type ObstacleKind = "hurdle" | "banana" | "pad";

export type Obstacle = {
  x: number;
  kind: ObstacleKind;
  cleared: boolean;
};

export type PetName = "You" | "Mochi" | "Pixel" | "Bruno";

export type PetState = {
  name: PetName;
  x: number;
  racing: boolean;
  lock: number;
  air: number;
  water: number;
  slip: number;
  boost: number;
  pinned: boolean;
  pace: number;
  finishTick: number | null;
  place: number;
  sole: boolean;
  speed: number;
  obstacles: Obstacle[];
};

export type Brain = {
  action: number;
  actionName: "coast" | "jump" | "interact";
  actionLabel: string;
  probs: [number, number, number];
  confidence: number;
  value: number;
  jumpWindow: boolean;
  waterExit: boolean;
  distNext: number | null;
  nextKind: ObstacleKind | null;
  speed: number;
  nearPadGreen: boolean;
  goFlash: boolean;
};

export type Hints = {
  bananaInRange: boolean;
  padInRange: boolean;
  padGreen: boolean;
  jumpWindow: boolean;
  waterExit: boolean;
  goNow: boolean;
  countdown: number | null;
  falseStart: boolean;
  late: boolean;
  lock: number;
  waitInWater: boolean;
};

export type Focus = {
  kind: "start" | "water" | "hurdle" | "pad" | "banana";
  x: number;
  reason: "jump" | "grab" | "wait";
} | null;

export type Decision = {
  tick: number;
  action: number;
  actionName: string;
  actionLabel: string;
  modelAction: number;
  modelActionName: string;
  modelActionLabel: string;
  event: string | null;
  eventLabel: string | null;
  probs: number[];
  value: number;
  confidence: number;
};

export type RaceStats = {
  successfulJumps: number;
  crashes: number;
  bananas: number;
  slips: number;
  boosts: number;
  falseStarts: number;
  coins: number;
  place: number;
  soleWin: boolean;
};

export type RaceState = {
  id: string;
  seed: number;
  mode: Mode;
  generation: number;
  tick: number;
  goTick: number;
  length: number;
  maxTicks: number;
  done: boolean;
  phase: "countdown" | "racing" | "finished";
  padGreen: boolean;
  padPhase: number;
  pets: PetState[];
  lastAction: number | null;
  lastActionName: string | null;
  lastActionLabel: string | null;
  lastEvent: string | null;
  lastEventLabel: string | null;
  stats: RaceStats;
  brain: Brain;
  hints: Hints;
  focus: Focus;
  decisions: Decision[];
};

export type ScoreReport = {
  winRate: number;
  meanPlace: number;
  coinsPerRace: number;
  races: number;
  seed0: number;
};

export type EpochStat = {
  epoch: number;
  loss: number;
  accuracy: number;
  winRate: number;
  meanPlace: number;
  coinsPerRace: number;
  races: number;
};

export type TrainStatus = {
  running: boolean;
  job: "train" | "evaluate" | null;
  phase: string;
  message: string;
  progress: number;
  epoch: number;
  epochs: number;
  demoIndex: number;
  demoTotal: number;
  history: EpochStat[];
  heuristic: ScoreReport | null;
  heldout: {
    network: ScoreReport;
    heuristic: ScoreReport;
    seed0: number;
    races: number;
  } | null;
  evaluation: {
    network: ScoreReport;
    heuristic: ScoreReport;
    seed0: number;
    races: number;
  } | null;
  error: string | null;
};

export type WeightInfo = {
  loaded: boolean;
  exists: boolean;
  path: string;
  backup: boolean;
  hidden: number;
  obsDim: number;
  actions: number;
  bytes: number | null;
  modified: string | null;
};
