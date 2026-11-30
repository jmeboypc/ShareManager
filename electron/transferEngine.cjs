const fs = require('fs');
const path = require('path');
const localFs = require('./localFs.cjs');
const graphClient = require('./graphClient.cjs');

const CHUNK_SIZE = 10 * 1024 * 1024; // 10 MiB (exact multiple of 320 KiB for Graph API)
const SIMPLE_UPLOAD_LIMIT = 4 * 1024 * 1024; // 4 MiB
const CONCURRENCY = 3; // Parallel file workers for high-volume 100GB+ transfers
const MAX_RETRIES = 6;
const REQUEST_TIMEOUT_MS = 120_000;
const EMIT_THROTTLE_MS = 200;
const UI_FILE_WINDOW = 150;

const JUNK_FILE_NAMES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);

let activeJob = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitWhilePaused(job) {
  while (job.paused && !job.cancelled) {
    await sleep(200);
  }
}

function isJunkFile(name) {
  const lower = String(name || '').toLowerCase();
  return JUNK_FILE_NAMES.has(lower) || lower.startsWith('~$');
}

function getRetryDelayMs(res, attempt) {
  const retryAfter = res?.headers?.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(120_000, seconds * 1000 + 250);
    }
  }
  const jitter = Math.floor(Math.random() * 500);
  return Math.min(60_000, 1000 * Math.pow(2, attempt) + jitter);
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function computeRollingSpeed(job) {
  const now = Date.now();
  const cutoff = now - 10_000; // 10-second rolling window
  job.speedSamples = job.speedSamples.filter((s) => s.t >= cutoff);
  if (job.speedSamples.length === 0) return 0;
  const bytes = job.speedSamples.reduce((acc, s) => acc + s.b, 0);
  const spanMs = Math.max(500, now - job.speedSamples[0].t);
  return Math.round((bytes / spanMs) * 1000);
}

function recordBytesTransferred(job, bytes) {
  if (bytes <= 0) return;
  job.transferredBytes += bytes;
  job.speedSamples.push({ t: Date.now(), b: bytes });
}

function selectVisibleFiles(files) {
  if (files.length <= UI_FILE_WINDOW) return files;
  const uploading = [];
  const failed = [];
  const recent = [];

  for (const f of files) {
    if (f.status === 'uploading') uploading.push(f);
    else if (f.status === 'failed') failed.push(f);
  }
  const remainingSlots = Math.max(0, UI_FILE_WINDOW - uploading.length - failed.length);
  if (remainingSlots > 0) {
    for (let i = files.length - 1; i >= 0 && recent.length < remainingSlots; i--) {
      const f = files[i];
      if (f.status !== 'uploading' && f.status !== 'failed') {
        recent.push(f);
      }
    }
    recent.reverse();
  }
  return [...uploading, ...failed.slice(0, 40), ...recent].slice(0, UI_FILE_WINDOW);
}

function buildProgressSnapshot(job) {
  const now = Date.now();
  const elapsedMs = Math.max(1, now - job.startedAt - job.pausedDurationMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const speedBytesPerSec =
    job.status === 'running'
      ? computeRollingSpeed(job)
      : job.transferredBytes > 0
      ? Math.round((job.transferredBytes / elapsedMs) * 1000)
      : 0;
  const remainingBytes = Math.max(0, job.totalBytes - job.transferredBytes);
  const etaSeconds =
    speedBytesPerSec > 0 ? Math.ceil(remainingBytes / speedBytesPerSec) : null;
  const overallPercent =
    job.totalBytes > 0
      ? Math.min(100, Math.round((job.transferredBytes / job.totalBytes) * 100))
      : job.totalFiles > 0
      ? Math.round((job.completedFiles / job.totalFiles) * 100)
      : 100;

  return {
    jobId: job.id,
    status: job.status,
    destinationLabel: job.destinationLabel,
    totalFiles: job.totalFiles,
    completedFiles: job.completedFiles,
    failedFiles: job.failedFiles,
    skippedFiles: job.skippedFiles,
    totalBytes: job.totalBytes,
    transferredBytes: job.transferredBytes,
    overallPercent,
    speedBytesPerSec,
    etaSeconds,
    elapsedSeconds,
    warnings: job.warnings.slice(0, 50),
    files: selectVisibleFiles(job.files).map((f) => ({
      id: f.id,
      name: f.name,
      relativePath: f.relativePath,
      size: f.size,
      transferredBytes: f.transferredBytes,
      percent: f.percent,
      status: f.status,
      error: f.error,
      retries: f.retries,
    })),
  };
}

function createThrottledEmitter(job, onProgress) {
  let lastEmit = 0;
  let pendingTimer = null;

  return (force = false) => {
    const now = Date.now();
    if (force || now - lastEmit >= EMIT_THROTTLE_MS) {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      lastEmit = now;
      onProgress(buildProgressSnapshot(job));
    } else if (!pendingTimer) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        lastEmit = Date.now();
        onProgress(buildProgressSnapshot(job));
      }, EMIT_THROTTLE_MS);
    }
  };
}

