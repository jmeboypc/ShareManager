import { useEffect, useState } from 'react';
import {
  ArrowUp,
  CheckSquare,
  ExternalLink,
  File,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Network,
  RefreshCw,
  Search,
  Square,
} from 'lucide-react';
import type { DriveInfo, LocalEntry, QuickAccessItem } from '../types';
import { formatBytes, formatDate } from '../utils/format';
import { AnimatedList } from './reactbits/AnimatedList';
import { MagicBentoCard } from './reactbits/MagicBento';

interface LocalExplorerPaneProps {
  currentPath: string;
  entries: LocalEntry[];
  parentPath: string | null;
  loading: boolean;
  error: string | null;
  selectedPaths: Set<string>;
  activePreviewPath: string | null;
  onNavigate: (path: string) => void;
  onToggleSelect: (path: string) => void;
  onSelectAll: (paths: string[]) => void;
  onClearSelection: () => void;
  onPreview: (entry: LocalEntry) => void;
}

function getFileIcon(ext: string) {
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'].includes(ext)) {
    return <FileImage className="h-4 w-4 shrink-0 text-pink-400" />;
  }
  if (['.csv', '.xlsx', '.xls', '.tsv'].includes(ext)) {
    return <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-400" />;
  }
  if (['.ps1', '.bat', '.cmd', '.sh', '.js', '.ts', '.tsx', '.py', '.json', '.xml', '.yml', '.yaml'].includes(ext)) {
    return <FileCode className="h-4 w-4 shrink-0 text-indigo-400" />;
  }
  if (['.txt', '.md', '.log', '.pdf', '.doc', '.docx'].includes(ext)) {
    return <FileText className="h-4 w-4 shrink-0 text-sky-400" />;
  }
  return <File className="h-4 w-4 shrink-0 text-slate-400" />;
}

