import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import {
  loadStore,
  saveProfile,
  listHistory,
  saveHistoryEntry,
  deleteHistoryEntry,
  saveCustomData,
  resetCustomData,
} from './storage';
import { detectMouseDevices } from './mouseInfo';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0e1116',
    title: 'MouseSense — PUBG 灵敏度推荐器',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const isDev = process.env.MOUSESENSE_DEV === '1';
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  ipcMain.handle('store:load', () => loadStore());
  ipcMain.handle('store:saveProfile', (_evt, profile) => saveProfile(profile));
  ipcMain.handle('store:listHistory', () => listHistory());
  ipcMain.handle('store:saveHistory', (_evt, entry) => saveHistoryEntry(entry));
  ipcMain.handle('store:deleteHistory', (_evt, id: string) => deleteHistoryEntry(id));
  ipcMain.handle('mouse:detect', () => detectMouseDevices());
  ipcMain.handle('store:saveCustomData', (_evt, payload) => saveCustomData(payload));
  ipcMain.handle('store:resetCustomData', () => resetCustomData());

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
