import { useState } from 'react';
import {
  ArrowUp,
  CheckSquare,
  Cloud,
  ExternalLink,
  File,
  Folder,
  FolderPlus,
  Globe,
  RefreshCw,
  Search,
  Square,
  User,
} from 'lucide-react';
import type { CloudDrive, CloudEntry, CloudSite, CloudUser } from '../types';
import { formatBytes, formatDate } from '../utils/format';
import { AnimatedList } from './reactbits/AnimatedList';
import { MagicBentoCard } from './reactbits/MagicBento';
import { SlideCommit } from './reactbits/SlideCommit';

export type CloudTargetMode = 'sharepoint' | 'onedrive';

interface CloudExplorerPaneProps {
  signedIn: boolean;
  targetMode: CloudTargetMode;
  onTargetModeChange: (mode: CloudTargetMode) => void;
  sites: CloudSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  onSearchSites: (query: string) => void;
  siteDrives: CloudDrive[];
  selectedDriveId: string;
  onSelectDrive: (driveId: string) => void;
  users: CloudUser[];
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  onSearchUsers: (query: string) => void;
  breadcrumbs: Array<{ id: string; name: string }>;
  currentWebUrl: string;
  entries: CloudEntry[];
  loading: boolean;
  error: string | null;
  activePreviewId: string | null;
  selectedCloudIds: Set<string>;
  canDownload: boolean;
  localDestinationPath?: string;
  onToggleSelectCloud: (id: string) => void;
  onSelectAllCloud: (ids: string[]) => void;
  onClearCloudSelection: () => void;
  onDownloadSelected: () => void;
  onNavigateFolder: (itemId: string, name?: string) => void;
  onNavigateBreadcrumb: (index: number) => void;
  onRefresh: () => void;
  onCreateFolder: (name: string) => Promise<void>;
  onPreview: (entry: CloudEntry) => void;
  onOpenAuthModal: () => void;
}

