const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shareManager', {
  // App Info & Auto-Updater
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  getLicenseText: () => ipcRenderer.invoke('app:getLicenseText'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: () => ipcRenderer.invoke('updater:install'),
  onUpdaterStatus: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('updater:status', listener);
    return () => ipcRenderer.removeListener('updater:status', listener);
  },

  // Local / SAN / NAS Explorer
  getDrives: () => ipcRenderer.invoke('fs:getDrives'),
  listDir: (dirPath) => ipcRenderer.invoke('fs:listDir', dirPath),
  previewLocalFile: (filePath) => ipcRenderer.invoke('fs:previewFile', filePath),
  pickFolder: () => ipcRenderer.invoke('fs:pickFolder'),
  openInExplorer: (targetPath) => ipcRenderer.invoke('fs:openInExplorer', targetPath),

  // Entra ID / Auth & Config
  getAuthState: () => ipcRenderer.invoke('auth:getState'),
  saveAuthConfig: (config) => ipcRenderer.invoke('auth:saveConfig', config),
  signInInteractive: () => ipcRenderer.invoke('auth:signInInteractive'),
  signInDeviceCode: () => ipcRenderer.invoke('auth:signInDeviceCode'),
  clearClientSecret: () => ipcRenderer.invoke('auth:clearSecret'),
  signOut: () => ipcRenderer.invoke('auth:signOut'),
  onDeviceCodePrompt: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('auth:deviceCode', listener);
    return () => ipcRenderer.removeListener('auth:deviceCode', listener);
  },

  // SharePoint & OneDrive Graph Browser
  listSharePointSites: (search) => ipcRenderer.invoke('graph:listSites', search),
  listSiteDrives: (siteId) => ipcRenderer.invoke('graph:listSiteDrives', siteId),
  listUsers: (search) => ipcRenderer.invoke('graph:listUsers', search),
  getUserDrive: (userId) => ipcRenderer.invoke('graph:getUserDrive', userId),
  listDriveChildren: (driveId, itemId) =>
    ipcRenderer.invoke('graph:listDriveChildren', driveId, itemId),
  createCloudFolder: (driveId, parentId, name) =>
    ipcRenderer.invoke('graph:createFolder', driveId, parentId, name),
  previewCloudFile: (driveId, itemId) =>
    ipcRenderer.invoke('graph:previewFile', driveId, itemId),
  openExternalUrl: (url) => ipcRenderer.invoke('shell:openExternal', url),

  // Transfer Engine
  startTransfer: (job) => ipcRenderer.invoke('transfer:start', job),
  startDownload: (job) => ipcRenderer.invoke('transfer:startDownload', job),
  pauseTransfer: () => ipcRenderer.invoke('transfer:pause'),
  resumeTransfer: () => ipcRenderer.invoke('transfer:resume'),
  cancelTransfer: () => ipcRenderer.invoke('transfer:cancel'),
  exportTransferLog: (records) => ipcRenderer.invoke('transfer:exportLog', records),
  onTransferProgress: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('transfer:progress', listener);
    return () => ipcRenderer.removeListener('transfer:progress', listener);
  },
});
