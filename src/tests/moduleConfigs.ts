import attachmentsRaw from '../data/attachments.json';
import weaponsRaw from '../data/weapons.json';
import type {
  AimZone,
  AttachmentData,
  AttachmentSlot,
  ModuleId,
  ScopeId,
  UserProfile,
  WeaponData,
  WeaponLoadout,
} from '../types';

let activeWeapons: WeaponData[] = structuredClone(weaponsRaw as WeaponData[]);
let activeAttachments: AttachmentData[] = structuredClone(attachmentsRaw as AttachmentData[]);

export const DEFAULT_WEAPONS: WeaponData[] = weaponsRaw as WeaponData[];
export const DEFAULT_ATTACHMENTS: AttachmentData[] = attachmentsRaw as AttachmentData[];

export function setCustomGameData(
  customWeapons?: WeaponData[] | null,
  customAttachments?: AttachmentData[] | null
): void {
  activeWeapons =
    Array.isArray(customWeapons) && customWeapons.length > 0
      ? structuredClone(customWeapons)
      : structuredClone(DEFAULT_WEAPONS);
  activeAttachments =
    Array.isArray(customAttachments) && customAttachments.length > 0
      ? structuredClone(customAttachments)
      : structuredClone(DEFAULT_ATTACHMENTS);
}

export function getWeapons(): WeaponData[] {
  return activeWeapons;
}

export function getAttachments(): AttachmentData[] {
  return activeAttachments;
}

export function getWeaponById(id: string): WeaponData {
  return activeWeapons.find((w) => w.id === id) ?? activeWeapons[5] ?? activeWeapons[0];
}

export function getAttachmentById(id: string): AttachmentData | undefined {
  return activeAttachments.find((a) => a.id === id);
}

export function getBareLoadout(weapon: WeaponData): WeaponLoadout {
  return {
    muzzle: weapon.supportedAttachments.muzzle[0] ?? 'none_muzzle',
    grip: weapon.supportedAttachments.grip[0] ?? 'none_grip',
    mag: weapon.supportedAttachments.mag[0] ?? 'none_mag',
    stock: weapon.supportedAttachments.stock[0] ?? 'none_stock',
  };
}

export function getFullLoadout(weapon: WeaponData): WeaponLoadout {
  const pickLastOrPrefer = (slot: AttachmentSlot, preferredOrder: string[], fallback: string) => {
    const supported = weapon.supportedAttachments[slot];
    for (const id of preferredOrder) {
      if (supported.includes(id)) return id;
    }
    return supported[supported.length - 1] ?? fallback;
  };
  return {
    muzzle: pickLastOrPrefer('muzzle', ['compensator', 'muzzle_brake', 'flash_hider', 'suppressor'], 'none_muzzle'),
    grip: pickLastOrPrefer('grip', ['vertical_grip', 'half_grip', 'angled_grip', 'light_grip'], 'none_grip'),
    mag: pickLastOrPrefer('mag', ['ext_quickdraw_mag', 'extended_mag', 'quickdraw_mag'], 'none_mag'),
    stock: pickLastOrPrefer('stock', ['tactical_stock', 'heavy_stock', 'cheek_pad'], 'none_stock'),
  };
}

export function getWeaponLoadout(weapon: WeaponData, profile?: UserProfile): WeaponLoadout {
  const saved = profile?.weaponLoadouts?.[weapon.id];
  const bare = getBareLoadout(weapon);
  if (!saved) return bare;
  return {
    muzzle: weapon.supportedAttachments.muzzle.includes(saved.muzzle) ? saved.muzzle : bare.muzzle,
    grip: weapon.supportedAttachments.grip.includes(saved.grip) ? saved.grip : bare.grip,
    mag: weapon.supportedAttachments.mag.includes(saved.mag) ? saved.mag : bare.mag,
    stock: weapon.supportedAttachments.stock.includes(saved.stock) ? saved.stock : bare.stock,
  };
}

export function resolveWeaponAttachments(
  weapon: WeaponData,
  profile?: UserProfile
): AttachmentData[] {
  const loadout = getWeaponLoadout(weapon, profile);
  const ids = [loadout.muzzle, loadout.grip, loadout.mag, loadout.stock];
  return ids.map(getAttachmentById).filter((a): a is AttachmentData => Boolean(a));
}

export function pickWeaponsForModule(moduleId: ModuleId, profile: UserProfile): WeaponData[] {
  const chosen = profile.selectedWeapons.map(getWeaponById);

  if (moduleId === 'reddot' || moduleId === 'spray' || moduleId === 'mixed') {
    const autos = chosen.filter((w) => w.fireMode === 'auto');
    if (autos.length > 0) return autos;
    return [getWeaponById('m416'), getWeaponById('aug'), getWeaponById('beryl_m762')];
  }

  if (moduleId === 'sniper') {
    const srs = chosen.filter((w) => w.category === 'sr' || w.category === 'dmr');
    if (srs.length > 0) return srs;
    return [getWeaponById('mini14'), getWeaponById('kar98k'), getWeaponById('m24')];
  }

  // flick / tracking
  const close = chosen.filter((w) => w.category === 'ar' || w.category === 'smg');
  return close.length > 0 ? close : [getWeaponById('m416')];
}

