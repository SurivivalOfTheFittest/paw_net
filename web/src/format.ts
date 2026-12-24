export function ordinal(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod10 === 1 && mod100 !== 11) return `${n}st`;
  if (mod10 === 2 && mod100 !== 12) return `${n}nd`;
  if (mod10 === 3 && mod100 !== 13) return `${n}rd`;
  return `${n}th`;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function hintLine(hints: {
  falseStart: boolean;
  lock: number;
  goNow: boolean;
  late: boolean;
  waitInWater: boolean;
  jumpWindow: boolean;
  waterExit: boolean;
  padInRange: boolean;
  padGreen: boolean;
  bananaInRange: boolean;
  countdown: number | null;
}): string | null {
  if (hints.falseStart) return `False start — frozen for ${hints.lock} more`;
  if (hints.goNow) return "GO! Jump for a clean start";
  if (hints.late) return "Late off the line";
  if (hints.waitInWater) return "In the water — the next hurdle is too close";
  if (hints.jumpWindow) return "Jump — the hurdle is in the window";
  if (hints.waterExit) return "Jump to hop out of the water";
  if (hints.padInRange && hints.padGreen) return "Grab — the speed pad is green";
  if (hints.padInRange) return "Speed pad is in reach, and it is still red";
  if (hints.bananaInRange) return "Grab the banana before you slip";
  if (hints.countdown !== null) return "Hold still until GO";
  return null;
}
