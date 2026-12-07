import proPriorRaw from '../data/pro_settings.json';
import { getWeaponById } from '../tests/moduleConfigs';
import type {
  ModuleId,
  ModuleResult,
  RecommendationReport,
  ScopeId,
  ScopeRecommendation,
  TrialSample,
  UserProfile,
  WeaponAttachmentAdvice,
} from '../types';
import { estimateVerticalMultiplier } from './fit';
import {
  SCOPES,
  clampSlider,
  degreesPerCount,
  equivalentSliderAtDpi,
  sliderToCm360,
} from './sensitivity';

interface ProPriorData {
  referenceDpi: number;
  scopes: Record<ScopeId, { mean: number; std: number }>;
  verticalMultiplier: { mean: number; std: number };
  scopeOffsetsFromGeneral: Record<ScopeId, number>;
}

const PRO_PRIOR = proPriorRaw as ProPriorData;
const ADS_SCOPE_IDS = new Set<ScopeId>([
  'scoping',
  'scope2x',
  'scope3x',
  'scope4x',
  'scope6x',
  'scope8x',
  'scope15x',
]);

export function bayesianMerge(
  priorMean: number,
  priorStd: number,
  measMean: number,
  measStd: number
): { mean: number; std: number } {
  const precPrior = 1 / (priorStd * priorStd);
  const precMeas = 1 / (measStd * measStd);
  const postVar = 1 / (precPrior + precMeas);
  const postMean = postVar * (priorMean * precPrior + measMean * precMeas);
  return { mean: postMean, std: Math.sqrt(postVar) };
}

export function getBaselineSlider(
  scopeId: ScopeId,
  dpi: number,
  profile?: UserProfile
): number {
  if (profile?.currentSens?.enabled) {
    const custom = profile.currentSens.scopes?.[scopeId];
    if (typeof custom === 'number' && Number.isFinite(custom) && custom >= 1 && custom <= 100) {
      return clampSlider(custom);
    }
  }
  const prior = PRO_PRIOR.scopes[scopeId];
  return clampSlider(equivalentSliderAtDpi(prior.mean, dpi));
}

