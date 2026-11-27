const fs = require('fs');
const path = require('path');
const localFs = require('./localFs.cjs');
const graphAuth = require('./graphAuth.cjs');
const graphClient = require('./graphClient.cjs');

const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MiB (multiple of 320 KiB for Graph API)
const SIMPLE_UPLOAD_LIMIT = 4 * 1024 * 1024; // 4 MiB

let activeJob = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitWhilePaused(job) {
  while (job.paused && !job.cancelled) {
    await sleep(200);
  }
}

function buildProgressSnapshot(job) {
  const now = Date.now();
  const elapsedMs = Math.max(1, now - job.startedAt - job.pausedDurationMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const speedBytesPerSec =
    job.transferredBytes > 0 ? Math.round((job.transferredBytes / elapsedMs) * 1000) : 0;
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
    warnings: job.warnings,
    files: job.files.map((f) => ({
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

async function uploadFileLive(job, fileEntry, targetParentId, conflictBehavior, emit) {
  const fileSize = fileEntry.size;
  const fileName = encodeURIComponent(fileEntry.name);
  const basePath =
    !targetParentId || targetParentId === 'root'
      ? `/drives/${encodeURIComponent(job.driveId)}/root:/${fileName}:`
      : `/drives/${encodeURIComponent(job.driveId)}/items/${encodeURIComponent(targetParentId)}:/${fileName}:`;

  if (fileSize < SIMPLE_UPLOAD_LIMIT) {
    const token = await graphClient.getTokenForDrive(job.driveId);
    const buffer = await fs.promises.readFile(fileEntry.localPath);
    const conflictParam =
      conflictBehavior === 'skip'
        ? 'fail'
        : conflictBehavior === 'rename'
        ? 'rename'
        : 'replace';

    const url = `${graphClient.GRAPH_BASE}${basePath}/content?@microsoft.graph.conflictBehavior=${conflictParam}`;
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: buffer,
    });

    if (res.status === 409 && conflictBehavior === 'skip') {
      fileEntry.status = 'skipped';
      fileEntry.percent = 100;
      job.skippedFiles += 1;
      job.transferredBytes += fileSize;
      emit();
      return;
    }

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Upload failed (${res.status}): ${text.slice(0, 180)}`);
    }

    fileEntry.transferredBytes = fileSize;
    fileEntry.percent = 100;
    fileEntry.status = 'completed';
    job.transferredBytes += fileSize;
    job.completedFiles += 1;
    emit();
    return;
  }

  // Large file (>= 4 MB): Resumable Upload Session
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
  try {
    session = await graphClient.graphFetch(`${basePath}/createUploadSession`, {
      method: 'POST',
      body: JSON.stringify(sessionBody),
    });
  } catch (err) {
    if (err.status === 409 && conflictBehavior === 'skip') {
      fileEntry.status = 'skipped';
      fileEntry.percent = 100;
      job.skippedFiles += 1;
      job.transferredBytes += fileSize;
      emit();
      return;
    }
    throw err;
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

      let attempt = 0;
      let chunkDone = false;
      while (!chunkDone) {
        try {
          const res = await fetch(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Length': String(len),
              'Content-Range': `bytes ${offset}-${offset + len - 1}/${fileSize}`,
            },
            body: buf,
          });
          if (!res.ok && res.status !== 202 && res.status !== 201 && res.status !== 200) {
            const errTxt = await res.text();
            const retryable = res.status === 429 || res.status >= 500;
            if (retryable && attempt < 3) {
              attempt += 1;
              fileEntry.retries += 1;
              emit();
              await sleep(1000 * Math.pow(2, attempt));
              continue;
            }
            throw new Error(`Chunk failed (${res.status}): ${errTxt.slice(0, 160)}`);
          }
          chunkDone = true;
        } catch (err) {
          if (attempt < 3 && !job.cancelled) {
            attempt += 1;
            fileEntry.retries += 1;
            emit();
            await sleep(1000 * Math.pow(2, attempt));
          } else {
            throw err;
          }
        }
      }

      offset += len;
      fileEntry.transferredBytes = offset;
      fileEntry.percent = Math.min(100, Math.round((offset / fileSize) * 100));
      job.transferredBytes += len;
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

async function startTransfer({ sourcePaths, driveId, destinationParentId, destinationLabel, conflictBehavior }, onProgress) {
  if (activeJob && activeJob.status === 'running') {
    throw new Error('A transfer job is already running. Pause or cancel it first.');
  }

  const { files, warnings } = await localFs.collectFilesRecursive(sourcePaths);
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
  const emit = () => onProgress(buildProgressSnapshot(job));
  emit();

  (async () => {
    const folderCache = new Map();
    folderCache.set('', job.destinationParentId);

    for (const fileEntry of job.files) {
      await waitWhilePaused(job);
      if (job.cancelled) {
        fileEntry.status = 'cancelled';
        continue;
      }

      fileEntry.status = 'uploading';
      emit();

      try {
        const relDir = path.posix.dirname(fileEntry.relativePath.replace(/\\/g, '/'));
        const normalizedRelDir = relDir === '.' ? '' : relDir;
        let targetParentId = folderCache.get(normalizedRelDir);

        if (!targetParentId) {
          targetParentId = await graphClient.ensureFolderPath(
            job.driveId,
            job.destinationParentId,
            normalizedRelDir
          );
          folderCache.set(normalizedRelDir, targetParentId);
        }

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
    }

    job.status = job.cancelled
      ? 'cancelled'
      : job.failedFiles > 0
      ? 'completed_with_errors'
      : 'completed';
    emit();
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
      job.transferredBytes += fileEntry.size;
      emit();
      return;
    }
    if (conflictBehavior === 'rename') {
      destPath = resolveUniqueLocalPath(destPath);
    }
  }

  const token = await graphClient.getTokenForDrive(job.driveId);
  const url = `${graphClient.GRAPH_BASE}/drives/${encodeURIComponent(
    job.driveId
  )}/items/${encodeURIComponent(fileEntry.itemId)}/content`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Download failed (${res.status}): ${text.slice(0, 180)}`);
  }

  const totalSize =
    fileEntry.size || Number(res.headers.get('content-length') || 0);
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
        job.transferredBytes += value.length;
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
  const emit = () => onProgress(buildProgressSnapshot(job));
  emit();

  (async () => {
    for (const fileEntry of job.files) {
      await waitWhilePaused(job);
      if (job.cancelled) {
        fileEntry.status = 'cancelled';
        continue;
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
    }

    job.status = job.cancelled
      ? 'cancelled'
      : job.failedFiles > 0
      ? 'completed_with_errors'
      : 'completed';
    emit();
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
