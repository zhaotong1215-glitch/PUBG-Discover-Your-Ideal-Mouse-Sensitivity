import { contextBridge, ipcRenderer } from 'electron';

export interface ElectronAPI {
  loadStore: () => Promise<unknown>;
  saveProfile: (profile: unknown) => Promise<void>;
  listHistory: () => Promise<unknown[]>;
  saveHistory: (entry: unknown) => Promise<unknown[]>;
  deleteHistory: (id: string) => Promise<unknown[]>;
  detectMouse: () => Promise<string[]>;
  saveCustomData: (payload: {
    customWeapons?: unknown[] | null;
    customAttachments?: unknown[] | null;
  }) => Promise<{ customWeapons: unknown[] | null; customAttachments: unknown[] | null }>;
  resetCustomData: () => Promise<{ customWeapons: null; customAttachments: null }>;
}

const api: ElectronAPI = {
  loadStore: () => ipcRenderer.invoke('store:load'),
  saveProfile: (profile) => ipcRenderer.invoke('store:saveProfile', profile),
  listHistory: () => ipcRenderer.invoke('store:listHistory'),
  saveHistory: (entry) => ipcRenderer.invoke('store:saveHistory', entry),
  deleteHistory: (id) => ipcRenderer.invoke('store:deleteHistory', id),
  detectMouse: () => ipcRenderer.invoke('mouse:detect'),
  saveCustomData: (payload) => ipcRenderer.invoke('store:saveCustomData', payload),
  resetCustomData: () => ipcRenderer.invoke('store:resetCustomData'),
};

contextBridge.exposeInMainWorld('electronAPI', api);