function buildWeaponAttachmentAdvice(
  profile: UserProfile,
  allTrials: TrialSample[]
): WeaponAttachmentAdvice[] {
  const advice: WeaponAttachmentAdvice[] = [];
  for (const wid of profile.selectedWeapons) {
    const weapon = getWeaponById(wid);
    const nameZh = weapon?.nameZh ?? wid;
    const wTrials = allTrials.filter(
      (t) => t.weaponId === wid && typeof t.sprayVertErrorDeg === 'number'
    );

    if (wTrials.length === 0) {
      const hasAnySlot =
        weapon &&
        Object.values(weapon.supportedAttachments).some((arr) => arr.length > 1);
      if (!hasAnySlot) {
        advice.push({
          weaponId: wid,
          weaponNameZh: nameZh,
          recommendedText: '原厂自带满配（无需额外配件）',
          reason: '该枪自带固定配置，建议直接沿用本方案推荐的高/低倍镜灵敏度。',
        });
        continue;
      }
      const sniperTrials = allTrials.filter((t) => t.weaponId === wid);
      if (sniperTrials.length === 0) continue;
      if (weapon.category === 'dmr') {
        advice.push({
          weaponId: wid,
          weaponNameZh: nameZh,
          recommendedText: '枪口补偿器 + 轻型握把/托腮板 + 扩容弹匣',
          reason: '连狙以高倍单点与快速回正为核心，轻型握把与托腮板可显著降低首射跳动并加快回正速度。',
        });
      } else if (weapon.category === 'sr') {
        advice.push({
          weaponId: wid,
          weaponNameZh: nameZh,
          recommendedText: '消音器/枪口补偿器 + 托腮板',
          reason: '栓狙侧重单发精准爆头与隐蔽性，托腮板有助于稳定开镜呼吸晃动与切枪微调。',
        });
      } else {
        advice.push({
          weaponId: wid,
          weaponNameZh: nameZh,
          recommendedText: '枪口补偿器 + 扩容弹匣（有枪托位配战术/重型枪托）',
          reason: '点射/连发主力枪优先保证首射稳定与弹匣续航。',
        });
      }
      continue;
    }

    const avgVert =
      wTrials.reduce((s, t) => s + (t.sprayVertErrorDeg ?? 0), 0) / wTrials.length;
    const avgHoriz =
      wTrials.reduce((s, t) => s + Math.abs(t.sprayHorizErrorDeg ?? 0), 0) / wTrials.length;

    if (avgVert > 0.6) {
      advice.push({
        weaponId: wid,
        weaponNameZh: nameZh,
        recommendedText: '枪口补偿器 + 垂直握把 + 扩容弹匣',
        reason: `实测平均向上飘移 +${avgVert.toFixed(2)}°，建议优先堆叠垂直减免配件稳住前中段压枪。`,
      });
    } else if (avgHoriz > 0.55) {
      advice.push({
        weaponId: wid,
        weaponNameZh: nameZh,
        recommendedText: '枪口补偿器/制退器 + 半截式握把（或斜向握把）',
        reason: `实测中后段水平晃动均值 ${avgHoriz.toFixed(2)}°，半截式/斜向握把可有效收窄左右横跳并降低开火视角摇晃。`,
      });
    } else {
      advice.push({
        weaponId: wid,
        weaponNameZh: nameZh,
        recommendedText: '枪口制退器/补偿器 + 半截或拇指握把 + 快速扩容',
        reason: `垂直与水平残余误差均控制良好（纵 ${avgVert.toFixed(2)}° / 横 ${avgHoriz.toFixed(2)}°），可兼顾开镜速度与连射稳定。`,
      });
    }
  }
  return advice;
}

