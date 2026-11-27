const fs = require('fs');
const path = require('path');
const { app, safeStorage, shell } = require('electron');
const {
  PublicClientApplication,
  ConfidentialClientApplication,
} = require('@azure/msal-node');

const GRAPH_SCOPES = [
  'User.Read',
  'Sites.ReadWrite.All',
  'Files.ReadWrite.All',
  'User.ReadBasic.All',
];

let pca = null;
let cca = null;
let currentAccount = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'sharemanager-config.json');
}

function getSecretPath() {
  return path.join(app.getPath('userData'), 'sharemanager-secret.bin');
}

function getCachePath() {
  return path.join(app.getPath('userData'), 'msal-cache.bin');
}

function getLegacyCachePath() {
  return path.join(app.getPath('userData'), 'msal-cache.json');
}

function loadSecret() {
  try {
    const p = getSecretPath();
    if (fs.existsSync(p) && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(fs.readFileSync(p));
    }
  } catch {
    // ignore
  }
  return '';
}

function saveSecret(secret) {
  const p = getSecretPath();
  if (!secret) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
    cca = null;
    return;
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows DPAPI encryption is unavailable to store the Client Secret safely.');
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, safeStorage.encryptString(secret));
  cca = null;
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      clientId: parsed.clientId || '',
      tenantId: parsed.tenantId || 'organizations',
    };
  } catch {
    return {
      clientId: '',
      tenantId: 'organizations',
    };
  }
}

function saveConfig(partial) {
  const prev = loadConfig();
  const next = {
    clientId: partial.clientId !== undefined ? partial.clientId.trim() : prev.clientId,
    tenantId:
      partial.tenantId !== undefined ? partial.tenantId.trim() || 'organizations' : prev.tenantId,
  };
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf8');

  if (partial.clientSecret !== undefined) {
    saveSecret(partial.clientSecret.trim());
  }

  if (next.clientId !== prev.clientId || next.tenantId !== prev.tenantId) {
    pca = null;
    cca = null;
    currentAccount = null;
  }
  return next;
}

function createCachePlugin() {
  const cachePath = getCachePath();
  const legacyPath = getLegacyCachePath();

  return {
    beforeCacheAccess: async (cacheContext) => {
      try {
        if (fs.existsSync(cachePath) && safeStorage.isEncryptionAvailable()) {
          const encrypted = fs.readFileSync(cachePath);
          const decrypted = safeStorage.decryptString(encrypted);
          cacheContext.tokenCache.deserialize(decrypted);
        } else if (fs.existsSync(legacyPath)) {
          const raw = fs.readFileSync(legacyPath, 'utf8');
          cacheContext.tokenCache.deserialize(raw);
          if (safeStorage.isEncryptionAvailable()) {
            fs.mkdirSync(path.dirname(cachePath), { recursive: true });
            fs.writeFileSync(cachePath, safeStorage.encryptString(raw));
          }
          fs.unlinkSync(legacyPath);
        }
      } catch {
        // ignore unreadable/corrupt cache
      }
    },
    afterCacheAccess: async (cacheContext) => {
      if (cacheContext.cacheHasChanged) {
        try {
          if (safeStorage.isEncryptionAvailable()) {
            fs.mkdirSync(path.dirname(cachePath), { recursive: true });
            const encrypted = safeStorage.encryptString(cacheContext.tokenCache.serialize());
            fs.writeFileSync(cachePath, encrypted);
          }
          if (fs.existsSync(legacyPath)) {
            fs.unlinkSync(legacyPath);
          }
        } catch {
          // ignore cache write error
        }
      }
    },
  };
}

function getMsalClient() {
  const cfg = loadConfig();
  if (!cfg.clientId) {
    throw new Error(
      'Entra ID Client ID is not configured. Open "Entra ID Setup" to enter your App Registration Client ID.'
    );
  }
  if (!pca) {
    pca = new PublicClientApplication({
      auth: {
        clientId: cfg.clientId,
        authority: `https://login.microsoftonline.com/${cfg.tenantId || 'organizations'}`,
      },
      cache: {
        cachePlugin: createCachePlugin(),
      },
    });
  }
  return pca;
}

