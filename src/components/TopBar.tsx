import { LogIn, LogOut, Settings } from 'lucide-react';
import logoImg from '../assets/logo.png';
import type { AuthState, UpdaterStatus } from '../types';
import { GlassSurface } from './reactbits/GlassSurface';
import { StatusMark, type StatusMarkState } from './reactbits/StatusMark';

interface TopBarProps {
  authState: AuthState | null;
  updaterStatus: UpdaterStatus | null;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  onCheckUpdates: () => void;
  onInstallUpdate: () => void;
}

function mapUpdaterToStatusMark(state?: UpdaterStatus['state']): StatusMarkState {
  if (state === 'checking' || state === 'downloading') return 'loading';
  if (state === 'up-to-date') return 'success';
  if (state === 'available' || state === 'downloaded') return 'update';
  if (state === 'error') return 'error';
  return 'idle';
}

export function TopBar({
  authState,
  updaterStatus,
  onOpenAuthModal,
  onSignOut,
  onCheckUpdates,
  onInstallUpdate,
}: TopBarProps) {
  const markStatus = mapUpdaterToStatusMark(updaterStatus?.state);
  const isDownloaded = updaterStatus?.state === 'downloaded';

  const statusLabel = (() => {
    switch (updaterStatus?.state) {
      case 'checking':
        return 'Checking…';
      case 'downloading':
        return `Downloading ${updaterStatus.percent ?? 0}%`;
      case 'available':
        return 'New update available';
      case 'downloaded':
        return `Restart & Update (v${updaterStatus.latestVersion})`;
      case 'up-to-date':
        return 'Latest version installed';
      case 'error':
        return 'Update check failed';
      default:
        return `v${updaterStatus?.version || '1.0.0'} • Check updates`;
    }
  })();

  return (
    <header className="px-3 pt-3">
      <GlassSurface
        borderRadius={16}
        blur={16}
        displace={0.4}
        backgroundOpacity={0.18}
        className="flex items-center justify-between px-4 py-2.5"
      >
        <div className="flex items-center gap-3">
          <img
            src={logoImg}
            alt="ShareManager"
            className="h-9 w-9 rounded-xl object-cover shadow-lg shadow-indigo-500/30 ring-1 ring-white/15"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">
                ShareManager
              </h1>
              <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium tracking-wide text-indigo-200 uppercase">
                Sysadmin Studio
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Reliable SAN / NAS → SharePoint &amp; OneDrive Migration
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* StatusMark Update Checker (URL hidden & immutable in package.json) */}
          <button
            type="button"
            onClick={isDownloaded ? onInstallUpdate : onCheckUpdates}
            title={
              isDownloaded
                ? 'Click to restart and install the new version'
                : 'Click to check for updates'
            }
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-medium transition ${
              isDownloaded
                ? 'border-sky-400/40 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <StatusMark status={markStatus} size={18} />
            <span>{statusLabel}</span>
          </button>

          {/* Admin Account Pill */}
          {authState?.signedIn && authState.account ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 backdrop-blur-md">
              <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              <div className="text-left leading-tight">
                <div className="text-xs font-medium text-slate-100">
                  {authState.account.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {authState.account.username}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className="ml-1 rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign in with Admin
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAuthModal}
            title="Entra ID & Tenant Configuration"
            className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
          >
            <Settings className="h-3.5 w-3.5 text-slate-300" />
            Entra ID Setup
          </button>
        </div>
      </GlassSurface>
    </header>
  );
}