async function uploadFileLive(job, fileEntry, targetParentId, conflictBehavior, emit) {
  const fileSize = fileEntry.size;
  const fileName = encodeURIComponent(fileEntry.name);
  const basePath =
    !targetParentId || targetParentId === 'root'
      ? `/drives/${encodeURIComponent(job.driveId)}/root:/${fileName}:`
      : `/drives/${encodeURIComponent(job.driveId)}/items/${encodeURIComponent(targetParentId)}:/${fileName}:`;

  if (fileSize < SIMPLE_UPLOAD_LIMIT) {
    const buffer = await fs.promises.readFile(fileEntry.localPath);
    const conflictParam =
      conflictBehavior === 'skip'
        ? 'fail'
        : conflictBehavior === 'rename'
        ? 'rename'
        : 'replace';
    const url = `${graphClient.GRAPH_BASE}${basePath}/content?@microsoft.graph.conflictBehavior=${conflictParam}`;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      await waitWhilePaused(job);
      if (job.cancelled) throw new Error('Transfer cancelled by administrator');

      const token = await graphClient.getTokenForDrive(job.driveId);
      let res;
      try {
        res = await fetchWithTimeout(url, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/octet-stream',
          },
          body: buffer,
        });
      } catch (netErr) {
        if (attempt < MAX_RETRIES && !job.cancelled) {
          fileEntry.retries += 1;
          emit();
          await sleep(getRetryDelayMs(null, attempt));
          continue;
        }
        throw netErr;
      }

      if (res.status === 409 && conflictBehavior === 'skip') {
        fileEntry.status = 'skipped';
        fileEntry.percent = 100;
        job.skippedFiles += 1;
        recordBytesTransferred(job, fileSize);
        emit();
        return;
      }

      const retryable = res.status === 429 || res.status === 401 || res.status >= 500;
      if (!res.ok && retryable && attempt < MAX_RETRIES) {
        fileEntry.retries += 1;
        emit();
        await sleep(getRetryDelayMs(res, attempt));
        continue;
      }

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Upload failed (${res.status}): ${text.slice(0, 180)}`);
      }

      fileEntry.transferredBytes = fileSize;
      fileEntry.percent = 100;
      fileEntry.status = 'completed';
      recordBytesTransferred(job, fileSize);
      job.completedFiles += 1;
      emit();
      return;
    }
  }

  // Large file (>= 4 MB): Resumable Upload Session with 10 MiB chunks
  const sessionBody = {
    item: {
      '@microsoft.graph.conflictBehavior':
        conflictBehavior === 'skip'
          ? 'fail'
          : conflictBehavior === 'rename'
          ? 'rename'
          : 'replace',
      name: fileEntry.name,
    },
  };

  let session;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      session = await graphClient.graphFetch(`${basePath}/createUploadSession`, {
        method: 'POST',
        body: JSON.stringify(sessionBody),
      });
      break;
    } catch (err) {
      if (err.status === 409 && conflictBehavior === 'skip') {
        fileEntry.status = 'skipped';
        fileEntry.percent = 100;
        job.skippedFiles += 1;
        recordBytesTransferred(job, fileSize);
        emit();
        return;
      }
      if ((err.status === 429 || err.status >= 500) && attempt < MAX_RETRIES) {
        fileEntry.retries += 1;
        emit();
        await sleep(getRetryDelayMs(null, attempt));
        continue;
      }
      throw err;
    }
  }

  const uploadUrl = session.uploadUrl;
  const handle = await fs.promises.open(fileEntry.localPath, 'r');
  try {
    let offset = 0;
    while (offset < fileSize) {
      await waitWhilePaused(job);
      if (job.cancelled) throw new Error('Transfer cancelled by administrator');

      const len = Math.min(CHUNK_SIZE, fileSize - offset);
      const buf = Buffer.alloc(len);
      await handle.read(buf, 0, len, offset);

      let chunkDone = false;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
          const res = await fetchWithTimeout(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Length': String(len),
              'Content-Range': `bytes ${offset}-${offset + len - 1}/${fileSize}`,
            },
            body: buf,
          });
          if (res.ok || res.status === 202 || res.status === 201 || res.status === 200) {
            chunkDone = true;
            break;
          }
          const retryable = res.status === 429 || res.status >= 500;
          if (retryable && attempt < MAX_RETRIES) {
            fileEntry.retries += 1;
            emit();
            await sleep(getRetryDelayMs(res, attempt));
            continue;
          }
          const errTxt = await res.text();
          throw new Error(`Chunk failed (${res.status}): ${errTxt.slice(0, 160)}`);
        } catch (err) {
          if (attempt < MAX_RETRIES && !job.cancelled) {
            fileEntry.retries += 1;
            emit();
            await sleep(getRetryDelayMs(null, attempt));
          } else {
            throw err;
          }
        }
      }

      if (!chunkDone) throw new Error('Chunk upload exhausted retries');

      offset += len;
      fileEntry.transferredBytes = offset;
      fileEntry.percent = Math.min(100, Math.round((offset / fileSize) * 100));
      recordBytesTransferred(job, len);
      emit();
    }

    fileEntry.status = 'completed';
    fileEntry.percent = 100;
    job.completedFiles += 1;
    emit();
  } finally {
    await handle.close();
  }
}

async function runWorkerPool(items, concurrency, workerFn) {
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      await workerFn(items[idx]);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () =>
    next()
  );
  await Promise.all(workers);
}

async function startTransfer(
  { sourcePaths, driveId, destinationParentId, destinationLabel, conflictBehavior },
  onProgress
) {
  if (activeJob && activeJob.status === 'running') {
    throw new Error('A transfer job is already running. Pause or cancel it first.');
  }

  const { files: rawFiles, warnings } = await localFs.collectFilesRecursive(sourcePaths);
  const files = [];
  for (const f of rawFiles) {
    if (isJunkFile(f.name)) {
      warnings.push(`Skipped system/lock file: ${f.relativePath}`);
    } else {
      files.push(f);
    }
  }

  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

  const job = {
    id: `job-${Date.now()}`,
    status: 'running',
    driveId,
    destinationParentId: destinationParentId || 'root',
    destinationLabel: destinationLabel || 'SharePoint / OneDrive',
    conflictBehavior: conflictBehavior || 'replace',
    paused: false,
    cancelled: false,
    pausedAt: null,
    pausedDurationMs: 0,
    startedAt: Date.now(),
    speedSamples: [],
    totalFiles: files.length,
    completedFiles: 0,
    failedFiles: 0,
    skippedFiles: 0,
    totalBytes,
    transferredBytes: 0,
    warnings,
    files: files.map((f, idx) => ({
      id: `f-${idx}`,
      localPath: f.localPath,
      relativePath: f.relativePath,
      name: f.name,
      size: f.size,
      transferredBytes: 0,
      percent: 0,
      status: 'queued',
      error: null,
      retries: 0,
    })),
  };

  activeJob = job;
  const emit = createThrottledEmitter(job, onProgress);
  emit(true);

  (async () => {
    const folderPromiseCache = new Map();
    folderPromiseCache.set('', Promise.resolve(job.destinationParentId));

    const getOrCreateFolder = (relDir) => {
      if (!folderPromiseCache.has(relDir)) {
        folderPromiseCache.set(
          relDir,
          graphClient.ensureFolderPath(job.driveId, job.destinationParentId, relDir)
        );
      }
      return folderPromiseCache.get(relDir);
    };

    await runWorkerPool(job.files, CONCURRENCY, async (fileEntry) => {
      await waitWhilePaused(job);
      if (job.cancelled) {
        fileEntry.status = 'cancelled';
        return;
      }

      fileEntry.status = 'uploading';
      emit();

      try {
        const relDir = path.posix.dirname(fileEntry.relativePath.replace(/\\/g, '/'));
        const normalizedRelDir = relDir === '.' ? '' : relDir;
        const targetParentId = await getOrCreateFolder(normalizedRelDir);
        await uploadFileLive(job, fileEntry, targetParentId, job.conflictBehavior, emit);
      } catch (err) {
        if (job.cancelled) {
          fileEntry.status = 'cancelled';
        } else {
          fileEntry.status = 'failed';
          fileEntry.error = err.message || 'Unknown upload error';
          job.failedFiles += 1;
        }
        emit();
      }
    });

    job.status = job.cancelled
      ? 'cancelled'
      : job.failedFiles > 0
      ? 'completed_with_errors'
      : 'completed';
    emit(true);
  })();

  return buildProgressSnapshot(job);
}

function pauseTransfer() {
  if (activeJob && activeJob.status === 'running' && !activeJob.paused) {
    activeJob.paused = true;
    activeJob.pausedAt = Date.now();
    activeJob.status = 'paused';
    return buildProgressSnapshot(activeJob);
  }
  return null;
}

function resumeTransfer() {
  if (activeJob && activeJob.paused) {
    if (activeJob.pausedAt) {
      activeJob.pausedDurationMs += Date.now() - activeJob.pausedAt;
      activeJob.pausedAt = null;
    }
    activeJob.paused = false;
    activeJob.status = 'running';
    return buildProgressSnapshot(activeJob);
  }
  return null;
}

function cancelTransfer() {
  if (activeJob && (activeJob.status === 'running' || activeJob.status === 'paused')) {
    activeJob.cancelled = true;
    activeJob.paused = false;
    activeJob.status = 'cancelling';
    return buildProgressSnapshot(activeJob);
  }
  return null;
}

async function collectCloudFilesRecursive(driveId, items) {
  const files = [];
  const warnings = [];

  async function walk(item, relativeBase) {
    if (item.isDirectory) {
      let listing;
      try {
        listing = await graphClient.listDriveChildren(driveId, item.id);
      } catch (err) {
        warnings.push(`Cannot list cloud folder ${item.name}: ${err.message}`);
        return;
      }
      for (const child of listing.entries) {
        await walk(
          child,
          relativeBase ? path.join(relativeBase, child.name) : child.name
        );
      }
    } else {
      files.push({
        itemId: item.id,
        name: item.name,
        relativePath: relativeBase,
        size: item.size || 0,
      });
    }
  }

  for (const item of items) {
    await walk(item, item.name);
  }
  return { files, warnings };
}

function resolveUniqueLocalPath(targetPath) {
  if (!fs.existsSync(targetPath)) return targetPath;
  const dir = path.dirname(targetPath);
  const ext = path.extname(targetPath);
  const base = path.basename(targetPath, ext);
  let counter = 1;
  while (fs.existsSync(path.join(dir, `${base} (${counter})${ext}`))) {
    counter += 1;
  }
  return path.join(dir, `${base} (${counter})${ext}`);
}

async function downloadFileLive(job, fileEntry, targetLocalDir, conflictBehavior, emit) {
  let destPath = path.join(targetLocalDir, fileEntry.relativePath);
  await fs.promises.mkdir(path.dirname(destPath), { recursive: true });

  if (fs.existsSync(destPath)) {
    if (conflictBehavior === 'skip') {
      fileEntry.status = 'skipped';
      fileEntry.percent = 100;
      job.skippedFiles += 1;
      recordBytesTransferred(job, fileEntry.size);
      emit();
      return;
    }
    if (conflictBehavior === 'rename') {
      destPath = resolveUniqueLocalPath(destPath);
    }
  }

  const url = `${graphClient.GRAPH_BASE}/drives/${encodeURIComponent(
    job.driveId
  )}/items/${encodeURIComponent(fileEntry.itemId)}/content`;

  let res;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const token = await graphClient.getTokenForDrive(job.driveId);
    res = await fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) break;
    const retryable = res.status === 429 || res.status === 401 || res.status >= 500;
    if (retryable && attempt < MAX_RETRIES) {
      fileEntry.retries += 1;
      emit();
      await sleep(getRetryDelayMs(res, attempt));
      continue;
    }
    const text = await res.text();
    throw new Error(`Download failed (${res.status}): ${text.slice(0, 180)}`);
  }

  const totalSize = fileEntry.size || Number(res.headers.get('content-length') || 0);
  const writeStream = fs.createWriteStream(destPath);
  const reader = res.body.getReader();

  try {
    let received = 0;
    while (true) {
      await waitWhilePaused(job);
      if (job.cancelled) {
        writeStream.destroy();
        throw new Error('Download cancelled by administrator');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.length > 0) {
        await new Promise((resolve, reject) => {
          writeStream.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
        });
        received += value.length;
        fileEntry.transferredBytes = received;
        fileEntry.percent =
          totalSize > 0 ? Math.min(100, Math.round((received / totalSize) * 100)) : 100;
        recordBytesTransferred(job, value.length);
        emit();
      }
    }
    await new Promise((resolve, reject) => {
      writeStream.end((err) => (err ? reject(err) : resolve()));
    });
    fileEntry.status = 'completed';
    fileEntry.percent = 100;
    job.completedFiles += 1;
    emit();
  } catch (err) {
    try {
      writeStream.destroy();
    } catch {
      // ignore
    }
    throw err;
  }
}

async function startDownload(
  { driveId, items, destinationLocalPath, destinationLabel, conflictBehavior },
  onProgress
) {
  if (activeJob && activeJob.status === 'running') {
    throw new Error('A transfer job is already running. Pause or cancel it first.');
  }

  const { files, warnings } = await collectCloudFilesRecursive(driveId, items);
  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

  const job = {
    id: `dl-${Date.now()}`,
    direction: 'download',
    status: 'running',
    driveId,
    destinationLabel: destinationLabel || destinationLocalPath,
    conflictBehavior: conflictBehavior || 'replace',
    paused: false,
    cancelled: false,
    pausedAt: null,
    pausedDurationMs: 0,
    startedAt: Date.now(),
    speedSamples: [],
    totalFiles: files.length,
    completedFiles: 0,
    failedFiles: 0,
    skippedFiles: 0,
    totalBytes,
    transferredBytes: 0,
    warnings,
    files: files.map((f, idx) => ({
      id: `dl-f-${idx}`,
      itemId: f.itemId,
      relativePath: f.relativePath,
      name: f.name,
      size: f.size,
      transferredBytes: 0,
      percent: 0,
      status: 'queued',
      error: null,
      retries: 0,
    })),
  };

  activeJob = job;
  const emit = createThrottledEmitter(job, onProgress);
  emit(true);

  (async () => {
    await runWorkerPool(job.files, CONCURRENCY, async (fileEntry) => {
      await waitWhilePaused(job);
      if (job.cancelled) {
        fileEntry.status = 'cancelled';
        return;
      }

      fileEntry.status = 'uploading';
      emit();

      try {
        await downloadFileLive(
          job,
          fileEntry,
          destinationLocalPath,
          job.conflictBehavior,
          emit
        );
      } catch (err) {
        if (job.cancelled) {
          fileEntry.status = 'cancelled';
        } else {
          fileEntry.status = 'failed';
          fileEntry.error = err.message || 'Unknown download error';
          job.failedFiles += 1;
        }
        emit();
      }
    });

    job.status = job.cancelled
      ? 'cancelled'
      : job.failedFiles > 0
      ? 'completed_with_errors'
      : 'completed';
    emit(true);
  })();

  return buildProgressSnapshot(job);
}

module.exports = {
  startTransfer,
  startDownload,
  pauseTransfer,
  resumeTransfer,
  cancelTransfer,
};