function getConfidentialClient() {
  const cfg = loadConfig();
  const secret = loadSecret();
  const resolvedTenant =
    cfg.tenantId && cfg.tenantId !== 'organizations'
      ? cfg.tenantId
      : currentAccount?.tenantId || '';
  if (!cfg.clientId || !resolvedTenant || !secret) {
    return null;
  }
  if (!cca) {
    cca = new ConfidentialClientApplication({
      auth: {
        clientId: cfg.clientId,
        authority: `https://login.microsoftonline.com/${resolvedTenant}`,
        clientSecret: secret,
      },
    });
  }
  return cca;
}

async function restoreAccount() {
  const cfg = loadConfig();
  if (!cfg.clientId) return null;
  try {
    const client = getMsalClient();
    const accounts = await client.getTokenCache().getAllAccounts();
    currentAccount = accounts[0] || null;
    return currentAccount;
  } catch {
    return null;
  }
}

async function getAuthState() {
  const cfg = loadConfig();
  const hasSecret = Boolean(loadSecret());

  if (!currentAccount && cfg.clientId) {
    await restoreAccount();
  }

  return {
    clientId: cfg.clientId,
    tenantId: cfg.tenantId,
    hasClientSecret: hasSecret,
    signedIn: Boolean(currentAccount),
    account: currentAccount
      ? {
          name: currentAccount.name || currentAccount.username,
          username: currentAccount.username,
          tenantId: currentAccount.tenantId,
        }
      : null,
  };
}

async function signInInteractive() {
  const client = getMsalClient();
  const result = await client.acquireTokenInteractive({
    scopes: GRAPH_SCOPES,
    prompt: 'select_account',
    openBrowser: async (url) => {
      await shell.openExternal(url);
    },
    successTemplate:
      '<html><body style="font-family:Segoe UI,sans-serif;padding:40px;text-align:center;"><h2>Signed in to ShareManager</h2><p>You can close this browser tab and return to ShareManager.</p></body></html>',
    errorTemplate:
      '<html><body style="font-family:Segoe UI,sans-serif;padding:40px;text-align:center;"><h2>Sign-in failed</h2><p>{{error}}</p></body></html>',
  });
  currentAccount = result.account;
  return getAuthState();
}

async function signInDeviceCode(onDeviceCode) {
  const client = getMsalClient();
  const result = await client.acquireTokenByDeviceCode({
    scopes: GRAPH_SCOPES,
    deviceCodeCallback: (response) => {
      if (onDeviceCode) {
        onDeviceCode({
          userCode: response.userCode,
          verificationUri: response.verificationUri,
          message: response.message,
          expiresIn: response.expiresIn,
        });
      }
    },
  });
  currentAccount = result.account;
  return getAuthState();
}

async function signOut() {
  const cfg = loadConfig();
  if (cfg.clientId && currentAccount) {
    try {
      const client = getMsalClient();
      await client.getTokenCache().removeAccount(currentAccount);
    } catch {
      // ignore
    }
  }
  for (const p of [getCachePath(), getLegacyCachePath()]) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore
    }
  }
  currentAccount = null;
  return getAuthState();
}

async function clearClientSecret() {
  saveSecret('');
  return getAuthState();
}

async function getAccessToken() {
  const client = getMsalClient();
  if (!currentAccount) {
    await restoreAccount();
  }
  if (!currentAccount) {
    throw new Error('Not signed in. Please sign in as a Microsoft 365 Admin first.');
  }
  const result = await client.acquireTokenSilent({
    account: currentAccount,
    scopes: GRAPH_SCOPES,
  });
  return result.accessToken;
}

async function getAppOnlyToken() {
  const client = getConfidentialClient();
  if (!client) return null;
  const result = await client.acquireTokenByClientCredential({
    scopes: ['https://graph.microsoft.com/.default'],
  });
  return result?.accessToken || null;
}

module.exports = {
  loadConfig,
  saveConfig,
  getAuthState,
  signInInteractive,
  signInDeviceCode,
  signOut,
  clearClientSecret,
  getAccessToken,
  getAppOnlyToken,
};
