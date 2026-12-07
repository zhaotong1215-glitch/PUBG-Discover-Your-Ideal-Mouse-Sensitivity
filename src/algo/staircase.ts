export const ROUND1_MULTIPLIERS = [0.7, 0.85, 1.0, 1.2, 1.4] as const;

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates staircase multipliers for a test round.
 * Round 1 samples broadly around 1.0; Round 2 narrows around bestK from Round 1.
 */
export function createStaircaseSchedule(
  round: 1 | 2,
  centerK = 1.0,
  repeats = 2,
  rng: () => number = Math.random
): number[] {
  const baseMultipliers =
    round === 1
      ? [...ROUND1_MULTIPLIERS]
      : [0.85, 0.93, 1.0, 1.08, 1.16].map((m) => Number((centerK * m).toFixed(3)));

  const full: number[] = [];
  for (let r = 0; r < repeats; r++) {
    full.push(...shuffleArray(baseMultipliers, rng));
  }
  return full;
}
