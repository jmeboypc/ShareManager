const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { app } = require('electron');

const GITHUB_OWNER = 'jmeboypc';
const GITHUB_REPO = 'ShareManager';
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

let intervalHandle = null;
let statusSender = () => {};
let downloadedMsiPath = null;
let checking = false;

function emitStatus(payload) {
  statusSender({
    version: app.getVersion(),
    ...payload,
  });
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function downloadMsiAsset(asset) {
  const destPath = path.join(app.getPath('temp'), asset.name);
  const res = await fetch(asset.browser_download_url, {
    headers: { 'User-Agent': 'ShareManager-Updater' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download installer (HTTP ${res.status})`);
  }

  const total = Number(res.headers.get('content-length') || asset.size || 0);
  const writeStream = fs.createWriteStream(destPath);
  const reader = res.body.getReader();
  let received = 0;
  let lastEmit = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length > 0) {
        await new Promise((resolve, reject) => {
          writeStream.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
        });
        received += value.length;
        const now = Date.now();
        if (now - lastEmit > 150) {
          lastEmit = now;
          const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
          emitStatus({
            state: 'downloading',
            percent,
            message: `Downloading update (${percent}%)…`,
          });
        }
      }
    }
    await new Promise((resolve, reject) => {
      writeStream.end((err) => (err ? reject(err) : resolve()));
    });
    return destPath;
  } catch (err) {
    try {
      writeStream.destroy();
    } catch {
      // ignore
    }
    throw err;
  }
}

async function checkForUpdates() {
  if (checking) return;
  checking = true;
  emitStatus({ state: 'checking', message: 'Checking for updates…' });

  try {
    const res = await fetch(RELEASES_API, {
      headers: {
        'User-Agent': 'ShareManager-Updater',
        Accept: 'application/vnd.github+json',
      },
    });

    if (res.status === 404) {
      emitStatus({ state: 'up-to-date', message: 'Latest version installed' });
      return;
    }

    if (!res.ok) {
      throw new Error(`GitHub API ${res.status}`);
    }

    const release = await res.json();
    const latestTag = release.tag_name || '';
    const latestVersion = latestTag.replace(/^v/i, '');
    const currentVersion = app.getVersion();

    if (compareSemver(latestVersion, currentVersion) <= 0) {
      emitStatus({ state: 'up-to-date', message: 'Latest version installed' });
      return;
    }

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const msiAsset = assets.find((a) => String(a.name || '').toLowerCase().endsWith('.msi'));

    if (!msiAsset) {
      emitStatus({
        state: 'available',
        latestVersion,
        message: `New update available (v${latestVersion})`,
      });
      return;
    }

    emitStatus({
      state: 'available',
      latestVersion,
      message: `New update available (v${latestVersion}) — downloading…`,
    });

    downloadedMsiPath = await downloadMsiAsset(msiAsset);

    emitStatus({
      state: 'downloaded',
      latestVersion,
      message: `New update available (v${latestVersion}) — Restart & Update`,
    });
  } catch (err) {
    emitStatus({
      state: 'error',
      message: err?.message ? `Update check failed: ${err.message}` : 'Update check failed',
    });
  } finally {
    checking = false;
  }
}

function initUpdater(onStatus) {
  statusSender = onStatus || (() => {});

  if (!app.isPackaged) {
    emitStatus({
      state: 'up-to-date',
      message: 'Latest version installed',
    });
  } else {
    setTimeout(() => {
      checkForUpdates();
    }, 4000);
  }

  if (intervalHandle) clearInterval(intervalHandle);
  intervalHandle = setInterval(() => {
    checkForUpdates();
  }, CHECK_INTERVAL_MS);
}

function installUpdate() {
  if (downloadedMsiPath && fs.existsSync(downloadedMsiPath)) {
    spawn('msiexec.exe', ['/i', downloadedMsiPath], {
      detached: true,
      stdio: 'ignore',
    }).unref();
    app.quit();
  }
}

module.exports = {
  initUpdater,
  checkForUpdates,
  installUpdate,
};