export function computeRecommendation(
  profile: UserProfile,
  moduleResults: Partial<Record<ModuleId | 'scope4x', ModuleResult>>
): RecommendationReport {
  const measuredByScope = new Map<
    ScopeId,
    Array<{ mean: number; std: number; curvePoints?: Array<{ slider: number; score: number }> }>
  >();

  const allSprayTrials: TrialSample[] = [];
  const allTrials: TrialSample[] = [];

  for (const res of Object.values(moduleResults)) {
    if (!res) continue;
    for (const [scopeKey, est] of Object.entries(res.bestSliderByScope)) {
      if (!est) continue;
      const scopeId = scopeKey as ScopeId;
      const list = measuredByScope.get(scopeId) ?? [];
      list.push(est);
      measuredByScope.set(scopeId, list);
    }
    for (const tr of res.trials ?? []) {
      allTrials.push(tr);
      if (typeof tr.sprayVertErrorDeg === 'number') {
        allSprayTrials.push(tr);
      }
    }
  }

  // First pass: posterior for all measured scopes (relaxed pro prior std * 1.8)
  const posteriorMean = new Map<ScopeId, number>();
  const posteriorStd = new Map<ScopeId, number>();

  for (const scope of SCOPES) {
    const priorMeanAtDpi = getBaselineSlider(scope.id, profile.dpi, profile);
    const priorStd = PRO_PRIOR.scopes[scope.id].std * 1.8;
    const measurements = measuredByScope.get(scope.id);

    if (measurements && measurements.length > 0) {
      let curMean = priorMeanAtDpi;
      let curStd = priorStd;
      for (const m of measurements) {
        const merged = bayesianMerge(curMean, curStd, m.mean, m.std);
        curMean = merged.mean;
        curStd = merged.std;
      }
      posteriorMean.set(scope.id, curMean);
      posteriorStd.set(scope.id, curStd);
    }
  }

  // Compute user's shift with domain isolation:
  // ADS scopes are derived ONLY from measured ADS scopes (when available), never polluted by hipfire/free-look (0.15 weight).
  let adsShiftSum = 0;
  let adsShiftWeight = 0;
  let generalShiftSum = 0;
  let generalShiftWeight = 0;

  for (const [scopeId, postM] of posteriorMean.entries()) {
    const baselineAtDpi = getBaselineSlider(scopeId, profile.dpi, profile);
    const postS = posteriorStd.get(scopeId) ?? 6;
    const precW = 1 / (postS * postS);
    if (ADS_SCOPE_IDS.has(scopeId)) {
      const domainW = 0.85;
      adsShiftSum += (postM - baselineAtDpi) * precW * domainW;
      adsShiftWeight += precW * domainW;
    } else {
      const domainW = 0.15;
      generalShiftSum += (postM - baselineAtDpi) * precW * domainW;
      generalShiftWeight += precW * domainW;
    }
  }

  const adsGlobalShift =
    adsShiftWeight > 0
      ? adsShiftSum / adsShiftWeight
      : generalShiftWeight > 0
        ? generalShiftSum / generalShiftWeight
        : 0;
  const nonAdsGlobalShift =
    generalShiftWeight > 0
      ? generalShiftSum / generalShiftWeight
      : adsGlobalShift;

  // Second pass: assemble final horizontal recommendations
  const scopesOut = {} as Record<ScopeId, ScopeRecommendation>;
  const recommendedHorizontalSliders: Partial<Record<ScopeId, number>> = {};

  for (const scope of SCOPES) {
    const isMeasured = posteriorMean.has(scope.id);
    const baselineAtDpi = getBaselineSlider(scope.id, profile.dpi, profile);
    const shift = ADS_SCOPE_IDS.has(scope.id) ? adsGlobalShift : nonAdsGlobalShift;
    const rawSlider = isMeasured ? posteriorMean.get(scope.id)! : baselineAtDpi + shift;

    const slider = clampSlider(rawSlider);
    recommendedHorizontalSliders[scope.id] = slider;

    const cm360 = Number(
      sliderToCm360(slider, profile.dpi, scope.id, profile.perspective, profile.fov).toFixed(1)
    );
    const std = posteriorStd.get(scope.id) ?? PRO_PRIOR.scopes[scope.id].std * 1.8;
    const confidence = isMeasured
      ? Number(Math.max(0.55, Math.min(0.96, 1 - std / 14)).toFixed(2))
      : Number(
          Math.max(
            0.45,
            Math.min(0.75, 0.55 + (adsShiftWeight > 0 || generalShiftWeight > 0 ? 0.15 : 0))
          ).toFixed(2)
        );

    const measurements = measuredByScope.get(scope.id);
    const curvePoints = measurements?.flatMap((m) => m.curvePoints ?? []);

    scopesOut[scope.id] = {
      scopeId: scope.id,
      slider,
      cm360,
      source: isMeasured ? 'measured' : 'derived',
      confidence,
      curvePoints: curvePoints && curvePoints.length > 0 ? curvePoints : undefined,
    };
  }

  // Decoupled vertical sensitivity multiplier (Plan B: tests always run at 1.0 vertical baseline,
  // so estimation is anchored at 1.0 and purely reflects measured spray residuals; user's old verticalMultiplier
  // is used only for comparisonWithCurrent display)
  const testBaseVertMult = 1.0;

  let vertMean = PRO_PRIOR.verticalMultiplier.mean;
  let vertStd = PRO_PRIOR.verticalMultiplier.std * 2.0; // relaxed to 0.20

  if (allSprayTrials.length > 0) {
    const decoupledEst = estimateVerticalMultiplier(
      allSprayTrials,
      profile.selectedWeapons,
      recommendedHorizontalSliders,
      testBaseVertMult
    );
    const merged = bayesianMerge(vertMean, vertStd, decoupledEst.mean, decoupledEst.std);
    vertMean = merged.mean;
  } else {
    for (const res of Object.values(moduleResults)) {
      if (res?.verticalMultiplierEstimate) {
        const merged = bayesianMerge(
          vertMean,
          vertStd,
          res.verticalMultiplierEstimate.mean,
          res.verticalMultiplierEstimate.std
        );
        vertMean = merged.mean;
        vertStd = merged.std;
      }
    }
  }

  const verticalMultiplier = Number(Math.max(0.5, Math.min(2.0, vertMean)).toFixed(2));

  const scoreForModule = (id: ModuleId, fallbackId?: 'scope4x'): number => {
    const m = moduleResults[id] ?? (fallbackId ? moduleResults[fallbackId] : undefined);
    if (!m) return 60;
    const acc = m.summary.avgAccuracy * 100;
    const penalty = Math.min(25, Math.abs(m.summary.avgOvershootDeg) * 3.5);
    return Math.round(Math.max(20, Math.min(100, acc - penalty + 15)));
  };

  const notes: string[] = [];
  if (adsGlobalShift > 2.5) {
    notes.push('你的开镜整体操作偏向中高灵敏度（手腕流特征），建议优先关注高倍镜开镜微调稳定性。');
  } else if (adsGlobalShift < -2.5) {
    notes.push('你的开镜整体操作偏向中低灵敏度（手臂流特征），跟枪定位更稳，大角度转身时注意留足鼠标垫空间。');
  } else {
    notes.push('你的开镜灵敏度处于主流平衡区间，兼顾转身速度与压枪微调精度。');
  }

  if (verticalMultiplier >= 1.12) {
    notes.push(`压枪测试显示下拉幅度偏保守，已将垂直灵敏度倍率提高至 ${verticalMultiplier} 以减轻后段压枪负担。`);
  } else if (verticalMultiplier <= 0.96) {
    notes.push(`压枪测试显示下拉偏猛，已将垂直灵敏度倍率回调至 ${verticalMultiplier} 以避免压过头。`);
  }

  let comparisonWithCurrent: RecommendationReport['comparisonWithCurrent'];
  if (profile.currentSens?.enabled) {
    const oldRedDot = profile.currentSens.scopes?.scoping ?? scopesOut.scoping.slider;
    const oldVert = profile.currentSens.verticalMultiplier || 1.0;
    const oldEff =
      degreesPerCount(oldRedDot, 'scoping', profile.perspective, profile.fov) * oldVert;
    const newEff =
      degreesPerCount(scopesOut.scoping.slider, 'scoping', profile.perspective, profile.fov) *
      verticalMultiplier;
    const diffPct = oldEff > 0 ? (((newEff - oldEff) / oldEff) * 100).toFixed(1) : '0.0';
    comparisonWithCurrent = {
      oldEffectiveVertSpeed: Number(oldEff.toFixed(5)),
      newEffectiveVertSpeed: Number(newEff.toFixed(5)),
      summaryText: `旧红点 ${oldRedDot} × 垂直 ${oldVert.toFixed(2)} → 新红点 ${scopesOut.scoping.slider} × 垂直 ${verticalMultiplier.toFixed(2)}（等效垂直压枪速度变化 ${Number(diffPct) >= 0 ? '+' : ''}${diffPct}%），已消除水平与垂直互相抵消的问题。`,
    };
  }

  const weaponAttachmentAdvice = buildWeaponAttachmentAdvice(profile, allTrials);

  return {
    id: `rep_${Date.now()}`,
    createdAt: new Date().toISOString(),
    profile: { ...profile },
    scopes: scopesOut,
    verticalMultiplier,
    moduleResults,
    radarScores: {
      flick: scoreForModule('flick'),
      tracking: scoreForModule('tracking'),
      spray: scoreForModule('reddot'),
      midRange: scoreForModule('spray'),
      sniper: scoreForModule('sniper', 'scope4x'),
      transition: scoreForModule('mixed'),
    },
    notes,
    weaponAttachmentAdvice: weaponAttachmentAdvice.length > 0 ? weaponAttachmentAdvice : undefined,
    comparisonWithCurrent,
  };
}