export interface ModuleTrialPlanItem {
  scopeId: ScopeId;
  adsScopeId?: ScopeId;
  weapon: WeaponData;
  attachments: AttachmentData[];
  kind: 'turn180' | 'flick' | 'tracking' | 'spray' | 'multi_tap' | 'sniper' | 'mixed';
  aimZone: AimZone;
  requireAds: boolean;
  recoilScale: number;
  distanceM: number;
  yawOffsetDeg: number;
  targetCount: number;
  targetHp: number;
  durationSec?: number;
  sprayRounds?: number;
}

export function getTrialCountForModule(moduleId: ModuleId): number {
  switch (moduleId) {
    case 'flick':
      return 10;
    case 'tracking':
      return 10;
    case 'reddot':
      return 8;
    case 'spray':
      return 8;
    case 'sniper':
      return 12;
    case 'mixed':
      return 5;
  }
}

export function buildTrialConfig(
  moduleId: ModuleId,
  index: number,
  weapons: WeaponData[],
  profile?: UserProfile
): ModuleTrialPlanItem {
  const weapon = weapons[index % weapons.length];
  const attachments = resolveWeaponAttachments(weapon, profile);
  const isExtended = attachments.some((a) => a.isExtendedMag);
  const effectiveMag = isExtended ? weapon.extendedMagSize : weapon.magSize;
  const sign = index % 2 === 0 ? 1 : -1;

  switch (moduleId) {
    case 'flick':
      if (index < 4) {
        return {
          scopeId: 'general',
          weapon,
          attachments,
          kind: 'turn180',
          aimZone: 'chest',
          requireAds: false,
          recoilScale: 0,
          distanceM: 28,
          yawOffsetDeg: sign * 180,
          targetCount: 1,
          targetHp: 1,
        };
      }
      return {
        scopeId: 'general',
        weapon,
        attachments,
        kind: 'flick',
        aimZone: 'chest',
        requireAds: false,
        recoilScale: 0,
        distanceM: 22 + (index % 3) * 6,
        yawOffsetDeg: sign * (35 + ((index * 23) % 75)),
        targetCount: 1,
        targetHp: 1,
      };
    case 'tracking':
      return {
        scopeId: 'targeting',
        weapon,
        attachments,
        kind: 'tracking',
        aimZone: 'chest',
        requireAds: false,
        recoilScale: 0,
        distanceM: 14 + (index % 3) * 4,
        yawOffsetDeg: sign * (12 + (index % 4) * 5),
        targetCount: 1,
        targetHp: 999,
        durationSec: 2.8,
      };
    case 'reddot':
      return {
        scopeId: 'scoping',
        weapon,
        attachments,
        kind: 'spray',
        aimZone: 'chest',
        requireAds: true,
        recoilScale: 1.0,
        distanceM: 32 + (index % 3) * 7,
        yawOffsetDeg: sign * (8 + (index % 3) * 4),
        targetCount: 1,
        targetHp: 999,
        sprayRounds: Math.min(22, effectiveMag),
      };
    case 'spray':
      return {
        scopeId: index % 2 === 0 ? 'scope2x' : 'scope3x',
        weapon,
        attachments,
        kind: 'spray',
        aimZone: 'chest',
        requireAds: true,
        recoilScale: 1.0,
        distanceM: 45 + (index % 3) * 10,
        yawOffsetDeg: sign * (6 + (index % 3) * 4),
        targetCount: 1,
        targetHp: 999,
        sprayRounds: Math.min(24, effectiveMag),
      };
    case 'sniper': {
      const cycle: ScopeId[] = ['scope4x', 'scope6x', 'scope8x'];
      const scopeId = cycle[index % cycle.length];
      if (scopeId === 'scope4x') {
        return {
          scopeId,
          weapon,
          attachments,
          kind: 'multi_tap',
          aimZone: 'head',
          requireAds: true,
          recoilScale: 0.7,
          distanceM: 95 + (index % 3) * 18,
          yawOffsetDeg: sign * (10 + (index % 4) * 4),
          targetCount: 2,
          targetHp: 2,
        };
      }
      return {
        scopeId,
        weapon,
        attachments,
        kind: 'sniper',
        aimZone: 'head',
        requireAds: true,
        recoilScale: 0.6,
        distanceM: 195 + (index % 3) * 35,
        yawOffsetDeg: sign * (5 + (index % 4) * 2.5),
        targetCount: 1,
        targetHp: 2,
      };
    }
    case 'mixed':
      return {
        scopeId: 'general',
        adsScopeId: 'scoping',
        weapon,
        attachments,
        kind: 'mixed',
        aimZone: 'chest',
        requireAds: true,
        recoilScale: 1.0,
        distanceM: 30 + (index % 3) * 9,
        yawOffsetDeg: sign * (55 + ((index * 19) % 55)),
        targetCount: 3,
        targetHp: 999,
        sprayRounds: effectiveMag,
      };
  }
}
