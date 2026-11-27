const path = require('path');
const graphAuth = require('./graphAuth.cjs');

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';

// Remember drives that require App-Only access so we don't repeat 403s
const appOnlyDriveIds = new Set();

function shouldUseAppOnly(endpoint, options) {
  if (options.useAppOnly) return true;
  for (const drvId of appOnlyDriveIds) {
    if (endpoint.includes(`/drives/${encodeURIComponent(drvId)}`)) {
      return true;
    }
  }
  return false;
}

async function graphFetch(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${GRAPH_BASE}${endpoint}`;
  const preferAppOnly = shouldUseAppOnly(endpoint, options);

  let token = null;
  if (preferAppOnly) {
    token = await graphAuth.getAppOnlyToken().catch(() => null);
  }
  if (!token) {
    token = await graphAuth.getAccessToken();
  }

  let res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  // Automatic App-Only fallback on 403 Access Denied when a Client Secret is configured
  if (res.status === 403 && !preferAppOnly) {
    const appToken = await graphAuth.getAppOnlyToken().catch(() => null);
    if (appToken) {
      res = await fetch(url, {
        ...options,
        headers: {
          Authorization: `Bearer ${appToken}`,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });
    }
  }

  if (!res.ok) {
    let errMsg = `Graph API ${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.error?.message) errMsg = body.error.message;
    } catch {
      // ignore json parse error
    }
    const err = new Error(errMsg);
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) return null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}

/**
 * Follow @odata.nextLink across Graph pages up to maxPages.
 */
async function graphFetchAllPages(endpoint, options = {}, maxPages = 15) {
  const items = [];
  let nextUrl = endpoint;
  let page = 0;

  while (nextUrl && page < maxPages) {
    const data = await graphFetch(nextUrl, options);
    if (Array.isArray(data?.value)) {
      items.push(...data.value);
    }
    nextUrl = data?.['@odata.nextLink'] || null;
    page += 1;
  }

  return items;
}

async function listSites(search = '') {
  const q = search.trim() ? encodeURIComponent(search.trim()) : '*';
  const rawSites = await graphFetchAllPages(`/sites?search=${q}&$top=100`, {}, 10);
  const list = rawSites
    .filter((s) => {
      const url = (s.webUrl || '').toLowerCase();
      return !url.includes('-my.sharepoint.com') && !url.includes('/personal/');
    })
    .map((s) => ({
      id: s.id,
      displayName: s.displayName || s.name || 'SharePoint Site',
      name: s.name || s.displayName,
      webUrl: s.webUrl,
      description: s.description || '',
    }));

  if (list.length === 0 && !search.trim()) {
    try {
      const rootSite = await graphFetch('/sites/root');
      if (rootSite?.id) {
        list.push({
          id: rootSite.id,
          displayName: rootSite.displayName || 'Root SharePoint Site',
          name: rootSite.name || 'root',
          webUrl: rootSite.webUrl,
          description: rootSite.description || '',
        });
      }
    } catch {
      // ignore fallback error
    }
  }

  list.sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
  );
  return list;
}

async function listSiteDrives(siteId) {
  const data = await graphFetch(`/sites/${encodeURIComponent(siteId)}/drives`);
  return (data.value || []).map((d) => ({
    id: d.id,
    name: d.name,
    driveType: d.driveType,
    webUrl: d.webUrl,
  }));
}

