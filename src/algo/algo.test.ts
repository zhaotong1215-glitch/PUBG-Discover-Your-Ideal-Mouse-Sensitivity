import { describe, expect, it } from 'vitest';
import {
  bayesianMerge,
  cm360ToSlider,
  computeRecommendation,
  createStaircaseSchedule,
  equivalentSliderAtDpi,
  estimateVerticalMultiplier,
  fitOptimalSlider,
  scoreTrial,
  sliderToCm360,
  sliderToLastConverted,
} from './index';
import { RecoilSimulator, computeEffectiveWeaponStats } from '../engine/RecoilSim';
import { getAttachmentById, getWeaponById } from '../tests/moduleConfigs';
import type { ModuleResult, TrialSample, UserProfile } from '../types';

describe('sensitivity formulas', () => {
  it('matches PUBG LastConvertedSensitivity at slider 50', () => {
    expect(sliderToLastConverted(50)).toBeCloseTo(0.02, 6);
  });

  it('matches known 800 DPI general=50 => 22.86 cm/360', () => {
    const cm = sliderToCm360(50, 800, 'general', 'FPP', 90);
    expect(cm).toBeCloseTo(22.86, 2);
  });

  it('round-trips cm360 <-> slider for scopes', () => {
    const cm = sliderToCm360(38, 800, 'scope4x', 'FPP', 90);
    const back = cm360ToSlider(cm, 800, 'scope4x', 'FPP', 90);
    expect(back).toBeCloseTo(38, 4);
  });

  it('scales slider down when DPI doubles', () => {
    const at1600 = equivalentSliderAtDpi(45, 1600);
    expect(at1600).toBeCloseTo(45 - 50 * Math.log10(2), 4);
  });
});

describe('staircase & scoring & fitting', () => {
  it('generates round 1 and round 2 schedules', () => {
    const r1 = createStaircaseSchedule(1, 1.0, 2);
    expect(r1).toHaveLength(10);
    const r2 = createStaircaseSchedule(2, 1.2, 2);
    expect(r2).toHaveLength(10);
    expect(Math.max(...r2)).toBeGreaterThan(1.2);
  });

  it('scores accurate fast low-overshoot trial higher than poor trial', () => {
    const good: TrialSample = {
      moduleId: 'flick',
      scopeId: 'general',
      k: 1.0,
      sliderUsed: 45,
      accuracy: 1,
      overshootDeg: 0.3,
      corrections: 1,
      timeSec: 0.45,
    };
    const bad: TrialSample = {
      moduleId: 'flick',
      scopeId: 'general',
      k: 1.4,
      sliderUsed: 52,
      accuracy: 0.5,
      overshootDeg: 4.5,
      corrections: 4,
      timeSec: 1.3,
    };
    expect(scoreTrial(good)).toBeGreaterThan(scoreTrial(bad) + 30);
  });

  it('recovers true optimal slider via quadratic fit', () => {
    const trueOpt = 42;
    const samples = [34, 38, 42, 46, 50].map((s) => ({
      slider: s,
      score: 90 - 0.5 * (s - trueOpt) * (s - trueOpt),
    }));
    const fit = fitOptimalSlider(samples);
    expect(fit.mean).toBeCloseTo(trueOpt, 1);
    expect(fit.curvePoints).toHaveLength(5);
  });

  it('increases vertical multiplier when player under-pulls spray', () => {
    const trials: TrialSample[] = [
      {
        moduleId: 'spray',
        scopeId: 'scope2x',
        k: 1,
        sliderUsed: 40,
        accuracy: 0.7,
        overshootDeg: 0,
        corrections: 1,
        timeSec: 2,
        sprayVertErrorDeg: 2.5,
        weaponId: 'beryl_m762',
      },
    ];
    const est = estimateVerticalMultiplier(trials, ['beryl_m762']);
    expect(est.mean).toBeGreaterThan(1.1);
  });
});

describe('bayesian merge & full recommendation', () => {
  it('merges prior and measurement toward higher-precision source', () => {
    const merged = bayesianMerge(45, 6, 38, 2);
    expect(merged.mean).toBeGreaterThan(38);
    expect(merged.mean).toBeLessThan(40);
    expect(merged.std).toBeLessThan(2);
  });

  it('produces complete recommendation report with derived scopes', () => {
    const profile: UserProfile = {
      dpi: 800,
      perspective: 'FPP',
      fov: 90,
      selectedWeapons: ['m416', 'kar98k'],
      selectedModules: ['flick'],
    };
    const flickRes: ModuleResult = {
      moduleId: 'flick',
      completedAt: new Date().toISOString(),
      trials: [],
      bestSliderByScope: { general: { mean: 38, std: 2.5 } },
      summary: {
        avgAccuracy: 0.88,
        avgTimeSec: 0.55,
        avgOvershootDeg: 0.4,
        avgCorrections: 1.3,
        tendency: 'balanced',
      },
    };
    const report = computeRecommendation(profile, { flick: flickRes });
    expect(report.scopes.general.source).toBe('measured');
    expect(report.scopes.general.slider).toBeLessThan(43);
    expect(report.scopes.scope15x.source).toBe('derived');
    expect(report.scopes.scope15x.slider).toBeLessThan(report.scopes.general.slider);
    expect(report.verticalMultiplier).toBeGreaterThanOrEqual(0.5);
  });

  it('isolates ADS scope derivations from hipfire/general when ADS is measured', () => {
    const profile: UserProfile = {
      dpi: 800,
      perspective: 'FPP',
      fov: 90,
      selectedWeapons: ['aug'],
      selectedModules: ['flick', 'reddot'],
    };
    const flickRes: ModuleResult = {
      moduleId: 'flick',
      completedAt: new Date().toISOString(),
      trials: [],
      bestSliderByScope: { general: { mean: 65, std: 2.5 } },
      summary: { avgAccuracy: 0.9, avgTimeSec: 0.5, avgOvershootDeg: 0, avgCorrections: 1, tendency: 'balanced' },
    };
    const reddotRes: ModuleResult = {
      moduleId: 'reddot',
      completedAt: new Date().toISOString(),
      trials: [],
      bestSliderByScope: { scoping: { mean: 35, std: 2.5 } },
      summary: { avgAccuracy: 0.85, avgTimeSec: 1.5, avgOvershootDeg: 0, avgCorrections: 1, tendency: 'balanced' },
    };
    const report = computeRecommendation(profile, { flick: flickRes, reddot: reddotRes });
    // Red dot is 35 (7 below pro 42), so derived scope4x should follow ADS (-7 from 37 => ~30), NOT general (+20)!
    expect(report.scopes.scope4x.slider).toBeLessThan(35);
  });
});

