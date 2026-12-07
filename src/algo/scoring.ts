import type { TrialSample } from '../types';

/**
 * Computes a 0..100 performance score for a single trial.
 * Higher accuracy, smaller overshoot, fewer corrections, faster time, and smaller spray error yield higher scores.
 */
export function scoreTrial(trial: TrialSample): number {
  const accScore = Math.max(0, Math.min(1, trial.accuracy)) * 100;
  const overshootPenalty = Math.min(35, Math.abs(trial.overshootDeg) * 4.5);
  const correctionPenalty = Math.min(25, Math.max(0, trial.corrections - 1) * 5.0);
  const timePenalty = Math.min(25, Math.max(0, trial.timeSec - 0.35) * 8.0);

  let sprayPenalty = 0;
  if (typeof trial.sprayVertErrorDeg === 'number') {
    sprayPenalty += Math.min(30, Math.abs(trial.sprayVertErrorDeg) * 7.5);
  }
  if (typeof trial.sprayHorizErrorDeg === 'number') {
    sprayPenalty += Math.min(20, Math.abs(trial.sprayHorizErrorDeg) * 6.0);
  }

  const raw = accScore - overshootPenalty - correctionPenalty - timePenalty - sprayPenalty;
  return Math.max(0, Math.min(100, raw));
}

export function analyzeTendency(
  trials: TrialSample[]
): 'too_fast' | 'too_slow' | 'balanced' {
  if (trials.length === 0) return 'balanced';
  const avgOvershoot =
    trials.reduce((sum, t) => sum + t.overshootDeg, 0) / trials.length;
  const avgCorrections =
    trials.reduce((sum, t) => sum + t.corrections, 0) / trials.length;

  if (avgOvershoot > 1.2) return 'too_fast';
  if (avgOvershoot < -1.2 || avgCorrections > 3.2) return 'too_slow';
  return 'balanced';
}