async function listUsers(search = '') {
  const q = search.trim();
  if (q) {
    const safeQ = q.replace(/"/g, '\\"');
    try {
      const searched = await graphFetch(
        `/users?$search="displayName:${encodeURIComponent(safeQ)}" OR "userPrincipalName:${encodeURIComponent(safeQ)}"&$select=id,displayName,userPrincipalName,mail,jobTitle&$top=50`,
        { headers: { ConsistencyLevel: 'eventual' } }
      );
      return searched.value || [];
    } catch {
      const escaped = q.replace(/'/g, "''");
      const filtered = await graphFetch(
        `/users?$filter=startswith(displayName,'${escaped}') or startswith(userPrincipalName,'${escaped}')&$select=id,displayName,userPrincipalName,mail,jobTitle&$top=50`
      );
      return filtered.value || [];
    }
  }

  const users = await graphFetchAllPages(
    '/users?$select=id,displayName,userPrincipalName,mail,jobTitle,userType&$top=999',
    {},
    15
  );
  const members = users.filter((u) => u.userType !== 'Guest');
  members.sort((a, b) =>
    (a.displayName || '').localeCompare(b.displayName || '', undefined, {
      sensitivity: 'base',
    })
  );
  return members;
}

async function getUserDrive(userId) {
  const endpoint =
    userId === 'me' ? '/me/drive' : `/users/${encodeURIComponent(userId)}/drive`;
  const appToken =
    userId !== 'me' ? await graphAuth.getAppOnlyToken().catch((e) => ({ error: e.message })) : null;

  if (userId !== 'me' && appToken && typeof appToken === 'object' && appToken.error) {
    throw new Error(`App-Only token error: ${appToken.error}`);
  }

  if (userId !== 'me' && typeof appToken === 'string') {
    try {
      const payload = JSON.parse(
        Buffer.from(appToken.split('.')[1], 'base64url').toString('utf8')
      );
      const roles = Array.isArray(payload.roles) ? payload.roles : [];
      if (!roles.includes('Files.ReadWrite.All') && !roles.includes('Sites.ReadWrite.All')) {
        throw new Error(
          `App-Only token is missing Application permissions (found roles: ${
            roles.length ? roles.join(', ') : 'none'
          }). In Entra ID → API permissions → Add a permission → Microsoft Graph → Application permissions, add Files.ReadWrite.All, Sites.ReadWrite.All, User.Read.All and click "Grant admin consent".`
        );
      }
    } catch (e) {
      if (e.message.startsWith('App-Only token is missing')) throw e;
    }
  }

  try {
    const d = await graphFetch(endpoint, { useAppOnly: userId !== 'me' && Boolean(appToken) });
    if (userId !== 'me' && d?.id) {
      appOnlyDriveIds.add(d.id);
    }
    return {
      id: d.id,
      name: d.name || 'OneDrive',
      driveType: d.driveType || 'business',
      webUrl: d.webUrl,
    };
  } catch (err) {
    const modeLabel = userId !== 'me' && appToken ? 'App-Only' : 'Delegated';
    if (err.status === 403 || /access denied/i.test(err.message)) {
      throw new Error(
        `[${modeLabel}] Access denied (${err.message}). Ensure Application permissions (User.Read.All, Sites.ReadWrite.All, Files.ReadWrite.All) have Admin Consent in Entra ID.`
      );
    }
    throw new Error(
      `[${modeLabel}] ${err.message} (HTTP ${err.status || '?'})`
    );
  }
}

async function getTokenForDrive(driveId) {
  if (appOnlyDriveIds.has(driveId)) {
    const appToken = await graphAuth.getAppOnlyToken().catch(() => null);
    if (appToken) return appToken;
  }
  return graphAuth.getAccessToken();
}

async function listDriveChildren(driveId, itemId = 'root') {
  const isRoot = !itemId || itemId === 'root';
  const currentMeta = await graphFetch(
    isRoot
      ? `/drives/${encodeURIComponent(driveId)}/root`
      : `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`
  );

  const rawChildren = await graphFetchAllPages(
    isRoot
      ? `/drives/${encodeURIComponent(driveId)}/root/children?$top=200`
      : `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}/children?$top=200`,
    {},
    20
  );

  const entries = rawChildren.map((item) => ({
    id: item.id,
    name: item.name,
    isDirectory: Boolean(item.folder),
    size: item.size || 0,
    modifiedAt: item.lastModifiedDateTime || null,
    webUrl: item.webUrl,
    extension: item.folder ? '' : path.extname(item.name).toLowerCase(),
  }));

  entries.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  return {
    driveId,
    currentItem: {
      id: currentMeta.id,
      name: currentMeta.name || 'Root',
      webUrl: currentMeta.webUrl,
      parentId: currentMeta.parentReference?.id || null,
    },
    entries,
  };
}

async function createFolder(driveId, parentId = 'root', folderName) {
  const isRoot = !parentId || parentId === 'root';
  const endpoint = isRoot
    ? `/drives/${encodeURIComponent(driveId)}/root/children`
    : `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(parentId)}/children`;

  return graphFetch(endpoint, {
    method: 'POST',
    body: JSON.stringify({
      name: folderName,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'rename',
    }),
  });
}

async function ensureFolderPath(driveId, rootParentId, relativeDir) {
  if (!relativeDir || relativeDir === '.') return rootParentId || 'root';
  const segments = relativeDir.split('/').filter(Boolean);
  let currentParentId = rootParentId || 'root';

  for (const segment of segments) {
    const listing = await listDriveChildren(driveId, currentParentId);
    const existing = listing.entries.find(
      (e) => e.isDirectory && e.name.toLowerCase() === segment.toLowerCase()
    );
    if (existing) {
      currentParentId = existing.id;
    } else {
      const created = await createFolder(driveId, currentParentId, segment);
      currentParentId = created.id;
    }
  }

  return currentParentId;
}

const TEXT_EXTS = new Set([
  '.txt', '.md', '.json', '.csv', '.tsv', '.log', '.xml', '.yml', '.yaml',
  '.ini', '.ps1', '.bat', '.sh', '.js', '.ts', '.py', '.html', '.css', '.sql',
]);
const IMG_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']);

async function previewFile(driveId, itemId) {
  const item = await graphFetch(
    `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`
  );
  const ext = item.folder ? '' : path.extname(item.name).toLowerCase();
  const base = {
    id: item.id,
    name: item.name,
    size: item.size || 0,
    modifiedAt: item.lastModifiedDateTime || null,
    webUrl: item.webUrl,
    extension: ext,
    isDirectory: Boolean(item.folder),
  };

  if (item.folder) return { ...base, kind: 'folder' };

  const downloadUrl = item['@microsoft.graph.downloadUrl'];
  if (downloadUrl && TEXT_EXTS.has(ext) && (item.size || 0) <= 128 * 1024) {
    const res = await fetch(downloadUrl);
    if (res.ok) {
      const text = await res.text();
      return { ...base, kind: 'text', content: text, truncated: false };
    }
  }

  if (downloadUrl && IMG_EXTS.has(ext) && (item.size || 0) <= 5 * 1024 * 1024) {
    const res = await fetch(downloadUrl);
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      const mime = ext === '.jpg' ? 'image/jpeg' : `image/${ext.slice(1)}`;
      return {
        ...base,
        kind: 'image',
        dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
      };
    }
  }

  return {
    ...base,
    kind: 'binary',
    message: 'Cloud item metadata loaded. Click "Open in Web" to view in SharePoint / OneDrive.',
  };
}

module.exports = {
  GRAPH_BASE,
  graphFetch,
  getTokenForDrive,
  listSites,
  listSiteDrives,
  listUsers,
  getUserDrive,
  listDriveChildren,
  createFolder,
  ensureFolderPath,
  previewFile,
};
