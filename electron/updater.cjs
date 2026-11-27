const { app } = require('electron');
const { autoUpdater } = require('electron-updater');

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

let intervalHandle = null;
let statusSender = () => {};

function emitStatus(payload) {
  statusSender({
    version: app.getVersion(),
    ...payload,
  });
}

function initUpdater(onStatus) {
  statusSender = onStatus || (() => {});

  if (!app.isPackaged) {
    emitStatus({
      state: 'dev',
      message: 'Auto-updater active in packaged builds',
    });
    return;
  }

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    emitStatus({ state: 'checking', message: 'Checking for updates…' });
  });

  autoUpdater.on('update-available', (info) => {
    emitStatus({
      state: 'available',
      latestVersion: info.version,
      message: `New update available (v${info.version})`,
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    emitStatus({
      state: 'downloading',
      percent: Math.round(progress.percent || 0),
      message: `Downloading update (${Math.round(progress.percent || 0)}%)…`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emitStatus({
      state: 'downloaded',
      latestVersion: info.version,
      message: `New update available (v${info.version}) — Restart & Update`,
    });
  });

  autoUpdater.on('update-not-available', () => {
    emitStatus({ state: 'up-to-date', message: 'Latest version installed' });
  });

  autoUpdater.on('error', (err) => {
    emitStatus({
      state: 'error',
      message: err?.message ? `Update check failed: ${err.message}` : 'Update check failed',
    });
  });

  // Check shortly after boot
  setTimeout(() => {
    checkForUpdates();
  }, 4000);

  // Check every hour while open
  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = setInterval(() => {
    checkForUpdates();
  }, CHECK_INTERVAL_MS);
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    emitStatus({ state: 'checking', message: 'Checking for updates…' });
    setTimeout(() => {
      emitStatus({ state: 'up-to-date', message: 'Latest version installed' });
    }, 450);
    return;
  }
  try {
    await autoUpdater.checkForUpdates();
  } catch {
    // error event already emitted
  }
}

function installUpdate() {
  if (app.isPackaged) {
    autoUpdater.quitAndInstall(false, true);
  }
}

module.exports = {
  initUpdater,
  checkForUpdates,
  installUpdate,
};
