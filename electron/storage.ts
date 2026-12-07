import { app } from 'electron';
import fs from 'fs';
import path from 'path';

export interface StoreSchema {
  profile: {
    dpi: number;
    perspective: 'TPP' | 'FPP';
    fov: number;
    selectedWeapons: string[];
    selectedModules: string[];
    weaponLoadouts?: Record<string, { muzzle: string; grip: string; mag: string; stock: string }>;
    currentSens?: {
      enabled: boolean;
      scopes: Record<string, number>;
      verticalMultiplier: number;
    };
  };
  history: unknown[];
  customWeapons?: unknown[] | null;
  customAttachments?: unknown[] | null;
}

const DEFAULT_STORE: StoreSchema = {
  profile: {
    dpi: 800,
    perspective: 'FPP',
    fov: 90,
    selectedWeapons: ['m416', 'beryl_m762', 'mini14', 'kar98k'],
    selectedModules: ['flick', 'tracking', 'reddot', 'spray', 'sniper', 'mixed'],
  },
  history: [],
  customWeapons: null,
  customAttachments: null,
};

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'mousesense-data.json');
}

export function loadStore(): StoreSchema {
  try {
    const file = getStorePath();
    if (!fs.existsSync(file)) {
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    return {
      profile: { ...DEFAULT_STORE.profile, ...(parsed.profile ?? {}) },
      history: Array.isArray(parsed.history) ? parsed.history : [],
      customWeapons: Array.isArray(parsed.customWeapons) ? parsed.customWeapons : null,
      customAttachments: Array.isArray(parsed.customAttachments) ? parsed.customAttachments : null,
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

function writeStore(data: StoreSchema): void {
  const file = getStorePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

export function saveProfile(profile: StoreSchema['profile']): void {
  const data = loadStore();
  data.profile = { ...data.profile, ...profile };
  writeStore(data);
}

export function listHistory(): unknown[] {
  return loadStore().history;
}

export function saveHistoryEntry(entry: unknown): unknown[] {
  const data = loadStore();
  data.history = [entry, ...data.history].slice(0, 50);
  writeStore(data);
  return data.history;
}

export function deleteHistoryEntry(id: string): unknown[] {
  const data = loadStore();
  data.history = data.history.filter((item) => {
    return !(item && typeof item === 'object' && 'id' in item && (item as { id: string }).id === id);
  });
  writeStore(data);
  return data.history;
}

export function saveCustomData(payload: {
  customWeapons?: unknown[] | null;
  customAttachments?: unknown[] | null;
}): { customWeapons: unknown[] | null; customAttachments: unknown[] | null } {
  const data = loadStore();
  if ('customWeapons' in payload) {
    data.customWeapons = payload.customWeapons ?? null;
  }
  if ('customAttachments' in payload) {
    data.customAttachments = payload.customAttachments ?? null;
  }
  writeStore(data);
  return {
    customWeapons: data.customWeapons ?? null,
    customAttachments: data.customAttachments ?? null,
  };
}

export function resetCustomData(): { customWeapons: null; customAttachments: null } {
  const data = loadStore();
  data.customWeapons = null;
  data.customAttachments = null;
  writeStore(data);
  return { customWeapons: null, customAttachments: null };
}
