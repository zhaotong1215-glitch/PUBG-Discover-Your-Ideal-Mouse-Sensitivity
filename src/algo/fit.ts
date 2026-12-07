import type { ScopeId, TrialSample } from '../types';
import { scoreTrial } from './scoring';

export interface FitResult {
  mean: number;
  std: number;
  curvePoints: Array<{ slider: number; score: number }>;
}

/**
 * Solves 3x3 linear system Ax = b via Gaussian elimination with partial pivoting.
 * Returns null if singular.
 */
function solve3x3(A: number[][], b: number[]): [number, number, number] | null {
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-10) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];

    const div = M[col][col];
    for (let j = col; j < 4; j++) M[col][j] /= div;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j < 4; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

/**
 * Weighted quadratic regression in slider space.
 * Supports per-sample weights (e.g. 0.85 for ADS vs 0.15 for unscoped turns).
 */
export function fitOptimalSlider(
  samples: Array<{ slider: number; score: number; weight?: number }>
): FitResult {
  if (samples.length === 0) {
    return { mean: 42, std: 12, curvePoints: [] };
  }

  const bySlider = new Map<number, { weightedSum: number; wSum: number }>();
  for (const s of samples) {
    const w = Math.max(0.05, s.weight ?? 1.0);
    const key = Math.round(s.slider * 2) / 2;
    const prev = bySlider.get(key) ?? { weightedSum: 0, wSum: 0 };
    prev.weightedSum += s.score * w;
    prev.wSum += w;
    bySlider.set(key, prev);
  }
  const curvePoints = Array.from(bySlider.entries())
    .map(([slider, agg]) => ({
      slider,
      score: Number((agg.weightedSum / agg.wSum).toFixed(1)),
    }))
    .sort((a, b) => a.slider - b.slider);

  const minX = Math.min(...samples.map((s) => s.slider));
  const maxX = Math.max(...samples.map((s) => s.slider));

  const totalW = samples.reduce((a, s) => a + Math.max(0.05, s.weight ?? 1.0), 0);
  const meanX =
    samples.reduce((a, s) => a + s.slider * Math.max(0.05, s.weight ?? 1.0), 0) / totalW;

  let s0 = 0,
    s1 = 0,
    s2 = 0,
    s3 = 0,
    s4 = 0;
  let t0 = 0,
    t1 = 0,
    t2 = 0;

  for (const p of samples) {
    const w = Math.max(0.05, p.weight ?? 1.0);
    const x = p.slider - meanX;
    const x2 = x * x;
    s0 += w;
    s1 += w * x;
    s2 += w * x2;
    s3 += w * x2 * x;
    s4 += w * x2 * x2;
    t0 += w * p.score;
    t1 += w * x * p.score;
    t2 += w * x2 * p.score;
  }

  const coeffs =
    samples.length >= 3
      ? solve3x3(
          [
            [s4, s3, s2],
            [s3, s2, s1],
            [s2, s1, s0],
          ],
          [t2, t1, t0]
        )
      : null;

  let peak: number;
  if (coeffs && coeffs[0] < -1e-3) {
    const [a, b] = coeffs;
    const vertex = meanX - b / (2 * a);
    peak = Math.max(minX - 4, Math.min(maxX + 4, vertex));
  } else {
    const sorted = [...samples].sort((a, b) => b.score - a.score);
    const top = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
    const wSum = top.reduce(
      (acc, s) => acc + Math.max(s.score, 1) * Math.max(0.05, s.weight ?? 1.0),
      0
    );
    peak =
      top.reduce(
        (acc, s) => acc + s.slider * Math.max(s.score, 1) * Math.max(0.05, s.weight ?? 1.0),
        0
      ) / wSum;
  }

  const std = Math.max(2.2, Math.min(10, 11 / Math.sqrt(Math.max(totalW, 0.5))));

  return {
    mean: Math.max(1, Math.min(100, peak)),
    std,
    curvePoints,
  };
}

export function fitFromTrials(trials: TrialSample[]): FitResult {
  const scored = trials.map((t) => ({
    slider: t.sliderUsed,
    score: scoreTrial(t),
    weight: t.sampleWeight ?? 1.0,
  }));
  return fitOptimalSlider(scored);
}

/**
 * Decoupled vertical sensitivity multiplier estimation:
 * First horizontal scope sliders are fixed, then vertical residual errors from spray trials
 * are converted to the optimal global vertical multiplier under those final horizontal sliders.
 */
export function estimateVerticalMultiplier(
  sprayTrials: TrialSample[],
  preferredWeaponIds: string[] = [],
  recommendedSliders?: Partial<Record<ScopeId, number>>,
  baseVertMult = 1.0
): { mean: number; std: number } {
  const valid = sprayTrials.filter((t) => typeof t.sprayVertErrorDeg === 'number');
  if (valid.length === 0) {
    return { mean: baseVertMult || 1.05, std: 0.25 };
  }

  const prefSet = new Set(preferredWeaponIds);
  let weightedSum = 0;
  let totalWeight = 0;

  for (const t of valid) {
    const prefW = t.weaponId && prefSet.has(t.weaponId) ? 1.5 : 1.0;
    const sampleW = t.sampleWeight ?? 1.0;
    const w = prefW * sampleW;

    const recSlider = recommendedSliders?.[t.scopeId] ?? t.sliderUsed;
    const speedRatio = Math.pow(10, (t.sliderUsed - recSlider) / 50);
    const rawEst = baseVertMult * (1.0 + (t.sprayVertErrorDeg ?? 0) * 0.08) * speedRatio;
    const est = Math.max(0.55, Math.min(1.85, rawEst));

    weightedSum += est * w;
    totalWeight += w;
  }

  const mean = totalWeight > 0 ? weightedSum / totalWeight : 1.05;
  const std = Math.max(0.05, Math.min(0.22, 0.28 / Math.sqrt(Math.max(totalWeight, 0.5))));
  return { mean, std };
}
