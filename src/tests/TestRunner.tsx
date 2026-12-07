import React, { useEffect, useRef, useState } from 'react';
import {
  analyzeTendency,
  createStaircaseSchedule,
  degreesPerCount,
  estimateVerticalMultiplier,
  fitFromTrials,
  getBaselineSlider,
  getScopeData,
  scoreTrial,
  speedMultiplierToDeltaSlider,
} from '../algo';
import { RecoilSimulator } from '../engine/RecoilSim';
import { ScopeOverlay } from '../engine/ScopeOverlay';
import { playHitSound, playShotSound } from '../engine/sound';
import { TrainingScene } from '../engine/TrainingScene';
import { t } from '../i18n';
import type { AimZone, ModuleId, ModuleResult, ScopeId, TrialSample, UserProfile } from '../types';
import {
  buildTrialConfig,
  getTrialCountForModule,
  ModuleTrialPlanItem,
  pickWeaponsForModule,
} from './moduleConfigs';

interface TestRunnerProps {
  moduleId: ModuleId;
  profile: UserProfile;
  moduleIndex: number;
  totalModules: number;
  onComplete: (result: ModuleResult) => void;
  onExit: () => void;
}

const WARMUP_SECONDS = 6;

export const TestRunner: React.FC<TestRunnerProps> = ({
  moduleId,
  profile,
  moduleIndex,
  totalModules,
  onComplete,
  onExit,
}) => {
  const dict = t();
  const totalTrials = getTrialCountForModule(moduleId);
  const round1Count = Math.floor(totalTrials / 2);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<TrainingScene | null>(null);

  const [isLocked, setIsLocked] = useState(false);
  const [phase, setPhase] = useState<'warmup' | 'live' | 'done'>('warmup');
  const [warmupLeft, setWarmupLeft] = useState(WARMUP_SECONDS);
  const [trialIdx, setTrialIdx] = useState(0);
  const [activeScope, setActiveScope] = useState<ScopeId>('general');
  const [activeWeaponName, setActiveWeaponName] = useState('');
  const [hitFlash, setHitFlash] = useState<'none' | 'body' | 'head'>('none');
  const [hintDir, setHintDir] = useState<'left' | 'right' | 'center'>('center');
  const [ammoDisplay, setAmmoDisplay] = useState<string>('');
  const [stagePrompt, setStagePrompt] = useState<string>('');
  const [stageBannerTone, setStageBannerTone] = useState<'head' | 'chest' | 'turn180'>('chest');
  const [adsLockHint, setAdsLockHint] = useState(false);
  const [rawInputNote, setRawInputNote] = useState(false);

  const stateRef = useRef({
    phase: 'warmup' as 'warmup' | 'live' | 'done',
    warmupTimer: WARMUP_SECONDS,
    trialIndex: 0,
    schedule: createStaircaseSchedule(1, 1.0, 1),
    currentK: 1.0,
    currentSlider: 45,
    activeScope: 'general' as ScopeId,
    isAds: false,
    isMouseDown: false,
    plan: null as ModuleTrialPlanItem | null,
    recoil: null as RecoilSimulator | null,
    // Per-trial telemetry
    trialStartMs: 0,
    shotsFired: 0,
    weightedHits: 0,
    headHits: 0,
    bodyHits: 0,
    crossedTarget: false,
    maxOvershootDeg: 0,
    lastHorizSign: 0,
    corrections: 0,
    trackFramesTotal: 0,
    trackFramesOnTarget: 0,
    sprayVertErrors: [] as number[],
    sprayHorizErrors: [] as number[],
    // Mixed-mode unscoped vs ADS split telemetry
    mixedAdsRecorded: false,
    mixedAdsTimeSec: 0,
    mixedAdsErrorDeg: 0,
    mixedOvershootDeg: 0,
    mixedCorrections: 0,
    mixedTargetsSpawned: 0,
    trialsRecorded: [] as TrialSample[],
    finished: false,
  });

  const weapons = useRef(pickWeaponsForModule(moduleId, profile));
  const hitFlashTimerRef = useRef<number | null>(null);
  const adsHintTimerRef = useRef<number | null>(null);
  const pendingHitTimersRef = useRef<Set<number>>(new Set());

  const clearPendingHitTimers = () => {
    for (const id of pendingHitTimersRef.current) {
      window.clearTimeout(id);
    }
    pendingHitTimersRef.current.clear();
  };

  const requestPointerLockRaw = () => {
    const el = sceneRef.current?.getDomElement();
    if (!el || document.pointerLockElement === el) return;
    try {
      const res = (
        el.requestPointerLock as unknown as (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void
      )({
        unadjustedMovement: true,
      });
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          setRawInputNote(true);
          el.requestPointerLock();
        });
      }
    } catch {
      setRawInputNote(true);
      el.requestPointerLock();
    }
  };

  const triggerHitFlash = (kind: 'body' | 'head') => {
    setHitFlash(kind);
    if (hitFlashTimerRef.current) window.clearTimeout(hitFlashTimerRef.current);
    hitFlashTimerRef.current = window.setTimeout(() => setHitFlash('none'), 110);
  };

  const triggerAdsLockHint = () => {
    setAdsLockHint(true);
    if (adsHintTimerRef.current) window.clearTimeout(adsHintTimerRef.current);
    adsHintTimerRef.current = window.setTimeout(() => setAdsLockHint(false), 950);
  };

  const finishModule = () => {
    const st = stateRef.current;
    if (st.finished) return;
    st.finished = true;
    st.phase = 'done';
    setPhase('done');
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    const trials = st.trialsRecorded;
    const scopesSet = new Set<ScopeId>(trials.map((tr) => tr.scopeId));
    const bestSliderByScope: ModuleResult['bestSliderByScope'] = {};

    for (const sc of scopesSet) {
      const subset = trials.filter((tr) => tr.scopeId === sc);
      const fit = fitFromTrials(subset);
      bestSliderByScope[sc] = { mean: fit.mean, std: fit.std, curvePoints: fit.curvePoints };
    }

    const verticalMultiplierEstimate =
      moduleId === 'reddot' || moduleId === 'spray' || moduleId === 'mixed'
        ? estimateVerticalMultiplier(trials, profile.selectedWeapons)
        : undefined;

    const avgAccuracy =
      trials.length > 0
        ? trials.reduce((s, tr) => s + tr.accuracy, 0) / trials.length
        : 0.7;
    const avgTimeSec =
      trials.length > 0
        ? trials.reduce((s, tr) => s + tr.timeSec, 0) / trials.length
        : 1.0;
    const avgOvershootDeg =
      trials.length > 0
        ? trials.reduce((s, tr) => s + tr.overshootDeg, 0) / trials.length
        : 0;
    const avgCorrections =
      trials.length > 0
        ? trials.reduce((s, tr) => s + tr.corrections, 0) / trials.length
        : 1.5;

    const result: ModuleResult = {
      moduleId,
      completedAt: new Date().toISOString(),
      trials,
      bestSliderByScope,
      verticalMultiplierEstimate,
      summary: {
        avgAccuracy,
        avgTimeSec,
        avgOvershootDeg,
        avgCorrections,
        tendency: analyzeTendency(trials),
      },
    };

    onComplete(result);
  };

  const startTrial = (idx: number, isWarmup: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const st = stateRef.current;

    if (!isWarmup && idx === round1Count) {
      const r1 = st.trialsRecorded.slice(0, round1Count);
      let bestK = 1.0;
      let bestScore = -1;
      for (const tr of r1) {
        const sc = scoreTrial(tr);
        if (sc > bestScore) {
          bestScore = sc;
          bestK = tr.k;
        }
      }
      const round2Count = totalTrials - round1Count;
      const r2Raw = createStaircaseSchedule(2, bestK, Math.ceil(round2Count / 5));
      st.schedule = [...st.schedule.slice(0, round1Count), ...r2Raw.slice(0, round2Count)];
    }

    const plan = buildTrialConfig(moduleId, idx, weapons.current, profile);
    st.plan = plan;
    st.isAds = false;
    st.isMouseDown = false;

    const initialScope: ScopeId = plan.requireAds ? 'general' : plan.scopeId;
    st.activeScope = initialScope;
    setActiveScope(initialScope);
    setActiveWeaponName(plan.weapon.nameZh);
    setStageBannerTone(plan.kind === 'turn180' ? 'turn180' : plan.aimZone);
    setAdsLockHint(false);
    clearPendingHitTimers();

    if (plan.kind === 'turn180') {
      const dirText = plan.yawOffsetDeg > 0 ? '向左' : '向右';
      setStagePrompt(`🔄 本阶段目标：凭肌肉记忆${dirText}一次大幅甩鼠标转身 180° 后点击左键`);
    } else if (plan.aimZone === 'head') {
      setStagePrompt('🎯 本阶段目标：右键开镜后瞄准【头部黄点】射击（打头 100% 权重 · 躯干 50% 权重）');
    } else if (plan.requireAds) {
      setStagePrompt('🎯 本阶段目标：先【右键开镜】，再瞄准并稳压【胸口红点】中心');
    } else {
      setStagePrompt('🎯 本阶段目标：快速将准星拉向【胸口红点】中心');
    }

    const k = isWarmup ? 1.0 : st.schedule[idx] ?? 1.0;
    const targetScopeForSlider = plan.adsScopeId ?? plan.scopeId;
    const baseSlider = getBaselineSlider(targetScopeForSlider, profile.dpi, profile);
    const sliderUsed = Math.max(5, Math.min(95, baseSlider + speedMultiplierToDeltaSlider(k)));

    st.currentK = k;
    st.currentSlider = sliderUsed;

    scene.setScope(initialScope, profile.perspective, profile.fov);
    scene.setAngles(0, 0);
    scene.clearTargets();

    if (!st.recoil) {
      st.recoil = new RecoilSimulator(plan.weapon, plan.attachments, plan.recoilScale);
    } else {
      st.recoil.setWeapon(plan.weapon, plan.attachments, plan.recoilScale);
    }

    if (plan.kind === 'turn180') {
      // Blind muscle-memory 180° turn: do not spawn a visible target
    } else if (plan.kind === 'mixed') {
      const firstHp = Math.max(4, Math.round((plan.sprayRounds ?? 30) * 0.3));
      scene.spawnTarget({
        id: 't0',
        distanceM: plan.distanceM,
        yawOffsetDeg: plan.yawOffsetDeg,
        hp: firstHp,
        aimZone: 'chest',
      });
      st.mixedTargetsSpawned = 1;
    } else if (plan.targetCount === 1) {
      const isStrafe =
        plan.kind === 'tracking' || (plan.kind === 'spray' && idx % 2 === 1);
      scene.spawnTarget({
        id: 't0',
        distanceM: plan.distanceM,
        yawOffsetDeg: plan.yawOffsetDeg,
        hp: plan.targetHp,
        strafeSpeed: plan.kind === 'tracking' ? 2.1 : isStrafe ? 1.55 : 0,
        strafeAmp: plan.kind === 'tracking' ? 2.2 : isStrafe ? 1.9 : 0,
        aimZone: plan.aimZone,
      });
    } else {
      scene.spawnTarget({
        id: 't0',
        distanceM: plan.distanceM,
        yawOffsetDeg: plan.yawOffsetDeg,
        hp: plan.targetHp,
        aimZone: plan.aimZone,
      });
      scene.spawnTarget({
        id: 't1',
        distanceM: plan.distanceM + 10,
        yawOffsetDeg: -plan.yawOffsetDeg * 0.9,
        hp: plan.targetHp,
        aimZone: plan.aimZone,
      });
    }

    st.trialStartMs = performance.now();
    st.shotsFired = 0;
    st.weightedHits = 0;
    st.headHits = 0;
    st.bodyHits = 0;
    st.crossedTarget = false;
    st.maxOvershootDeg = 0;
    st.lastHorizSign = 0;
    st.corrections = 0;
    st.trackFramesTotal = 0;
    st.trackFramesOnTarget = 0;
    st.sprayVertErrors = [];
    st.sprayHorizErrors = [];
    st.mixedAdsRecorded = false;
    st.mixedAdsTimeSec = 0;
    st.mixedAdsErrorDeg = 0;
    st.mixedOvershootDeg = 0;
    st.mixedCorrections = 0;

    if (plan.kind === 'spray' || plan.kind === 'mixed') {
      const totalRounds = plan.sprayRounds ?? st.recoil.getEffectiveMagSize();
      setAmmoDisplay(`弹匣：${totalRounds} / ${totalRounds} 发`);
    } else {
      setAmmoDisplay('');
    }
  };

  const completeCurrentTrial = (customOverride?: Partial<TrialSample>) => {
    const st = stateRef.current;
    if (!st.plan) return;

    if (st.phase === 'warmup') {
      startTrial(0, true);
      return;
    }

    const elapsedSec = Math.max(0.15, (performance.now() - st.trialStartMs) / 1000);
    let accuracy = 0;
    if (st.plan.kind === 'tracking') {
      accuracy = st.trackFramesTotal > 0 ? st.trackFramesOnTarget / st.trackFramesTotal : 0.5;
    } else {
      accuracy = st.shotsFired > 0 ? Math.min(1, st.weightedHits / st.shotsFired) : 0;
    }

    const overshootDeg = st.crossedTarget ? st.maxOvershootDeg : -Math.min(4, st.corrections * 0.7);
    const sprayVertErrorDeg =
      st.sprayVertErrors.length > 0
        ? st.sprayVertErrors.reduce((a, b) => a + b, 0) / st.sprayVertErrors.length
        : undefined;
    const sprayHorizErrorDeg =
      st.sprayHorizErrors.length > 0
        ? st.sprayHorizErrors.reduce((a, b) => a + Math.abs(b), 0) / st.sprayHorizErrors.length
        : undefined;

    if (st.plan.kind === 'mixed' && st.plan.adsScopeId) {
      // Unscoped turn segment: low weight (0.15) for general
      const genBase = getBaselineSlider('general', profile.dpi, profile);
      const genSlider = Math.max(5, Math.min(95, genBase + speedMultiplierToDeltaSlider(st.currentK)));
      st.trialsRecorded.push({
        moduleId,
        scopeId: 'general',
        k: st.currentK,
        sliderUsed: genSlider,
        accuracy: Math.max(0.2, 1 - st.mixedAdsErrorDeg / 25),
        overshootDeg: st.mixedOvershootDeg,
        corrections: st.mixedCorrections,
        timeSec: Math.max(0.2, st.mixedAdsTimeSec),
        weaponId: st.plan.weapon.id,
        sampleWeight: 0.15,
        aimZone: 'chest',
      });

      // ADS spray segment: high weight (0.85) for scoping
      st.trialsRecorded.push({
        moduleId,
        scopeId: st.plan.adsScopeId,
        k: st.currentK,
        sliderUsed: st.currentSlider,
        accuracy,
        overshootDeg,
        corrections: st.corrections,
        timeSec: Math.max(0.25, elapsedSec - st.mixedAdsTimeSec),
        sprayVertErrorDeg,
        sprayHorizErrorDeg,
        weaponId: st.plan.weapon.id,
        sampleWeight: 0.85,
        aimZone: 'chest',
        headHits: st.headHits,
        bodyHits: st.bodyHits,
      });
    } else {
      const sample: TrialSample = {
        moduleId,
        scopeId: st.plan.scopeId,
        k: st.currentK,
        sliderUsed: st.currentSlider,
        accuracy,
        overshootDeg,
        corrections: st.corrections,
        timeSec: elapsedSec,
        sprayVertErrorDeg,
        sprayHorizErrorDeg,
        weaponId: st.plan.weapon.id,
        sampleWeight: 1.0,
        aimZone: st.plan.aimZone,
        headHits: st.headHits,
        bodyHits: st.bodyHits,
        ...customOverride,
      };
      st.trialsRecorded.push(sample);
    }

    const nextIdx = st.trialIndex + 1;
    st.trialIndex = nextIdx;
    setTrialIdx(nextIdx);

    if (nextIdx >= totalTrials) {
      finishModule();
    } else {
      startTrial(nextIdx, false);
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;
    const scene = new TrainingScene(containerRef.current);
    sceneRef.current = scene;
    startTrial(0, true);

    const onLockChange = () => {
      const locked = document.pointerLockElement === scene.getDomElement();
      setIsLocked(locked);
      if (!locked) {
        stateRef.current.isMouseDown = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== scene.getDomElement()) return;
      const st = stateRef.current;
      if (st.phase === 'done' || !st.plan) return;

      let sliderForActive = st.currentSlider;
      if (st.plan.requireAds && !st.isAds) {
        const genBase = getBaselineSlider('general', profile.dpi, profile);
        sliderForActive = Math.max(5, Math.min(95, genBase + speedMultiplierToDeltaSlider(st.currentK)));
      }

      const dpc = degreesPerCount(
        sliderForActive,
        st.activeScope,
        profile.perspective,
        profile.fov
      );

      const deltaYawDeg = -e.movementX * dpc;
      const deltaPitchDeg = -e.movementY * dpc * 1.0;
      scene.applyDeltaDegrees(deltaYawDeg, deltaPitchDeg);

      const target = scene.getTargets()[0];
      if (target) {
        const err = scene.getCrosshairErrorToTarget(target, st.plan.aimZone);
        const curSign = Math.sign(err.horizDeg);
        if (
          st.lastHorizSign !== 0 &&
          curSign !== 0 &&
          curSign !== st.lastHorizSign &&
          Math.abs(err.horizDeg) > 0.4
        ) {
          st.corrections += 1;
          st.crossedTarget = true;
        }
        if (st.crossedTarget) {
          st.maxOvershootDeg = Math.max(st.maxOvershootDeg, Math.abs(err.horizDeg));
        }
        if (Math.abs(err.horizDeg) > 0.5) {
          st.lastHorizSign = curSign;
        }
      }
    };

    const fireOnce = (nowMs: number) => {
      const st = stateRef.current;
      if (!st.plan || !st.recoil) return;

      // Hard-lock firing when ADS is required but not scoped in
      if (st.plan.requireAds && !st.isAds) {
        triggerAdsLockHint();
        return;
      }

      if (!st.recoil.canFire(nowMs)) return;

      // 180-degree blind muscle memory turn trial: back-calculate ideal slider from 180 / actualTurnDeg
      if (st.plan.kind === 'turn180') {
        playShotSound(1.0);
        scene.spawnTracer();
        st.shotsFired += 1;
        const expectedSign = Math.sign(st.plan.yawOffsetDeg) || 1;
        const signedTurnDeg = (scene.yawRad * 180) / Math.PI;
        const dirAlignedDeg = signedTurnDeg * expectedSign;

        if (dirAlignedDeg > 45 && dirAlignedDeg < 340) {
          const idealK = 180 / dirAlignedDeg;
          const inferredSlider = Math.max(
            5,
            Math.min(95, st.currentSlider + speedMultiplierToDeltaSlider(idealK))
          );
          const diff = dirAlignedDeg - 180;
          completeCurrentTrial({
            sliderUsed: inferredSlider,
            accuracy: Math.max(0.55, 1 - Math.abs(diff) / 180),
            overshootDeg: 0,
            corrections: 0,
            sampleWeight: 1.0,
          });
        } else {
          completeCurrentTrial({
            accuracy: 0.2,
            overshootDeg: dirAlignedDeg - 180,
            corrections: 3,
            sampleWeight: 0.2,
          });
        }
        return;
      }

      const maxRounds = st.plan.sprayRounds ?? st.recoil.getEffectiveMagSize();
      if ((st.plan.kind === 'spray' || st.plan.kind === 'mixed') && st.shotsFired >= maxRounds) {
        completeCurrentTrial();
        return;
      }

      const { kickPitchDeg, kickYawDeg } = st.recoil.fire(nowMs);
      playShotSound(st.plan.weapon.category === 'sr' ? 0.65 : 1.0);
      st.shotsFired += 1;

      const hitRes = scene.raycastCenter();
      scene.spawnTracer(hitRes.hitPoint);

      if (st.plan.kind === 'spray' || st.plan.kind === 'mixed') {
        const target = scene.getTargets()[0];
        if (target) {
          const err = scene.getCrosshairErrorToTarget(target, st.plan.aimZone);
          st.sprayVertErrors.push(err.vertDeg);
          st.sprayHorizErrors.push(err.horizDeg);
        }
        const rem = Math.max(0, maxRounds - st.shotsFired);
        setAmmoDisplay(`弹匣：${rem} / ${maxRounds} 发`);
      }

      scene.applyDeltaDegrees(kickYawDeg, kickPitchDeg);

      if (hitRes.hit && hitRes.target) {
        const applyHit = () => {
          const isHead = hitRes.isHead;
          if (st.plan?.aimZone === 'head') {
            st.weightedHits += isHead ? 1.0 : 0.5;
          } else {
            st.weightedHits += 1.0;
          }
          if (isHead) st.headHits += 1;
          else st.bodyHits += 1;

          playHitSound(isHead);
          triggerHitFlash(isHead ? 'head' : 'body');

          if (st.plan?.kind === 'mixed') {
            hitRes.target!.hp -= isHead ? 2 : 1;
            if (hitRes.target!.hp <= 0 && st.mixedTargetsSpawned < 3) {
              scene.removeTarget(hitRes.target!.id);
              st.mixedTargetsSpawned += 1;
              const nextHp =
                st.mixedTargetsSpawned === 2
                  ? Math.max(4, Math.round(maxRounds * 0.3))
                  : 999;
              const sign = st.mixedTargetsSpawned % 2 === 0 ? 1 : -1;
              scene.spawnTarget({
                id: `t${st.mixedTargetsSpawned - 1}`,
                distanceM: st.plan.distanceM + st.mixedTargetsSpawned * 4,
                yawOffsetDeg: sign * (14 + st.mixedTargetsSpawned * 3),
                hp: nextHp,
                aimZone: 'chest',
              });
            }
          } else if (st.plan?.kind !== 'spray' && st.plan?.kind !== 'tracking') {
            const dmg = isHead ? 2 : 1;
            hitRes.target!.hp -= dmg;
            if (hitRes.target!.hp <= 0) {
              scene.removeTarget(hitRes.target!.id);
              if (scene.getTargets().length === 0) {
                completeCurrentTrial();
              }
            }
          }
        };

        if (st.plan.kind === 'sniper') {
          const firedTrialIdx = st.trialIndex;
          const firedPhase = st.phase;
          const delayMs = Math.min(380, (hitRes.target.distanceM / st.plan.weapon.bulletSpeedMs) * 1000);
          const timerId = window.setTimeout(() => {
            pendingHitTimersRef.current.delete(timerId);
            const cur = stateRef.current;
            if (cur.finished || cur.trialIndex !== firedTrialIdx || cur.phase !== firedPhase) {
              return;
            }
            applyHit();
          }, delayMs);
          pendingHitTimersRef.current.add(timerId);
        } else {
          applyHit();
        }
      }

      if ((st.plan.kind === 'spray' || st.plan.kind === 'mixed') && st.shotsFired >= maxRounds) {
        completeCurrentTrial();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (document.pointerLockElement !== scene.getDomElement()) {
        requestPointerLockRaw();
        return;
      }
      const st = stateRef.current;
      if (e.button === 0) {
        st.isMouseDown = true;
        fireOnce(performance.now());
      } else if (e.button === 2 && st.plan?.requireAds) {
        st.isAds = !st.isAds;
        const adsTargetScope = st.plan.adsScopeId ?? st.plan.scopeId;
        const nextScope: ScopeId = st.isAds ? adsTargetScope : 'general';
        st.activeScope = nextScope;
        setActiveScope(nextScope);
        scene.setScope(nextScope, profile.perspective, profile.fov);

        if (st.isAds) {
          setAdsLockHint(false);
          if (st.plan.kind === 'mixed' && !st.mixedAdsRecorded) {
            st.mixedAdsRecorded = true;
            st.mixedAdsTimeSec = (performance.now() - st.trialStartMs) / 1000;
            const t0 = scene.getTargets()[0];
            st.mixedAdsErrorDeg = t0
              ? Math.abs(scene.getCrosshairErrorToTarget(t0, 'chest').totalDeg)
              : 4;
            st.mixedOvershootDeg = st.crossedTarget
              ? st.maxOvershootDeg
              : -Math.min(4, st.corrections * 0.7);
            st.mixedCorrections = st.corrections;
            // Reset micro-corrections for the ADS spray phase
            st.crossedTarget = false;
            st.maxOvershootDeg = 0;
            st.corrections = 0;
            st.lastHorizSign = 0;
          }
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        stateRef.current.isMouseDown = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && stateRef.current.phase === 'warmup') {
        e.preventDefault();
        stateRef.current.phase = 'live';
        stateRef.current.trialIndex = 0;
        setPhase('live');
        setTrialIdx(0);
        startTrial(0, false);
      }
    };

    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);

    let rafId = 0;
    let lastTime = performance.now();
    const startEpoch = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (document.pointerLockElement === scene.getDomElement() && st.phase !== 'done') {
        if (st.phase === 'warmup') {
          st.warmupTimer -= dt;
          setWarmupLeft(Math.max(0, Math.ceil(st.warmupTimer)));
          if (st.warmupTimer <= 0) {
            st.phase = 'live';
            st.trialIndex = 0;
            setPhase('live');
            setTrialIdx(0);
            startTrial(0, false);
          }
        }

        // Full-auto continuous firing (only when ADS check passes)
        if (
          st.isMouseDown &&
          st.plan &&
          (!st.plan.requireAds || st.isAds) &&
          (st.plan.weapon.fireMode === 'auto' || st.plan.kind === 'spray' || st.plan.kind === 'mixed')
        ) {
          fireOnce(now);
        }

        if (st.recoil) {
          const isFiringNow = st.isMouseDown && (!st.plan?.requireAds || st.isAds);
          const { recoverPitchDeg, recoverYawDeg } = st.recoil.recover(dt, isFiringNow);
          if (recoverPitchDeg !== 0 || recoverYawDeg !== 0) {
            scene.applyDeltaDegrees(-recoverYawDeg, -recoverPitchDeg);
          }
        }

        if (st.plan?.kind === 'tracking' && st.phase === 'live') {
          const target = scene.getTargets()[0];
          if (target) {
            st.trackFramesTotal += 1;
            const hit = scene.raycastCenter();
            if (hit.hit) st.trackFramesOnTarget += 1;
          }
          if ((now - st.trialStartMs) / 1000 >= (st.plan.durationSec ?? 2.8)) {
            completeCurrentTrial();
          }
        }

        const t0 = scene.getTargets()[0];
        if (t0 && st.plan?.kind !== 'turn180') {
          const err = scene.getCrosshairErrorToTarget(t0, st.plan?.aimZone);
          if (err.horizDeg > 20) setHintDir('left');
          else if (err.horizDeg < -20) setHintDir('right');
          else setHintDir('center');
        } else {
          setHintDir('center');
        }
      }

      scene.update(dt, (now - startEpoch) / 1000);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      clearPendingHitTimers();
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      if (document.pointerLockElement) document.exitPointerLock();
      scene.dispose();
    };
  }, [moduleId]);

  const moduleMeta = dict.modules.items[moduleId];
  const scopeMeta = getScopeData(activeScope);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#0b0e13' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      <ScopeOverlay scopeId={activeScope} hitFlash={hitFlash} />

      {/* Top Tactical HUD */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 20,
          right: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <div
          style={{
            background: 'rgba(13, 16, 21, 0.78)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 10,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <span className={phase === 'warmup' ? 'badge badge-amber' : 'badge badge-green'}>
            {phase === 'warmup' ? `${dict.test.warmupTag} (${warmupLeft}s)` : dict.test.liveTag}
          </span>
          <strong style={{ fontSize: 15 }}>{moduleMeta.title}</strong>
          <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
            模块 {moduleIndex + 1}/{totalModules}
          </span>
        </div>

        <div
          style={{
            background: 'rgba(13, 16, 21, 0.78)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 10,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            fontSize: 13,
          }}
        >
          <span>
            枪械：<strong style={{ color: 'var(--accent)' }}>{activeWeaponName}</strong>
          </span>
          <span>
            倍镜：<strong>{scopeMeta.shortNameZh}</strong>
          </span>
          {phase === 'live' && (
            <span className="mono">
              {dict.test.trialProgress}：{trialIdx + 1} / {totalTrials}
            </span>
          )}
          {ammoDisplay && (
            <span className="mono" style={{ color: '#fde047', fontWeight: 700 }}>
              {ammoDisplay}
            </span>
          )}
        </div>
      </div>

      {/* Stage Target Instruction Banner */}
      {isLocked && stagePrompt && (
        <div
          style={{
            position: 'absolute',
            top: 68,
            left: '50%',
            transform: 'translateX(-50%)',
            background:
              stageBannerTone === 'turn180'
                ? 'rgba(14, 165, 233, 0.22)'
                : stageBannerTone === 'head'
                  ? 'rgba(234, 179, 8, 0.2)'
                  : 'rgba(239, 68, 68, 0.18)',
            border:
              stageBannerTone === 'turn180'
                ? '1px solid rgba(56, 189, 248, 0.72)'
                : stageBannerTone === 'head'
                  ? '1px solid rgba(250, 204, 21, 0.7)'
                  : '1px solid rgba(248, 113, 113, 0.65)',
            color: '#f8fafc',
            padding: '6px 18px',
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 600,
            pointerEvents: 'none',
            zIndex: 10,
            whiteSpace: 'nowrap',
          }}
        >
          {stagePrompt}
        </div>
      )}

      {/* ADS Locked Warning under crosshair */}
      {isLocked && adsLockHint && (
        <div
          style={{
            position: 'absolute',
            top: '58%',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(220, 38, 38, 0.85)',
            color: '#fff',
            padding: '6px 14px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 700,
            pointerEvents: 'none',
            zIndex: 15,
          }}
        >
          ⚠️ 请先【右键开镜】再射击
        </div>
      )}

      {/* Off-screen target direction arrow */}
      {isLocked && hintDir !== 'center' && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: hintDir === 'left' ? 32 : undefined,
            right: hintDir === 'right' ? 32 : undefined,
            transform: 'translateY(-50%)',
            background: 'rgba(242, 169, 0, 0.22)',
            border: '1px solid var(--accent)',
            color: '#fde68a',
            padding: '8px 14px',
            borderRadius: 8,
            fontWeight: 700,
            fontSize: 14,
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          {hintDir === 'left' ? '◀ 目标在左侧' : '目标在右侧 ▶'}
        </div>
      )}

      {/* Bottom control hint */}
      <div
        style={{
          position: 'absolute',
          bottom: 18,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(13, 16, 21, 0.75)',
          padding: '7px 16px',
          borderRadius: 999,
          fontSize: 12,
          color: 'var(--text-secondary)',
          pointerEvents: 'none',
          zIndex: 10,
          display: 'flex',
          gap: 16,
        }}
      >
        {moduleId === 'mixed' && (
          <span style={{ color: '#fde047' }}>转身发现目标 → 右键开红点（未开镜禁射）→ 打空整梭子转火压枪</span>
        )}
        {(moduleId === 'reddot' || moduleId === 'spray') && (
          <span style={{ color: '#fde047' }}>右键开镜 → 按住左键持续扫射并向下压住胸口红点</span>
        )}
        {moduleId === 'sniper' && (
          <span style={{ color: '#fde047' }}>右键开镜 → 瞄准头部黄点单点狙击</span>
        )}
        {moduleId === 'tracking' && (
          <span style={{ color: '#fde047' }}>腰射状态下将准星尽量保持在移动靶红心上</span>
        )}
        {phase === 'warmup' && <span>{dict.test.skipWarmup}</span>}
        <span>{dict.test.escHint}</span>
      </div>

      {/* Pause / Click-to-lock overlay */}
      {!isLocked && phase !== 'done' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(10, 13, 18, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            zIndex: 20,
          }}
        >
          <h2 style={{ fontSize: 24, color: 'var(--accent)' }}>{moduleMeta.title}</h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 460, textAlign: 'center', lineHeight: 1.6 }}>
            {moduleMeta.desc}
          </p>
          {rawInputNote && (
            <p style={{ color: '#fde68a', fontSize: 12 }}>
              注：当前环境不支持原始鼠标输入标志，已使用标准指针锁定。
            </p>
          )}
          <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
            <button
              className="btn btn-primary"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                requestPointerLockRaw();
              }}
            >
              {dict.test.clickToLock}
            </button>
            <button className="btn btn-secondary" onClick={onExit}>
              返回菜单
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