export function LocalExplorerPane({
  currentPath,
  entries,
  parentPath,
  loading,
  error,
  selectedPaths,
  activePreviewPath,
  onNavigate,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onPreview,
}: LocalExplorerPaneProps) {
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [quickAccess, setQuickAccess] = useState<QuickAccessItem[]>([]);
  const [pathInput, setPathInput] = useState(currentPath);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    setPathInput(currentPath);
  }, [currentPath]);

  useEffect(() => {
    window.shareManager.getDrives().then(({ drives: d, quickAccess: q }) => {
      setDrives(d);
      setQuickAccess(q);
      if (!currentPath && d.length > 0) {
        onNavigate(q[0]?.path || d[0].path);
      }
    });
  }, []);

  const filtered = filter.trim()
    ? entries.filter((e) => e.name.toLowerCase().includes(filter.trim().toLowerCase()))
    : entries;

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((e) => selectedPaths.has(e.path));

  const handleBrowseFolder = async () => {
    const picked = await window.shareManager.pickFolder();
    if (picked) onNavigate(picked);
  };

  const handlePathSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathInput.trim()) onNavigate(pathInput.trim());
  };

  return (
    <MagicBentoCard glowColor="99, 102, 241" className="min-h-0 flex-1">
      {/* Pane Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-indigo-400" />
          <h2 className="text-xs font-semibold tracking-wider text-slate-100 uppercase">
            Source: SAN / NAS / Local Drive
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleBrowseFolder}
            className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/12"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
            Browse…
          </button>
          {currentPath && (
            <button
              type="button"
              onClick={() => window.shareManager.openInExplorer(currentPath)}
              title="Open current folder in Windows Explorer"
              className="rounded-lg border border-white/12 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/12"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Drive & Quick Access Strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/8 bg-white/[0.02] px-3 py-1.5">
        {drives.map((d) => {
          const active = currentPath.toLowerCase().startsWith(d.path.toLowerCase());
          return (
            <button
              key={d.path}
              type="button"
              onClick={() => onNavigate(d.path)}
              title={d.label}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition ${active
                  ? 'border border-indigo-400/40 bg-indigo-500/25 text-indigo-100'
                  : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
            >
              {d.type === 'network' ? (
                <Network className="h-3 w-3 text-indigo-400" />
              ) : (
                <HardDrive className="h-3 w-3 text-slate-400" />
              )}
              <span>{d.name}</span>
            </button>
          );
        })}
        <span className="mx-0.5 h-4 w-px bg-white/10" />
        {quickAccess.map((q) => (
          <button
            key={q.path}
            type="button"
            onClick={() => onNavigate(q.path)}
            className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${currentPath === q.path
                ? 'bg-indigo-500/25 text-indigo-100'
                : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            {q.name}
          </button>
        ))}
      </div>

      {/* Address Bar & Search */}
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <button
          type="button"
          disabled={!parentPath}
          onClick={() => parentPath && onNavigate(parentPath)}
          title="Up one level"
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/12 disabled:opacity-35"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => currentPath && onNavigate(currentPath)}
          title="Refresh"
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/12"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-indigo-400' : ''}`} />
        </button>

        <form onSubmit={handlePathSubmit} className="flex-1">
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="Enter local path or UNC share (e.g. \\NAS01\Shared)"
            className="w-full rounded-lg border border-white/10 bg-slate-950/50 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-400/60 focus:outline-none"
          />
        </form>

        <div className="relative w-36">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter…"
            className="w-full rounded-lg border border-white/10 bg-slate-950/50 py-1 pr-2 pl-7 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-400/60 focus:outline-none"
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
                ? onClearSelection()
                : onSelectAll(filtered.map((f) => f.path))
            }
            title={allFilteredSelected ? 'Deselect all' : 'Select all'}
            className="flex items-center text-slate-400 hover:text-indigo-300"
          >
            {allFilteredSelected ? (
              <CheckSquare className="h-4 w-4 text-indigo-400" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>
        </div>
        <div className="min-w-0 flex-1">Name</div>
        <div className="w-20 shrink-0 text-right">Size</div>
        <div className="w-36 shrink-0 text-right">Modified</div>
      </div>

      {/* Animated File List */}
      {error ? (
        <div className="m-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      ) : (
        <AnimatedList
          items={filtered}
          listKey={currentPath}
          getKey={(entry) => entry.path}
          emptyState={
            <div className="flex h-40 items-center justify-center text-xs text-slate-400">
              {loading ? 'Loading directory…' : 'No items in this folder'}
            </div>
          }
          renderItem={(entry) => {
            const isSelected = selectedPaths.has(entry.path);
            const isPreviewed = activePreviewPath === entry.path;
            return (
              <div
                onClick={() => onPreview(entry)}
                onDoubleClick={() => entry.isDirectory && onNavigate(entry.path)}
                className={`flex cursor-pointer items-center px-3 py-1.5 text-xs transition ${isPreviewed
                    ? 'bg-indigo-500/20'
                    : isSelected
                      ? 'bg-indigo-500/10'
                      : 'hover:bg-white/[0.06]'
                  }`}
              >
                <div
                  className="w-7 shrink-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSelect(entry.path);
                  }}
                >
                  {isSelected ? (
                    <CheckSquare className="h-4 w-4 text-indigo-400" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-500 hover:text-slate-300" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 items-center gap-2 pr-2">
                  {entry.isDirectory ? (
                    <Folder className="h-4 w-4 shrink-0 fill-amber-400/20 text-amber-400" />
                  ) : (
                    getFileIcon(entry.extension)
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

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.02] px-3 py-1.5 text-[11px] text-slate-400">
        <span>{filtered.length} items</span>
        <span>
          {selectedPaths.size > 0
            ? `${selectedPaths.size} selected for copy`
            : 'Check items to copy • Double-click folders to open'}
        </span>
      </div>
    </MagicBentoCard>
  );
}
