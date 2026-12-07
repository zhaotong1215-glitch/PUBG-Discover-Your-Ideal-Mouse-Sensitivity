export type Perspective = 'TPP' | 'FPP';

export type ScopeId =
  | 'general'
  | 'targeting'
  | 'scoping'
  | 'scope2x'
  | 'scope3x'
  | 'scope4x'
  | 'scope6x'
  | 'scope8x'
  | 'scope15x';

export type ModuleId = 'flick' | 'tracking' | 'reddot' | 'spray' | 'sniper' | 'mixed';

export type WeaponCategory = 'smg' | 'ar' | 'dmr' | 'sr';

export type AttachmentSlot = 'muzzle' | 'grip' | 'mag' | 'stock';

export type AimZone = 'head' | 'chest';

export interface AttachmentData {
  id: string;
  slot: AttachmentSlot;
  nameZh: string;
  vertRecoilMult: number;
  horizRecoilMult: number;
  firstShotMult?: number;
  recoveryMult?: number;
  isExtendedMag?: boolean;
}

export interface WeaponLoadout {
  muzzle: string;
  grip: string;
  mag: string;
  stock: string;
}

export interface WeaponRecoilStages {
  /** 第 2~10 发：初段平稳爬升 */
  stage2VertMult: number;
  stage2HorizMult: number;
  stage2FlipProb: number;
  /** 第 11~25 发：中段垂直加剧 + 水平抖动增强 */
  stage3VertMult: number;
  stage3HorizMult: number;
  stage3FlipProb: number;
  /** 第 26~40+ 发：扩容后段高幅爬升与水平横摆 */
  stage4VertMult: number;
  stage4HorizMult: number;
  stage4FlipProb: number;
}

export interface WeaponData {
  id: string;
  nameZh: string;
  nameEn: string;
  category: WeaponCategory;
  fireMode: 'auto' | 'burst' | 'single';
  fireIntervalMs: number;
  bulletSpeedMs: number;
  magSize: number;
  extendedMagSize: number;
  verticalRecoilDeg: number;
  horizontalRecoilDeg: number;
  firstShotMultiplier: number;
  recoilRecoveryRate: number;
  supportedAttachments: Record<AttachmentSlot, string[]>;
  recoilStages: WeaponRecoilStages;
}

export interface ScopeData {
  id: ScopeId;
  iniKey: string;
  nameZh: string;
  shortNameZh: string;
  magnification: number;
  fixedHfovDeg: number | null;
  reticle: 'hipfire' | 'reddot' | '2x' | '3x' | '4x' | '6x' | '8x';
}

export interface CurrentSensConfig {
  enabled: boolean;
  scopes: Partial<Record<ScopeId, number>>;
  verticalMultiplier: number;
}

export interface UserProfile {
  dpi: number;
  perspective: Perspective;
  fov: number;
  selectedWeapons: string[];
  selectedModules: ModuleId[];
  weaponLoadouts?: Record<string, WeaponLoadout>;
  currentSens?: CurrentSensConfig;
}

export interface TrialSample {
  moduleId: ModuleId;
  scopeId: ScopeId;
  /** Multiplier k applied to baseline speed (in linear speed space) */
  k: number;
  /** Effective slider value used during this trial */
  sliderUsed: number;
  /** Hit accuracy 0..1 */
  accuracy: number;
  /** Overshoot magnitude in degrees (signed: >0 overshoot, <0 undershoot) */
  overshootDeg: number;
  /** Number of micro-correction direction reversals */
  corrections: number;
  /** Time to first hit or completion in seconds */
  timeSec: number;
  /** Average vertical residual error during spray (degrees, >0 means under-pulled / gun rose) */
  sprayVertErrorDeg?: number;
  /** Average horizontal residual error during spray (degrees) */
  sprayHorizErrorDeg?: number;
  /** Weapon id used in this trial */
  weaponId?: string;
  /** Sample weight (e.g. 0.85 for ADS in mixed, 0.15 for unscoped turn in mixed) */
  sampleWeight?: number;
  /** Aim target zone for this trial */
  aimZone?: AimZone;
  headHits?: number;
  bodyHits?: number;
}

export interface ModuleResult {
  moduleId: ModuleId;
  completedAt: string;
  trials: TrialSample[];
  bestSliderByScope: Partial<
    Record<ScopeId, { mean: number; std: number; curvePoints?: Array<{ slider: number; score: number }> }>
  >;
  verticalMultiplierEstimate?: { mean: number; std: number };
  summary: {
    avgAccuracy: number;
    avgTimeSec: number;
    avgOvershootDeg: number;
    avgCorrections: number;
    tendency: 'too_fast' | 'too_slow' | 'balanced';
  };
}

export interface ScopeRecommendation {
  scopeId: ScopeId;
  slider: number;
  cm360: number;
  source: 'measured' | 'derived';
  confidence: number; // 0..1
  curvePoints?: Array<{ slider: number; score: number }>;
}

export interface WeaponAttachmentAdvice {
  weaponId: string;
  weaponNameZh: string;
  recommendedText: string;
  reason: string;
}

export interface RecommendationReport {
  id: string;
  createdAt: string;
  profile: UserProfile;
  scopes: Record<ScopeId, ScopeRecommendation>;
  verticalMultiplier: number;
  moduleResults: Partial<Record<ModuleId | 'scope4x', ModuleResult>>;
  radarScores: {
    flick: number;
    tracking: number;
    spray: number;
    midRange: number;
    sniper: number;
    transition: number;
  };
  notes: string[];
  weaponAttachmentAdvice?: WeaponAttachmentAdvice[];
  comparisonWithCurrent?: {
    oldEffectiveVertSpeed: number;
    newEffectiveVertSpeed: number;
    summaryText: string;
  };
}

declare global {
  interface Window {
    electronAPI?: {
      loadStore: () => Promise<{
        profile: UserProfile;
        history: RecommendationReport[];
        customWeapons?: WeaponData[] | null;
        customAttachments?: AttachmentData[] | null;
      }>;
      saveProfile: (profile: UserProfile) => Promise<void>;
      listHistory: () => Promise<RecommendationReport[]>;
      saveHistory: (entry: RecommendationReport) => Promise<RecommendationReport[]>;
      deleteHistory: (id: string) => Promise<RecommendationReport[]>;
      detectMouse: () => Promise<string[]>;
      saveCustomData: (payload: {
        customWeapons?: WeaponData[] | null;
        customAttachments?: AttachmentData[] | null;
      }) => Promise<{ customWeapons: WeaponData[] | null; customAttachments: AttachmentData[] | null }>;
      resetCustomData: () => Promise<{ customWeapons: null; customAttachments: null }>;
    };
  }
}
