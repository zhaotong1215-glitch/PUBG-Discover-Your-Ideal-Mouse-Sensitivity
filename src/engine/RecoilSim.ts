import type { AttachmentData, WeaponData } from '../types';

export interface EffectiveWeaponStats {
  effectiveMagSize: number;
  effVertDeg: number;
  effHorizDeg: number;
  effFirstMult: number;
  effRecoveryRate: number;
}

export function computeEffectiveWeaponStats(
  weapon: WeaponData,
  attachments: AttachmentData[] = []
): EffectiveWeaponStats {
  let vertMult = 1.0;
  let horizMult = 1.0;
  let firstMult = 1.0;
  let recoveryMult = 1.0;
  let isExtended = false;

  for (const att of attachments) {
    vertMult *= att.vertRecoilMult ?? 1.0;
    horizMult *= att.horizRecoilMult ?? 1.0;
    firstMult *= att.firstShotMult ?? 1.0;
    recoveryMult *= att.recoveryMult ?? 1.0;
    if (att.isExtendedMag) isExtended = true;
  }

  return {
    effectiveMagSize: isExtended ? weapon.extendedMagSize : weapon.magSize,
    effVertDeg: weapon.verticalRecoilDeg * vertMult,
    effHorizDeg: weapon.horizontalRecoilDeg * horizMult,
    effFirstMult: weapon.firstShotMultiplier * firstMult,
    effRecoveryRate: weapon.recoilRecoveryRate * recoveryMult,
  };
}

export class RecoilSimulator {
  private weapon: WeaponData;
  private stats: EffectiveWeaponStats;
  private magShotsFired = 0;
  private burstCount = 0;
  private lastShotMs = 0;
  private accumPitchDeg = 0;
  private accumYawDeg = 0;
  private horizDir = 1;
  private recoilScale = 1.0;

  constructor(weapon: WeaponData, attachments: AttachmentData[] = [], recoilScale = 1.0) {
    this.weapon = weapon;
    this.stats = computeEffectiveWeaponStats(weapon, attachments);
    this.recoilScale = recoilScale;
  }

  setWeapon(weapon: WeaponData, attachments: AttachmentData[] = [], recoilScale = 1.0): void {
    this.weapon = weapon;
    this.stats = computeEffectiveWeaponStats(weapon, attachments);
    this.recoilScale = recoilScale;
    this.reset();
  }

  reset(): void {
    this.magShotsFired = 0;
    this.burstCount = 0;
    this.lastShotMs = 0;
    this.accumPitchDeg = 0;
    this.accumYawDeg = 0;
    this.horizDir = Math.random() < 0.5 ? -1 : 1;
  }

  getEffectiveMagSize(): number {
    return this.stats.effectiveMagSize;
  }

  getRemainingAmmo(): number {
    return Math.max(0, this.stats.effectiveMagSize - this.magShotsFired);
  }

  hasAmmo(): boolean {
    return this.magShotsFired < this.stats.effectiveMagSize;
  }

  canFire(nowMs: number): boolean {
    return nowMs - this.lastShotMs >= this.weapon.fireIntervalMs;
  }

  /**
   * Simulates one round fired using 4-stage PUBG recoil trajectory:
   * - Shot 1: first-shot jump
   * - Shots 2..10: stage 2 steady climb
   * - Shots 11..25: stage 3 stronger climb & horizontal sway
   * - Shots 26..40+: stage 4 extended-mag late spray high horizontal oscillation
   */
  fire(nowMs: number): { kickPitchDeg: number; kickYawDeg: number } {
    this.lastShotMs = nowMs;
    this.magShotsFired += 1;
    this.burstCount += 1;
    const n = this.burstCount;

    if (this.recoilScale <= 0) {
      return { kickPitchDeg: 0, kickYawDeg: 0 };
    }

    const stages = this.weapon.recoilStages;
    let vMult = 1.0;
    let hMult = 1.0;
    let flipProb = 0.25;

    if (n === 1) {
      vMult = this.stats.effFirstMult;
      hMult = 0.75;
      flipProb = 0.15;
    } else if (n <= 10) {
      vMult = stages.stage2VertMult;
      hMult = stages.stage2HorizMult;
      flipProb = stages.stage2FlipProb;
    } else if (n <= 25) {
      vMult = stages.stage3VertMult;
      hMult = stages.stage3HorizMult;
      flipProb = stages.stage3FlipProb;
    } else {
      vMult = stages.stage4VertMult;
      hMult = stages.stage4HorizMult;
      flipProb = stages.stage4FlipProb;
    }

    const vertJitter = 0.90 + Math.random() * 0.20;
    const kickPitchDeg = this.stats.effVertDeg * vMult * vertJitter * this.recoilScale;

    if (Math.random() < flipProb) {
      this.horizDir *= -1;
    }
    const kickYawDeg =
      this.horizDir * this.stats.effHorizDeg * hMult * (0.45 + Math.random() * 0.90) * this.recoilScale;

    this.accumPitchDeg += kickPitchDeg;
    this.accumYawDeg += kickYawDeg;

    return { kickPitchDeg, kickYawDeg };
  }

  /**
   * Smoothly recovers recoil when not firing.
   */
  recover(dtSec: number, isFiring: boolean): { recoverPitchDeg: number; recoverYawDeg: number } {
    if (isFiring) return { recoverPitchDeg: 0, recoverYawDeg: 0 };
    if (this.accumPitchDeg < 0.02 && Math.abs(this.accumYawDeg) < 0.02) {
      this.accumPitchDeg = 0;
      this.accumYawDeg = 0;
      this.burstCount = 0;
      return { recoverPitchDeg: 0, recoverYawDeg: 0 };
    }
    const rate = Math.min(1, this.stats.effRecoveryRate * dtSec);
    const recoverPitchDeg = this.accumPitchDeg * rate * 0.65;
    const recoverYawDeg = this.accumYawDeg * rate * 0.65;
    this.accumPitchDeg -= recoverPitchDeg;
    this.accumYawDeg -= recoverYawDeg;
    return { recoverPitchDeg, recoverYawDeg };
  }

  getShotsFired(): number {
    return this.magShotsFired;
  }

  getBurstCount(): number {
    return this.burstCount;
  }
}
