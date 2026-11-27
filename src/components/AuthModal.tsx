import { useEffect, useState } from 'react';
import { Copy, ExternalLink, KeyRound, Lock, LogOut, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AuthState, DeviceCodePrompt } from '../types';
import { GlassSurface } from './reactbits/GlassSurface';

interface AuthModalProps {
  open: boolean;
  authState: AuthState | null;
  onClose: () => void;
  onAuthUpdated: (next: AuthState) => void;
}

export function AuthModal({ open, authState, onClose, onAuthUpdated }: AuthModalProps) {
  const [clientId, setClientId] = useState(authState?.clientId || '');
  const [tenantId, setTenantId] = useState(authState?.tenantId || 'organizations');
  const [clientSecret, setClientSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deviceCode, setDeviceCode] = useState<DeviceCodePrompt | null>(null);

  useEffect(() => {
    if (authState) {
      setClientId(authState.clientId || '');
      setTenantId(authState.tenantId || 'organizations');
    }
  }, [authState, open]);

  useEffect(() => {
    const unsub = window.shareManager.onDeviceCodePrompt((prompt) => {
      setDeviceCode(prompt);
    });
    return unsub;
  }, []);

  if (!open) return null;

  const buildPayload = () => {
    const payload: { clientId?: string; tenantId?: string; clientSecret?: string } = {
      clientId,
      tenantId,
    };
    if (clientSecret.trim()) payload.clientSecret = clientSecret;
    return payload;
  };

  const handleSave = async () => {
    setError(null);
    const next = await window.shareManager.saveAuthConfig(buildPayload());
    setClientSecret('');
    onAuthUpdated(next);
  };

  const handleInteractiveSignIn = async () => {
    setError(null);
    setDeviceCode(null);
    setBusy(true);
    try {
      await window.shareManager.saveAuthConfig(buildPayload());
      setClientSecret('');
      const next = await window.shareManager.signInInteractive();
      onAuthUpdated(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeviceCodeSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      await window.shareManager.saveAuthConfig(buildPayload());
      setClientSecret('');
      const next = await window.shareManager.signInDeviceCode();
      setDeviceCode(null);
      onAuthUpdated(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    const next = await window.shareManager.signOut();
    onAuthUpdated(next);
  };

  const handleClearSecret = async () => {
    setError(null);
    const next = await window.shareManager.clearClientSecret();
    setClientSecret('');
    onAuthUpdated(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <GlassSurface
        borderRadius={20}
        blur={20}
        displace={0.5}
        backgroundOpacity={0.38}
        className="w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">
              Microsoft Entra ID Admin Sign-In
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Application (Client) ID
              </label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full rounded-xl border border-white/12 bg-slate-950/60 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-indigo-400/70 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Directory (Tenant) ID
              </label>
              <input
                type="text"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="w-full rounded-xl border border-white/12 bg-slate-950/60 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-indigo-400/70 focus:outline-none"
              />
            </div>
          </div>

          {/* Optional Client Secret for All-Users OneDrive access */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="font-medium text-slate-300">
                Client Secret <span className="text-slate-400">(Optional — unlocks all users’ OneDrives)</span>
              </label>
              {authState?.hasClientSecret && (
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                    <Lock className="h-3 w-3" />
                    Saved (DPAPI)
                  </span>
                  <button
                    type="button"
                    onClick={handleClearSecret}
                    title="Remove saved Client Secret"
                    className="flex items-center gap-0.5 text-[10px] text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
              )}
            </div>
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={
                authState?.hasClientSecret
                  ? 'Saved securely — leave blank to keep, or paste new secret…'
                  : 'Paste Client Secret Value to access any user’s OneDrive…'
              }
              className="w-full rounded-xl border border-white/12 bg-slate-950/60 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-sky-400/70 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/15 p-3 text-rose-200">
              {error}
            </div>
          )}

          {deviceCode && (
            <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 p-3.5 text-indigo-100">
              <div className="font-semibold">Device Code Sign-In</div>
              <p className="mt-1 text-indigo-200/80">
                Open the verification page and enter this one-time code:
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="rounded-lg border border-indigo-400/30 bg-slate-950/70 px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-indigo-200">
                  {deviceCode.userCode}
                </code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(deviceCode.userCode)}
                  className="flex items-center gap-1 rounded-lg border border-white/12 bg-white/10 px-2.5 py-1.5 font-medium text-white hover:bg-white/20"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => window.shareManager.openExternalUrl(deviceCode.verificationUri)}
                  className="flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1.5 font-medium text-white hover:bg-indigo-600"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Login Page
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !clientId.trim()}
              onClick={handleInteractiveSignIn}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-2.5 font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <KeyRound className="h-4 w-4" />
              {busy
                ? 'Waiting for sign-in…'
                : authState?.signedIn
                ? 'Re-sign in via Browser'
                : 'Sign in via Browser'}
            </button>
            <button
              type="button"
              disabled={busy || !clientId.trim()}
              onClick={handleDeviceCodeSignIn}
              className="rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 font-medium text-slate-200 transition hover:bg-white/12 disabled:opacity-40"
            >
              Device Code
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 font-medium text-slate-200 transition hover:bg-white/12"
            >
              Save
            </button>
            {authState?.signedIn && (
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2.5 font-medium text-rose-200 transition hover:bg-rose-500/25"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/45 p-3.5 text-[11px] leading-relaxed text-slate-300">
            <div className="mb-1.5 font-semibold text-white">
              Entra ID App Registration Checklist:
            </div>
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                In <strong className="text-slate-100">Authentication → Add Redirect URI → Mobile and desktop applications</strong>, add{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sky-300">http://localhost</code>{' '}
                <span className="text-amber-300/90">(http://, not https://, no port)</span> and click <strong className="text-slate-100">Save</strong>.
              </li>
              <li>
                Under <strong className="text-slate-100">API permissions → Microsoft Graph → Delegated</strong>, add{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-sky-300">User.Read</code>,{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-sky-300">User.ReadBasic.All</code>,{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-sky-300">Sites.ReadWrite.All</code>,{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-sky-300">Files.ReadWrite.All</code> and click <strong className="text-slate-100">Grant admin consent</strong>.
              </li>
              <li>
                <strong className="text-slate-100">Optional (All Users’ OneDrives):</strong> Add a{' '}
                <strong className="text-slate-100">Client Secret</strong> above, grant{' '}
                <strong className="text-slate-100">Application permissions</strong> (<code className="rounded bg-white/10 px-1 py-0.5 font-mono text-emerald-300">User.Read.All</code>,{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-emerald-300">Sites.ReadWrite.All</code>,{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-emerald-300">Files.ReadWrite.All</code>) + <strong className="text-slate-100">Grant admin consent</strong>.
              </li>
            </ol>
          </div>
        </div>
      </GlassSurface>
    </div>
  );
}