export function CloudExplorerPane({
  signedIn,
  targetMode,
  onTargetModeChange,
  sites,
  selectedSiteId,
  onSelectSite,
  onSearchSites,
  siteDrives,
  selectedDriveId,
  onSelectDrive,
  users,
  selectedUserId,
  onSelectUser,
  onSearchUsers,
  breadcrumbs,
  currentWebUrl,
  entries,
  loading,
  error,
  activePreviewId,
  selectedCloudIds,
  canDownload,
  localDestinationPath,
  onToggleSelectCloud,
  onSelectAllCloud,
  onClearCloudSelection,
  onDownloadSelected,
  onNavigateFolder,
  onNavigateBreadcrumb,
  onRefresh,
  onCreateFolder,
  onPreview,
  onOpenAuthModal,
}: CloudExplorerPaneProps) {
  const [filter, setFilter] = useState('');
  const [siteSearch, setSiteSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const filtered = filter.trim()
    ? entries.filter((e) => e.name.toLowerCase().includes(filter.trim().toLowerCase()))
    : entries;

  const filteredUsers = userSearch.trim()
    ? users.filter(
        (u) =>
          u.displayName.toLowerCase().includes(userSearch.trim().toLowerCase()) ||
          u.userPrincipalName.toLowerCase().includes(userSearch.trim().toLowerCase())
      )
    : users;

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((e) => selectedCloudIds.has(e.id));

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id || 'root';

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim());
    setNewFolderName('');
    setCreatingFolder(false);
  };

  return (
    <MagicBentoCard glowColor="56, 189, 248" className="min-h-0 flex-1">
      {/* Pane Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-sky-400" />
          <h2 className="text-xs font-semibold tracking-wider text-slate-100 uppercase">
            Destination: Microsoft 365
          </h2>
        </div>

        <div className="flex items-center rounded-lg border border-white/10 bg-slate-950/50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onTargetModeChange('sharepoint')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              targetMode === 'sharepoint'
                ? 'bg-sky-500/25 text-sky-200 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            SharePoint
          </button>
          <button
            type="button"
            onClick={() => onTargetModeChange('onedrive')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              targetMode === 'onedrive'
                ? 'bg-sky-500/25 text-sky-200 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            User OneDrive
          </button>
        </div>
      </div>

      {!signedIn ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="mb-3 rounded-2xl border border-sky-400/25 bg-sky-500/15 p-3.5 text-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.2)]">
            <Cloud className="h-7 w-7" />
          </div>
          <h3 className="text-sm font-semibold text-white">
            Sign in with Microsoft 365 Admin
          </h3>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
            Connect your Microsoft Entra ID admin account to browse SharePoint sites, document libraries, and user OneDrives.
          </p>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="mt-4 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
          >
            Open Admin Sign-In
          </button>
        </div>
      ) : (
        <>
          {/* Site / Library OR User Selector + Live Search */}
          <div className="flex flex-col gap-1.5 border-b border-white/8 bg-white/[0.02] px-3 py-2">
            {targetMode === 'sharepoint' ? (
              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSearchSites(siteSearch);
                  }}
                  className="relative w-40"
                >
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                    placeholder="Search sites…"
                    className="w-full rounded-lg border border-white/10 bg-slate-950/60 py-1 pr-2 pl-7 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-400/60 focus:outline-none"
                  />
                </form>
                <select
                  value={selectedSiteId}
                  onChange={(e) => onSelectSite(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1 text-xs font-medium text-slate-100 focus:border-sky-400/60 focus:outline-none"
                >
                  {sites.length === 0 && <option value="">Loading SharePoint sites…</option>}
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.displayName}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedDriveId}
                  onChange={(e) => onSelectDrive(e.target.value)}
                  className="w-40 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1 text-xs text-slate-200 focus:border-sky-400/60 focus:outline-none"
                >
                  {siteDrives.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSearchUsers(userSearch);
                  }}
                  className="relative w-52"
                >
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={
                    users.length > 0
                      ? `Filter ${users.length} users…`
                      : 'Loading users…'
                  }
                  className="w-full rounded-lg border border-white/10 bg-slate-950/60 py-1 pr-2 pl-7 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-400/60 focus:outline-none"
                />
              </form>
              <select
                value={selectedUserId}
                onChange={(e) => onSelectUser(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1 text-xs font-medium text-slate-100 focus:border-sky-400/60 focus:outline-none"
              >
                <option value="me">My OneDrive (Signed-in Admin)</option>
                {filteredUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.userPrincipalName})
                  </option>
                ))}
              </select>
              </div>
            )}
          </div>

          {/* Breadcrumb & Actions */}
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            <button
              type="button"
              disabled={breadcrumbs.length <= 1}
              onClick={() => onNavigateBreadcrumb(breadcrumbs.length - 2)}
              title="Up one level"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/12 disabled:opacity-35"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh cloud folder"
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/12"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-slate-950/50 px-2.5 py-1 text-xs">
              {breadcrumbs.map((b, idx) => (
                <div key={`${b.id}-${idx}`} className="flex shrink-0 items-center gap-1">
                  {idx > 0 && <span className="text-slate-500">/</span>}
                  <button
                    type="button"
                    onClick={() => onNavigateBreadcrumb(idx)}
                    className={`rounded px-1 transition hover:bg-white/10 ${
                      idx === breadcrumbs.length - 1
                        ? 'font-semibold text-sky-200'
                        : 'text-slate-400'
                    }`}
                  >
                    {b.name}
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCreatingFolder((v) => !v)}
              title="New cloud folder"
              className="flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/12"
            >
              <FolderPlus className="h-3.5 w-3.5 text-sky-400" />
              New Folder
            </button>

            {currentWebUrl && (
              <button
                type="button"
                onClick={() => window.shareManager.openExternalUrl(currentWebUrl)}
                title="Open in SharePoint / OneDrive Web View"
                className="flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 transition hover:bg-sky-500/25"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Web View
              </button>
            )}
          </div>

          {creatingFolder && (
            <form
              onSubmit={handleCreateSubmit}
              className="flex items-center gap-2 border-b border-sky-400/20 bg-sky-500/10 px-3 py-2"
            >
              <input
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder name…"
                className="flex-1 rounded-lg border border-sky-400/30 bg-slate-950/60 px-2.5 py-1 text-xs text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-500 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-600"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Search & Slide to Download Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              {selectedCloudIds.size > 0 && (
                <>
                  <SlideCommit
                    variant="emerald"
                    label={`Slide to Download (${selectedCloudIds.size})`}
                    committingLabel="Downloading…"
                    doneLabel="Downloaded"
                    disabled={!canDownload}
                    status="idle"
                    onCommit={onDownloadSelected}
                  />
                  {localDestinationPath && (
                    <span
                      className="max-w-[170px] truncate text-[11px] text-emerald-200/80"
                      title={`Downloads to: ${localDestinationPath}`}
                    >
                      → {localDestinationPath}
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="relative w-48">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter cloud folder…"
                className="w-full rounded-lg border border-white/10 bg-slate-950/50 py-1 pr-2 pl-7 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Column Headers */}
          <div className="flex items-center border-b border-white/10 bg-white/[0.02] px-3 py-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            <div className="w-7 shrink-0">
              <button
                type="button"
                onClick={() =>
                  allFilteredSelected
                    ? onClearCloudSelection()
                    : onSelectAllCloud(filtered.map((f) => f.id))
                }
                title={allFilteredSelected ? 'Deselect all' : 'Select all'}
                className="flex items-center text-slate-400 hover:text-sky-300"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="h-4 w-4 text-sky-400" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="min-w-0 flex-1">Name</div>
            <div className="w-20 shrink-0 text-right">Size</div>
            <div className="w-36 shrink-0 text-right">Modified</div>
          </div>

          {/* Animated Cloud File List */}
          {error ? (
            <div className="m-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          ) : (
            <AnimatedList
              items={filtered}
              listKey={`${selectedDriveId}:${currentFolderId}`}
              getKey={(entry) => entry.id}
              emptyState={
                <div className="flex h-40 items-center justify-center text-xs text-slate-400">
                  {loading ? 'Loading cloud folder…' : 'Folder is empty'}
                </div>
              }
              renderItem={(entry) => {
                const isSelected = selectedCloudIds.has(entry.id);
                const isPreviewed = activePreviewId === entry.id;
                return (
                  <div
                    onClick={() => onPreview(entry)}
                    onDoubleClick={() =>
                      entry.isDirectory && onNavigateFolder(entry.id, entry.name)
                    }
                    className={`flex cursor-pointer items-center px-3 py-1.5 text-xs transition ${
                      isPreviewed
                        ? 'bg-sky-500/20'
                        : isSelected
                        ? 'bg-sky-500/10'
                        : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <div
                      className="w-7 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelectCloud(entry.id);
                      }}
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-sky-400" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-500 hover:text-slate-300" />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 items-center gap-2 pr-2">
                      {entry.isDirectory ? (
                        <Folder className="h-4 w-4 shrink-0 fill-sky-400/20 text-sky-400" />
                      ) : (
                        <File className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span className="truncate font-medium text-slate-100">
                        {entry.name}
                      </span>
                    </div>
                    <div className="w-20 shrink-0 text-right text-slate-400 tabular-nums">
                      {entry.isDirectory ? '—' : formatBytes(entry.size)}
                    </div>
                    <div className="w-36 shrink-0 text-right text-slate-500 tabular-nums">
                      {formatDate(entry.modifiedAt)}
                    </div>
                  </div>
                );
              }}
            />
          )}

          <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.02] px-3 py-1.5 text-[11px] text-slate-400">
            <span>{filtered.length} items</span>
            <span>
              {selectedCloudIds.size > 0
                ? `${selectedCloudIds.size} selected to download`
                : 'Check items to download • Double-click folders to open'}
            </span>
          </div>
        </>
      )}
    </MagicBentoCard>
  );
}
