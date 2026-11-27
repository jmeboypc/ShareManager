const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.tsv', '.log', '.xml',
  '.yml', '.yaml', '.ini', '.conf', '.cfg', '.ps1', '.psm1', '.psd1',
  '.bat', '.cmd', '.sh', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.py', '.html', '.htm', '.css', '.scss', '.sql', '.env', '.config',
  '.gitignore', '.editorconfig', '.reg', '.vbs'
]);

const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/**
 * List available Windows filesystem drives (local + mapped network/NAS drives).
 */
function getDrives() {
  return new Promise((resolve) => {
    const psScript =
      'Get-PSDrive -PSProvider FileSystem | Select-Object Name,Root,Description,DisplayRoot | ConvertTo-Json -Compress';
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 6000 },
      (err, stdout) => {
        const drives = [];
        if (!err && stdout && stdout.trim()) {
          try {
            const parsed = JSON.parse(stdout.trim());
            const list = Array.isArray(parsed) ? parsed : [parsed];
            for (const d of list) {
              if (!d || !d.Root) continue;
              const isNetwork = Boolean(d.DisplayRoot);
              drives.push({
                name: `${d.Name}:`,
                path: d.Root,
                label: d.DisplayRoot
                  ? `${d.Name}: (${d.DisplayRoot})`
                  : d.Description
                  ? `${d.Name}: (${d.Description})`
                  : `${d.Name}: Local Disk`,
                type: isNetwork ? 'network' : 'local',
                uncTarget: d.DisplayRoot || null,
              });
            }
          } catch {
            // Fall through to fallback
          }
        }

        if (drives.length === 0) {
          for (let code = 67; code <= 90; code++) {
            const letter = String.fromCharCode(code);
            const root = `${letter}:\\`;
            try {
              if (fs.existsSync(root)) {
                drives.push({
                  name: `${letter}:`,
                  path: root,
                  label: `${letter}: Drive`,
                  type: 'local',
                  uncTarget: null,
                });
              }
            } catch {
              // ignore inaccessible drive
            }
          }
        }

        const home = os.homedir();
        resolve({
          drives,
          quickAccess: [
            { name: 'Home', path: home },
            { name: 'Desktop', path: path.join(home, 'Desktop') },
            { name: 'Documents', path: path.join(home, 'Documents') },
            { name: 'Downloads', path: path.join(home, 'Downloads') },
          ].filter((q) => {
            try {
              return fs.existsSync(q.path);
            } catch {
              return false;
            }
          }),
        });
      }
    );
  });
}

/**
 * List directory contents (supports local paths and UNC \\server\share paths).
 */
async function listDir(dirPath) {
  const normalized = path.normalize(dirPath);
  const dirents = await fs.promises.readdir(normalized, { withFileTypes: true });

  const entries = await Promise.all(
    dirents.map(async (dirent) => {
      const fullPath = path.join(normalized, dirent.name);
      let isDirectory = dirent.isDirectory();
      let size = 0;
      let modifiedAt = null;
      let inaccessible = false;

      try {
        const stat = await fs.promises.stat(fullPath);
        isDirectory = stat.isDirectory();
        size = isDirectory ? 0 : stat.size;
        modifiedAt = stat.mtime.toISOString();
      } catch {
        inaccessible = true;
      }

      const ext = isDirectory ? '' : path.extname(dirent.name).toLowerCase();
      return {
        name: dirent.name,
        path: fullPath,
        isDirectory,
        size,
        modifiedAt,
        extension: ext,
        inaccessible,
      };
    })
  );

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  const parentPath = path.dirname(normalized);
  return {
    currentPath: normalized,
    parentPath: parentPath !== normalized ? parentPath : null,
    entries,
  };
}

/**
 * Read safe preview metadata + content for a local or SAN/NAS file.
 */
async function previewFile(filePath) {
  const normalized = path.normalize(filePath);
  const stat = await fs.promises.stat(normalized);
  const name = path.basename(normalized);
  const ext = path.extname(name).toLowerCase();

  const base = {
    name,
    path: normalized,
    size: stat.size,
    createdAt: stat.birthtime.toISOString(),
    modifiedAt: stat.mtime.toISOString(),
    extension: ext,
    isDirectory: stat.isDirectory(),
  };

  if (stat.isDirectory()) {
    return { ...base, kind: 'folder' };
  }

  if (IMAGE_MIME[ext]) {
    if (stat.size > 8 * 1024 * 1024) {
      return {
        ...base,
        kind: 'binary',
        message: 'Image exceeds 8 MB inline preview limit.',
      };
    }
    const buf = await fs.promises.readFile(normalized);
    return {
      ...base,
      kind: 'image',
      dataUrl: `data:${IMAGE_MIME[ext]};base64,${buf.toString('base64')}`,
    };
  }

  if (TEXT_EXTENSIONS.has(ext) || stat.size === 0) {
    const maxBytes = 128 * 1024;
    const toRead = Math.min(stat.size, maxBytes);
    const handle = await fs.promises.open(normalized, 'r');
    try {
      const buffer = Buffer.alloc(toRead);
      await handle.read(buffer, 0, toRead, 0);
      return {
        ...base,
        kind: 'text',
        content: buffer.toString('utf8'),
        truncated: stat.size > maxBytes,
      };
    } finally {
      await handle.close();
    }
  }

  return {
    ...base,
    kind: 'binary',
    message: 'Binary or Office document — metadata preview available.',
  };
}

/**
 * Recursively collect all files from selected local/UNC paths for transfer.
 */
async function collectFilesRecursive(sourcePaths) {
  const files = [];
  const warnings = [];

  async function walk(currentPath, relativeBase) {
    let stat;
    try {
      stat = await fs.promises.stat(currentPath);
    } catch (err) {
      warnings.push(`Cannot access ${currentPath}: ${err.message}`);
      return;
    }

    if (stat.isDirectory()) {
      let children;
      try {
        children = await fs.promises.readdir(currentPath, { withFileTypes: true });
      } catch (err) {
        warnings.push(`Cannot read folder ${currentPath}: ${err.message}`);
        return;
      }
      for (const child of children) {
        await walk(
          path.join(currentPath, child.name),
          relativeBase ? `${relativeBase}/${child.name}` : child.name
        );
      }
    } else if (stat.isFile()) {
      files.push({
        localPath: currentPath,
        relativePath: relativeBase,
        name: path.basename(currentPath),
        size: stat.size,
      });
    }
  }

  for (const src of sourcePaths) {
    const baseName = path.basename(src);
    await walk(src, baseName);
  }

  return { files, warnings };
}

module.exports = {
  getDrives,
  listDir,
  previewFile,
  collectFilesRecursive,
};
