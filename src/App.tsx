import { useCallback, useEffect, useMemo, useState } from 'react';
import { Heart } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CloudExplorerPane, type CloudTargetMode } from './components/CloudExplorerPane';
import { LocalExplorerPane } from './components/LocalExplorerPane';
import { PreviewInspector } from './components/PreviewInspector';
import { TermsModal } from './components/TermsModal';
import { TopBar } from './components/TopBar';
import { TransferPanel } from './components/TransferPanel';
import { TransferSummaryModal } from './components/TransferSummaryModal';
import { Aurora } from './components/reactbits/Aurora';
import type {
  AuthState,
  CloudDrive,
  CloudEntry,
  CloudSite,
  CloudUser,
  FilePreviewData,
  LocalEntry,
  TransferSnapshot,
  UpdaterStatus,
} from './types';

export function App() {
  // Auth & App state
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [eulaAccepted, setEulaAccepted] = useState(() => {
    try {
      return localStorage.getItem('sharemanager_eula_v1') === 'accepted';
    } catch {
      return false;
    }
  });
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatus | null>(null);

  // Local / SAN / NAS explorer state
  const [localPath, setLocalPath] = useState('');
  const [localParentPath, setLocalParentPath] = useState<string | null>(null);
  const [localEntries, setLocalEntries] = useState<LocalEntry[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  // Cloud (SharePoint / OneDrive) explorer state
  const [targetMode, setTargetMode] = useState<CloudTargetMode>('sharepoint');
  const [sites, setSites] = useState<CloudSite[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [siteDrives, setSiteDrives] = useState<CloudDrive[]>([]);
  const [users, setUsers] = useState<CloudUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('me');
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([
    { id: 'root', name: 'Root' },
  ]);
  const [cloudEntries, setCloudEntries] = useState<CloudEntry[]>([]);
  const [selectedCloudIds, setSelectedCloudIds] = useState<Set<string>>(new Set());
  const [cloudWebUrl, setCloudWebUrl] = useState('');
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  // Preview Inspector state
  const [preview, setPreview] = useState<FilePreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [activePreviewKey, setActivePreviewKey] = useState<string | null>(null);

  // Transfer Engine state
  const [conflictBehavior, setConflictBehavior] = useState<'replace' | 'rename' | 'skip'>('replace');
  const [transferSnapshot, setTransferSnapshot] = useState<TransferSnapshot | null>(null);
  const [summarySnapshot, setSummarySnapshot] = useState<TransferSnapshot | null>(null);

  // Load initial auth state & subscribe to auto-updater
  useEffect(() => {
    window.shareManager.getAuthState().then(setAuthState);
    window.shareManager.getAppVersion().then((version) => {
      setUpdaterStatus((prev) => prev || { version, state: 'dev', message: '' });
    });
    return window.shareManager.onUpdaterStatus(setUpdaterStatus);
  }, []);

  // Local navigation
  const navigateLocal = useCallback(async (dirPath: string) => {
    setLocalLoading(true);
    setLocalError(null);
    try {
      const res = await window.shareManager.listDir(dirPath);
      setLocalPath(res.currentPath);
      setLocalParentPath(res.parentPath);
      setLocalEntries(res.entries);
      setSelectedPaths(new Set());
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setLocalLoading(false);
    }
  }, []);

  // Load cloud folder contents
  const loadCloudFolder = useCallback(async (driveId: string, itemId = 'root') => {
    if (!driveId) return;
    setCloudLoading(true);
    setCloudError(null);
    try {
      const listing = await window.shareManager.listDriveChildren(driveId, itemId);
      setCloudEntries(listing.entries);
      setSelectedCloudIds(new Set());
      setCloudWebUrl(listing.currentItem.webUrl || '');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : String(err));
    } finally {
      setCloudLoading(false);
    }
  }, []);

  // Load SharePoint sites or OneDrive users when auth or mode changes
  useEffect(() => {
    if (!authState?.signedIn) {
      setSites([]);
      setUsers([]);
      setCloudEntries([]);
      return;
    }

    let cancelled = false;
    (async () => {
      setCloudError(null);
      try {
        if (targetMode === 'sharepoint') {
          const siteList = await window.shareManager.listSharePointSites('');
          if (cancelled) return;
          setSites(siteList);
          if (siteList.length > 0) {
            setSelectedSiteId(siteList[0].id);
          }
        } else {
          const userList = await window.shareManager.listUsers('');
          if (cancelled) return;
          setUsers(userList);
          setSelectedUserId((prev) => prev || 'me');
        }
      } catch (err) {
        if (!cancelled) setCloudError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authState?.signedIn, targetMode]);

  // Load drives when SharePoint site changes
  useEffect(() => {
    if (!authState?.signedIn || targetMode !== 'sharepoint' || !selectedSiteId) return;
    let cancelled = false;
    (async () => {
      setCloudError(null);
      try {
        const drives = await window.shareManager.listSiteDrives(selectedSiteId);
        if (cancelled) return;
        setSiteDrives(drives);
        if (drives.length > 0) {
          setSelectedDriveId(drives[0].id);
          setBreadcrumbs([{ id: 'root', name: drives[0].name || 'Documents' }]);
          await loadCloudFolder(drives[0].id, 'root');
        } else {
          setSelectedDriveId('');
          setCloudEntries([]);
        }
      } catch (err) {
        if (!cancelled) {
          setSiteDrives([]);
          setSelectedDriveId('');
          setCloudEntries([]);
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authState?.signedIn, targetMode, selectedSiteId, loadCloudFolder]);

  // Load user's OneDrive when user changes
  useEffect(() => {
    if (!authState?.signedIn || targetMode !== 'onedrive' || !selectedUserId) return;
    let cancelled = false;
    (async () => {
      setCloudError(null);
      try {
        const drv = await window.shareManager.getUserDrive(selectedUserId);
        if (cancelled) return;
        setSelectedDriveId(drv.id);
        setBreadcrumbs([{ id: 'root', name: drv.name || 'OneDrive' }]);
        await loadCloudFolder(drv.id, 'root');
      } catch (err) {
        if (!cancelled) {
          setCloudEntries([]);
          setSelectedDriveId('');
          setCloudError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authState?.signedIn, targetMode, selectedUserId, loadCloudFolder]);

  // Subscribe to transfer progress
  useEffect(() => {
    const unsub = window.shareManager.onTransferProgress((snap) => {
      setTransferSnapshot(snap);
      if (
        snap.status === 'completed' ||
        snap.status === 'completed_with_errors' ||
        snap.status === 'cancelled'
      ) {
        setSummarySnapshot(snap);
        if (snap.jobId.startsWith('dl-')) {
          if (localPath) navigateLocal(localPath);
        } else {
          const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id || 'root';
          if (selectedDriveId) {
            loadCloudFolder(selectedDriveId, currentFolderId);
          }
        }
      }
    });
    return unsub;
  }, [breadcrumbs, selectedDriveId, loadCloudFolder, localPath, navigateLocal]);

  const handleSearchSites = async (query: string) => {
    setCloudError(null);
    try {
      const siteList = await window.shareManager.listSharePointSites(query);
      setSites(siteList);
      if (siteList.length > 0) {
        setSelectedSiteId(siteList[0].id);
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSearchUsers = async (query: string) => {
    setCloudError(null);
    try {
      const userList = await window.shareManager.listUsers(query);
      setUsers(userList);
      if (userList.length > 0) {
        setSelectedUserId(userList[0].id);
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSignOut = async () => {
    const next = await window.shareManager.signOut();
    setAuthState(next);
  };

  const handleSelectDrive = async (driveId: string) => {
    setSelectedDriveId(driveId);
    const drv = siteDrives.find((d) => d.id === driveId);
    setBreadcrumbs([{ id: 'root', name: drv?.name || 'Documents' }]);
    await loadCloudFolder(driveId, 'root');
  };

  const handleNavigateCloudFolder = async (itemId: string, name?: string) => {
    const nextCrumbs = [...breadcrumbs, { id: itemId, name: name || 'Folder' }];
    setBreadcrumbs(nextCrumbs);
    await loadCloudFolder(selectedDriveId, itemId);
  };

  const handleNavigateBreadcrumb = async (index: number) => {
    if (index < 0 || index >= breadcrumbs.length) return;
    const nextCrumbs = breadcrumbs.slice(0, index + 1);
    setBreadcrumbs(nextCrumbs);
    await loadCloudFolder(selectedDriveId, nextCrumbs[nextCrumbs.length - 1].id);
  };

  const handleCreateCloudFolder = async (name: string) => {
    const parentId = breadcrumbs[breadcrumbs.length - 1]?.id || 'root';
    await window.shareManager.createCloudFolder(selectedDriveId, parentId, name);
    await loadCloudFolder(selectedDriveId, parentId);
  };

  const handlePreviewLocal = async (entry: LocalEntry) => {
    setActivePreviewKey(entry.path);
    setPreviewLoading(true);
    try {
      const data = await window.shareManager.previewLocalFile(entry.path);
      setPreview({ ...data, source: 'local' });
    } catch (err) {
      setPreview({
        source: 'local',
        name: entry.name,
        path: entry.path,
        size: entry.size,
        modifiedAt: entry.modifiedAt,
        extension: entry.extension,
        isDirectory: entry.isDirectory,
        kind: 'binary',
        message: err instanceof Error ? err.message : 'Unable to preview file.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePreviewCloud = async (entry: CloudEntry) => {
    setActivePreviewKey(entry.id);
    setPreviewLoading(true);
    try {
      const data = await window.shareManager.previewCloudFile(selectedDriveId, entry.id);
      setPreview({ ...data, source: 'cloud' });
    } catch (err) {
      setPreview({
        source: 'cloud',
        name: entry.name,
        webUrl: entry.webUrl,
        size: entry.size,
        modifiedAt: entry.modifiedAt,
        extension: entry.extension,
        isDirectory: entry.isDirectory,
        kind: 'binary',
        message: err instanceof Error ? err.message : 'Unable to preview cloud item.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const destinationLabel = useMemo(() => {
    if (!authState?.signedIn || !selectedDriveId) return '';
    const pathStr = breadcrumbs.map((b) => b.name).join(' / ');
    if (targetMode === 'sharepoint') {
      const site = sites.find((s) => s.id === selectedSiteId);
      return `SharePoint: ${site?.displayName || 'Site'} › ${pathStr}`;
    }
    const user = users.find((u) => u.id === selectedUserId);
    return `OneDrive: ${user?.displayName || 'User'} › ${pathStr}`;
  }, [
    authState?.signedIn,
    selectedDriveId,
    breadcrumbs,
    targetMode,
    sites,
    selectedSiteId,
    users,
    selectedUserId,
  ]);

  const handleStartTransfer = async () => {
    if (selectedPaths.size === 0 || !selectedDriveId) return;
    const destinationParentId = breadcrumbs[breadcrumbs.length - 1]?.id || 'root';
    const snap = await window.shareManager.startTransfer({
      sourcePaths: Array.from(selectedPaths),
      driveId: selectedDriveId,
      destinationParentId,
      destinationLabel,
      conflictBehavior,
    });
    setTransferSnapshot(snap);
  };

  const handleDownloadSelected = async () => {
    if (selectedCloudIds.size === 0 || !selectedDriveId) return;
    let targetLocal = localPath;
    if (!targetLocal) {
      const picked = await window.shareManager.pickFolder();
      if (!picked) return;
      targetLocal = picked;
    }
    const items = cloudEntries
      .filter((e) => selectedCloudIds.has(e.id))
      .map((e) => ({
        id: e.id,
        name: e.name,
        isDirectory: e.isDirectory,
        size: e.size,
      }));
    if (items.length === 0) return;

    const snap = await window.shareManager.startDownload({
      driveId: selectedDriveId,
      items,
      destinationLocalPath: targetLocal,
      destinationLabel: `Local: ${targetLocal}`,
      conflictBehavior,
    });
    setTransferSnapshot(snap);
  };

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Subtle React Bits Aurora WebGL Background */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-75">
        <Aurora
          colorStops={['#1e1b4b', '#0ea5e9', '#6366f1']}
          amplitude={0.85}
          blend={0.58}
          speed={0.4}
        />
      </div>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <TopBar
          authState={authState}
          updaterStatus={updaterStatus}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onSignOut={handleSignOut}
          onCheckUpdates={() => window.shareManager.checkForUpdates()}
          onInstallUpdate={() => window.shareManager.installUpdate()}
        />

        <main className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        {/* Dual-Pane Explorer + Optional Preview Inspector */}
        <div className="flex min-h-0 flex-1 gap-3">
          <LocalExplorerPane
            currentPath={localPath}
            entries={localEntries}
            parentPath={localParentPath}
            loading={localLoading}
            error={localError}
            selectedPaths={selectedPaths}
            activePreviewPath={activePreviewKey}
            onNavigate={navigateLocal}
            onToggleSelect={(p) =>
              setSelectedPaths((prev) => {
                const next = new Set(prev);
                if (next.has(p)) next.delete(p);
                else next.add(p);
                return next;
              })
            }
            onSelectAll={(paths) => setSelectedPaths(new Set(paths))}
            onClearSelection={() => setSelectedPaths(new Set())}
            onPreview={handlePreviewLocal}
          />

          <CloudExplorerPane
            signedIn={Boolean(authState?.signedIn)}
            targetMode={targetMode}
            onTargetModeChange={setTargetMode}
            sites={sites}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
            onSearchSites={handleSearchSites}
            siteDrives={siteDrives}
            selectedDriveId={selectedDriveId}
            onSelectDrive={handleSelectDrive}
            users={users}
            selectedUserId={selectedUserId}
            onSelectUser={setSelectedUserId}
            onSearchUsers={handleSearchUsers}
            breadcrumbs={breadcrumbs}
            currentWebUrl={cloudWebUrl}
            entries={cloudEntries}
            loading={cloudLoading}
            error={cloudError}
            activePreviewId={activePreviewKey}
            selectedCloudIds={selectedCloudIds}
            localDestinationPath={localPath}
            canDownload={Boolean(
              selectedDriveId &&
                selectedCloudIds.size > 0 &&
                transferSnapshot?.status !== 'running' &&
                transferSnapshot?.status !== 'paused'
            )}
            onToggleSelectCloud={(id) =>
              setSelectedCloudIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
            onSelectAllCloud={(ids) => setSelectedCloudIds(new Set(ids))}
            onClearCloudSelection={() => setSelectedCloudIds(new Set())}
            onDownloadSelected={handleDownloadSelected}
            onNavigateFolder={handleNavigateCloudFolder}
            onNavigateBreadcrumb={handleNavigateBreadcrumb}
            onRefresh={() =>
              loadCloudFolder(selectedDriveId, breadcrumbs[breadcrumbs.length - 1]?.id || 'root')
            }
            onCreateFolder={handleCreateCloudFolder}
            onPreview={handlePreviewCloud}
            onOpenAuthModal={() => setAuthModalOpen(true)}
          />

          <PreviewInspector
            preview={preview}
            loading={previewLoading}
            onClose={() => {
              setPreview(null);
              setActivePreviewKey(null);
            }}
          />
        </div>

        {/* Transfer Action & Progress Panel */}
        <TransferPanel
          selectedCount={selectedPaths.size}
          destinationLabel={destinationLabel}
          canStart={Boolean(
            authState?.signedIn && selectedDriveId && selectedPaths.size > 0
          )}
          conflictBehavior={conflictBehavior}
          onConflictChange={setConflictBehavior}
          onStartTransfer={handleStartTransfer}
          snapshot={transferSnapshot}
          onPause={async () => {
            const s = await window.shareManager.pauseTransfer();
            if (s) setTransferSnapshot(s);
          }}
          onResume={async () => {
            const s = await window.shareManager.resumeTransfer();
            if (s) setTransferSnapshot(s);
          }}
          onCancel={async () => {
            const s = await window.shareManager.cancelTransfer();
            if (s) setTransferSnapshot(s);
          }}
          onExportLog={() => {
            if (transferSnapshot) {
              window.shareManager.exportTransferLog(transferSnapshot.files);
            }
          }}
          onClear={() => {
            setTransferSnapshot(null);
            setSummarySnapshot(null);
          }}
        />
      </main>

      <TransferSummaryModal
        snapshot={summarySnapshot}
        onExportLog={() => {
          if (summarySnapshot) {
            window.shareManager.exportTransferLog(summarySnapshot.files);
          }
        }}
        onConfirmContinue={() => {
          setSummarySnapshot(null);
          setTransferSnapshot(null);
        }}
      />

      <AuthModal
        open={authModalOpen}
        authState={authState}
        onClose={() => setAuthModalOpen(false)}
        onAuthUpdated={setAuthState}
      />

      <TermsModal
        open={termsModalOpen || !eulaAccepted}
        requireAcceptance={!eulaAccepted}
        onAccept={() => {
          try {
            localStorage.setItem('sharemanager_eula_v1', 'accepted');
          } catch {
            // ignore
          }
          setEulaAccepted(true);
          setTermsModalOpen(false);
        }}
        onClose={() => setTermsModalOpen(false)}
      />

      {/* Footer Watermark & Legal */}
      <footer className="flex items-center justify-between px-4 pb-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTermsModalOpen(true)}
            className="transition hover:text-slate-200 hover:underline"
          >
            Terms &amp; Conditions
          </button>
          {updaterStatus?.message && (
            <span className="text-slate-500">• {updaterStatus.message}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.shareManager.openExternalUrl('https://jruss.co.uk')}
          className="flex items-center gap-1 transition hover:text-sky-300"
        >
          <span>made with</span>
          <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
          <span>by</span>
          <span className="font-semibold text-slate-200 underline decoration-sky-400/50 underline-offset-2">
            jruss.co.uk
          </span>
        </button>
      </footer>
      </div>
    </div>
  );
}

export default App;