describe('v2 attachments, 4-stage recoil & weighted fitting', () => {
  it('applies extended mag (40 rounds) and recoil reduction for AUG', () => {
    const aug = getWeaponById('aug');
    const comp = getAttachmentById('compensator')!;
    const vert = getAttachmentById('vertical_grip')!;
    const ext = getAttachmentById('extended_mag')!;
    const eff = computeEffectiveWeaponStats(aug, [comp, vert, ext]);
    expect(eff.effectiveMagSize).toBe(40);
    expect(eff.effVertDeg).toBeLessThan(aug.verticalRecoilDeg * 0.75);

    const sim = new RecoilSimulator(aug, [ext]);
    expect(sim.getEffectiveMagSize()).toBe(40);
    for (let i = 0; i < 40; i++) {
      sim.fire(i * 100);
    }
    expect(sim.getShotsFired()).toBe(40);
    expect(sim.hasAmmo()).toBe(false);
  });

  it('respects sample weights in fitOptimalSlider', () => {
    const fit = fitOptimalSlider([
      { slider: 30, score: 95, weight: 0.15 },
      { slider: 40, score: 75, weight: 0.85 },
      { slider: 45, score: 88, weight: 0.85 },
      { slider: 50, score: 75, weight: 0.85 },
    ]);
    expect(fit.mean).toBeGreaterThan(40);
  });

  it('supports decoupled vertical multiplier estimation across different horizontal sliders', () => {
    const trials: TrialSample[] = [
      {
        moduleId: 'reddot',
        scopeId: 'scoping',
        k: 1,
        sliderUsed: 45,
        accuracy: 0.85,
        overshootDeg: 0,
        corrections: 1,
        timeSec: 1.8,
        sprayVertErrorDeg: 1.5,
        weaponId: 'aug',
      },
    ];
    const estSame = estimateVerticalMultiplier(trials, ['aug'], { scoping: 45 }, 1.0);
    const estSlowerHoriz = estimateVerticalMultiplier(trials, ['aug'], { scoping: 38 }, 1.0);
    expect(estSlowerHoriz.mean).toBeGreaterThan(estSame.mean);
  });

  it('separates burstCount from magShotsFired so single taps recover first-shot multiplier', () => {
    const mini = getWeaponById('mini14');
    const sim = new RecoilSimulator(mini, [], 1.0);
    sim.fire(0);
    expect(sim.getShotsFired()).toBe(1);
    expect(sim.getBurstCount()).toBe(1);
    // Simulate full recoil recovery while not firing
    for (let i = 0; i < 40; i++) {
      sim.recover(0.05, false);
    }
    expect(sim.getBurstCount()).toBe(0);
    expect(sim.getShotsFired()).toBe(1);
    sim.fire(2000);
    expect(sim.getShotsFired()).toBe(2);
    expect(sim.getBurstCount()).toBe(1);
  });

  it('keeps Plan B vertical recommendation anchored at 1.0 test baseline regardless of old verticalMultiplier', () => {
    const baseProfile: UserProfile = {
      dpi: 800,
      perspective: 'FPP',
      fov: 90,
      selectedWeapons: ['aug'],
      selectedModules: ['reddot'],
      currentSens: {
        enabled: true,
        scopes: { scoping: 45 },
        verticalMultiplier: 0.7,
      },
    };
    const reddotRes: ModuleResult = {
      moduleId: 'reddot',
      completedAt: new Date().toISOString(),
      trials: [
        {
          moduleId: 'reddot',
          scopeId: 'scoping',
          k: 1,
          sliderUsed: 45,
          accuracy: 0.9,
          overshootDeg: 0,
          corrections: 1,
          timeSec: 1.8,
          sprayVertErrorDeg: 0.0,
          weaponId: 'aug',
        },
      ],
      bestSliderByScope: { scoping: { mean: 45, std: 2.5 } },
      summary: { avgAccuracy: 0.9, avgTimeSec: 1.8, avgOvershootDeg: 0, avgCorrections: 1, tendency: 'balanced' },
    };
    const report = computeRecommendation(baseProfile, { reddot: reddotRes });
    // With 0 vertical residual error at 1.0 test baseline, recommended verticalMultiplier should stay ~1.0, NOT 0.7
    expect(report.verticalMultiplier).toBeGreaterThan(0.95);
    expect(report.verticalMultiplier).toBeLessThan(1.12);
    expect(report.comparisonWithCurrent?.summaryText).toContain('0.70');
  });
});
