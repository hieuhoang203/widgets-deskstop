import { contextBridge, ipcRenderer } from 'electron';
import type { AppConfig, ElectronAPI, UpdateStatus } from '../src/types';

const api: ElectronAPI = {
  isElectron: true,
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config: AppConfig) => ipcRenderer.invoke('config:save', config),
  getDisplays: () => ipcRenderer.invoke('displays:list'),
  getSystemTheme: () => ipcRenderer.invoke('system:theme'),
  onSystemThemeChanged: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { isDark: boolean; accentHex: string }) =>
      cb(data);
    ipcRenderer.on('system:themeChanged', handler);
    return () => ipcRenderer.removeListener('system:themeChanged', handler);
  },
  moveToDisplay: (displayId: string) => ipcRenderer.invoke('win:moveToDisplay', displayId),
  updateInteractiveRects: (payload) =>
    ipcRenderer.invoke('win:updateInteractiveRects', payload),
  setDesktopLayerMode: (pinned: boolean) =>
    ipcRenderer.invoke('win:setDesktopLayerMode', pinned),
  setHideDesktopIcons: (hide: boolean) =>
    ipcRenderer.invoke('win:setHideDesktopIcons', hide),
  getSystemMetrics: () => ipcRenderer.invoke('system:metrics'),
  getMediaState: () => ipcRenderer.invoke('media:state'),
  controlMedia: (action, value) => ipcRenderer.invoke('media:control', action, value),
  setVolume: (vol: number) => ipcRenderer.invoke('system:setVolume', vol),
  toggleMute: () => ipcRenderer.invoke('system:toggleMute'),
  getSpecialPaths: () => ipcRenderer.invoke('fs:specialPaths'),
  listDir: (dirPath, opts) => ipcRenderer.invoke('fs:listDir', dirPath, opts),
  listInstalledApps: () => ipcRenderer.invoke('fs:listInstalledApps'),
  getIconsForPaths: (paths) => ipcRenderer.invoke('fs:getIconsForPaths', paths),
  searchRecursive: (dirPath, query, maxResults) =>
    ipcRenderer.invoke('fs:searchRecursive', dirPath, query, maxResults),
  openItem: (itemPath) => ipcRenderer.invoke('fs:openItem', itemPath),
  openSpecialLocation: (target) => ipcRenderer.invoke('fs:openSpecial', target),
  onDesktopChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('fs:desktopChanged', handler);
    return () => ipcRenderer.removeListener('fs:desktopChanged', handler);
  },
  showInExplorer: (itemPath) => ipcRenderer.invoke('fs:showInExplorer', itemPath),
  trashItems: (paths) => ipcRenderer.invoke('fs:trashItems', paths),
  deletePermanent: (paths) => ipcRenderer.invoke('fs:deletePermanent', paths),
  createFolder: (parentDir, name) => ipcRenderer.invoke('fs:createFolder', parentDir, name),
  createTextFile: (parentDir, name) => ipcRenderer.invoke('fs:createTextFile', parentDir, name),
  renameItem: (oldPath, newName) => ipcRenderer.invoke('fs:renameItem', oldPath, newName),
  batchRename: (pairs) => ipcRenderer.invoke('fs:batchRename', pairs),
  duplicateItems: (paths) => ipcRenderer.invoke('fs:duplicateItems', paths),
  copyOrMove: (sources, destDir, mode) => ipcRenderer.invoke('fs:copyOrMove', sources, destDir, mode),
  zipItems: (paths, destDir) => ipcRenderer.invoke('fs:zipItems', paths, destDir),
  unzipToFolder: (zipPath) => ipcRenderer.invoke('fs:unzipToFolder', zipPath),
  readPreview: (filePath) => ipcRenderer.invoke('fs:readPreview', filePath),
  saveSnapshot: (dataUrl) => ipcRenderer.invoke('livingMusic:saveSnapshot', dataUrl),
  fetchLyrics: (title, artist, durationSec) =>
    ipcRenderer.invoke('lyrics:fetch', title, artist, durationSec),
  notify: (title, body) => ipcRenderer.invoke('app:notify', title, body),
  setAutoStart: (enabled) => ipcRenderer.invoke('app:setAutoStart', enabled),
  setSkipLoginDelay: (enabled) => ipcRenderer.invoke('app:setSkipLoginDelay', enabled),
  onTrayAction: (cb) => {
    const handler = (_evt: Electron.IpcRendererEvent, data: { type: string; payload?: string }) =>
      cb(data);
    ipcRenderer.on('tray:action', handler);
    return () => ipcRenderer.removeListener('tray:action', handler);
  },
  getUpdateStatus: () => ipcRenderer.invoke('update:status'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (cb) => {
    const handler = (_evt: Electron.IpcRendererEvent, status: UpdateStatus) => cb(status);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  quitApp: () => ipcRenderer.invoke('app:quit'),
};

contextBridge.exposeInMainWorld('glassAPI', api);
