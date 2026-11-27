const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const localFs = require('./localFs.cjs');
const graphAuth = require('./graphAuth.cjs');
const graphClient = require('./graphClient.cjs');
const transferEngine = require('./transferEngine.cjs');
const updater = require('./updater.cjs');

if (process.platform === 'win32') {
  app.setAppUserModelId('uk.co.jruss.sharemanager');
}

let mainWindow = null;

function createWindow() {
  const iconPath = path.join(
    __dirname,
    '..',
    'build',
    process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  );

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    title: 'ShareManager — SAN/NAS to SharePoint & OneDrive',
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Always open external web links in the user's default browser, never inside Electron
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (
      (url.startsWith('http://') || url.startsWith('https://')) &&
      !url.startsWith('http://localhost:5173')
    ) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  if (
    process.env.VITE_DEV_SERVER_URL ||
    (!app.isPackaged && fs.existsSync(path.join(__dirname, '..', 'dist', 'index.html')) === false)
  ) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  // App Metadata & License
  ipcMain.handle('app:getVersion', () => app.getVersion());
  ipcMain.handle('app:getLicenseText', () =>
    fs.promises.readFile(path.join(__dirname, '..', 'LICENSE.txt'), 'utf8')
  );

  // Auto-Updater
  ipcMain.handle('updater:check', () => updater.checkForUpdates());
  ipcMain.handle('updater:install', () => updater.installUpdate());

  // Local / SAN / NAS Explorer
  ipcMain.handle('fs:getDrives', () => localFs.getDrives());
  ipcMain.handle('fs:listDir', (_e, dirPath) => localFs.listDir(dirPath));
  ipcMain.handle('fs:previewFile', (_e, filePath) => localFs.previewFile(filePath));
  ipcMain.handle('fs:pickFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select SAN / NAS / Local Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });
  ipcMain.handle('fs:openInExplorer', (_e, targetPath) => {
    shell.showItemInFolder(targetPath);
  });

  // Entra ID Auth & Config
  ipcMain.handle('auth:getState', () => graphAuth.getAuthState());
  ipcMain.handle('auth:saveConfig', (_e, config) => {
    graphAuth.saveConfig(config);
    return graphAuth.getAuthState();
  });
  ipcMain.handle('auth:signInInteractive', () => graphAuth.signInInteractive());
  ipcMain.handle('auth:clearSecret', () => graphAuth.clearClientSecret());
  ipcMain.handle('auth:signInDeviceCode', () =>
    graphAuth.signInDeviceCode((prompt) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('auth:deviceCode', prompt);
      }
    })
  );
  ipcMain.handle('auth:signOut', () => graphAuth.signOut());

  // SharePoint / OneDrive Graph Explorer
  ipcMain.handle('graph:listSites', (_e, search) => graphClient.listSites(search));
  ipcMain.handle('graph:listSiteDrives', (_e, siteId) => graphClient.listSiteDrives(siteId));
  ipcMain.handle('graph:listUsers', (_e, search) => graphClient.listUsers(search));
  ipcMain.handle('graph:getUserDrive', (_e, userId) => graphClient.getUserDrive(userId));
  ipcMain.handle('graph:listDriveChildren', (_e, driveId, itemId) =>
    graphClient.listDriveChildren(driveId, itemId)
  );
  ipcMain.handle('graph:createFolder', (_e, driveId, parentId, name) =>
    graphClient.createFolder(driveId, parentId, name)
  );
  ipcMain.handle('graph:previewFile', (_e, driveId, itemId) =>
    graphClient.previewFile(driveId, itemId)
  );
  ipcMain.handle('shell:openExternal', (_e, url) => {
    if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
      return shell.openExternal(url);
    }
  });

  // Transfer Engine
  ipcMain.handle('transfer:start', (_e, job) =>
    transferEngine.startTransfer(job, (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('transfer:progress', snapshot);
      }
    })
  );
  ipcMain.handle('transfer:startDownload', (_e, job) =>
    transferEngine.startDownload(job, (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('transfer:progress', snapshot);
      }
    })
  );
  ipcMain.handle('transfer:pause', () => transferEngine.pauseTransfer());
  ipcMain.handle('transfer:resume', () => transferEngine.resumeTransfer());
  ipcMain.handle('transfer:cancel', () => transferEngine.cancelTransfer());
  ipcMain.handle('transfer:exportLog', async (_e, records) => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Transfer Report',
      defaultPath: `ShareManager-Transfer-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV Report', extensions: ['csv'] }],
    });
    if (result.canceled || !result.filePath) return null;

    const header = 'Name,RelativePath,SizeBytes,Status,Percent,Retries,Error\n';
    const rows = (records || [])
      .map((r) =>
        [
          `"${String(r.name || '').replace(/"/g, '""')}"`,
          `"${String(r.relativePath || '').replace(/"/g, '""')}"`,
          r.size || 0,
          r.status || '',
          r.percent || 0,
          r.retries || 0,
          `"${String(r.error || '').replace(/"/g, '""')}"`,
        ].join(',')
      )
      .join('\n');

    await fs.promises.writeFile(result.filePath, header + rows, 'utf8');
    return result.filePath;
  });

  createWindow();

  updater.initUpdater((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:status', status);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
