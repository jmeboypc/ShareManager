import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Gauge,
  Pause,
  Play,
  Square,
  XCircle,
} from 'lucide-react';
import type { TransferSnapshot } from '../types';
import { formatBytes, formatDuration, formatSpeed } from '../utils/format';
import { MagicBentoCard } from './reactbits/MagicBento';
import { SlideCommit } from './reactbits/SlideCommit';

interface TransferPanelProps {
  selectedCount: number;
  destinationLabel: string;
  canStart: boolean;
  conflictBehavior: 'replace' | 'rename' | 'skip';
  onConflictChange: (val: 'replace' | 'rename' | 'skip') => void;
  onStartTransfer: () => void;
  snapshot: TransferSnapshot | null;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onExportLog: () => void;
  onClear: () => void;
}

export function TransferPanel({
  selectedCount,
  destinationLabel,
  canStart,
  conflictBehavior,
  onConflictChange,
  onStartTransfer,
  snapshot,
  onPause,
  onResume,
  onCancel,
  onExportLog,
  onClear,
}: TransferPanelProps) {
  const [expanded, setExpanded] = useState(true);

  const isRunning = snapshot?.status === 'running';
  const isPaused = snapshot?.status === 'paused';
  const isActive = isRunning || isPaused || snapshot?.status === 'cancelling';

  const slideStatus: 'idle' | 'committing' | 'done' = isActive
    ? 'committing'
    : snapshot?.status === 'completed'
      ? 'done'
      : 'idle';

  return (
    <div className="flex flex-col gap-2.5">
      {/* Primary Copy Action Bar with SlideCommit */}
      <MagicBentoCard glowColor="99, 102, 241" borderRadius={16}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3 text-xs">
            <span className="rounded-lg border border-indigo-400/30 bg-indigo-500/20 px-2.5 py-1 font-semibold text-indigo-200">
              {selectedCount} {selectedCount === 1 ? 'item' : 'items'} selected
            </span>
            <ArrowRight className="h-4 w-4 text-slate-500" />
            <span
              className="max-w-md truncate font-medium text-slate-200"
              title={destinationLabel}
            >
              {destinationLabel || 'Select a SharePoint library or OneDrive folder'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>If exists:</span>
              <select
                value={conflictBehavior}
                onChange={(e) =>
                  onConflictChange(e.target.value as 'replace' | 'rename' | 'skip')
                }
                disabled={isActive}
                className="rounded-lg border border-white/12 bg-slate-950/60 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-indigo-400/60 focus:outline-none"
              >
                <option value="replace">Overwrite</option>
                <option value="rename">Keep both (Rename)</option>
                <option value="skip">Skip existing</option>
              </select>
            </label>

            <SlideCommit
              label="Slide to Copy to Cloud"
              committingLabel={`Copying ${snapshot?.overallPercent ?? 0}%…`}
              doneLabel="Transfer Complete"
              disabled={!canStart || isActive}
              status={slideStatus}
              onCommit={onStartTransfer}
            />
          </div>
        </div>
      </MagicBentoCard>

      {/* Live Transfer Progress Dashboard */}
      {snapshot && (
        <MagicBentoCard glowColor="16, 185, 129" borderRadius={16}>
          <div className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {snapshot.status === 'completed' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : snapshot.status === 'completed_with_errors' ||
                  snapshot.status === 'cancelled' ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
                )}
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <span>
                      {snapshot.status === 'running' && 'Transferring files…'}
                      {snapshot.status === 'paused' && 'Transfer paused'}
                      {snapshot.status === 'cancelling' && 'Cancelling transfer…'}
                      {snapshot.status === 'cancelled' && 'Transfer cancelled'}
                      {snapshot.status === 'completed' && 'Transfer completed successfully'}
                      {snapshot.status === 'completed_with_errors' &&
                        'Transfer finished with some errors'}
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-slate-100">
                      {snapshot.overallPercent}%
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>
                      Files: <strong className="text-slate-200">{snapshot.completedFiles}</strong> /{' '}
                      {snapshot.totalFiles}
                      {snapshot.skippedFiles > 0 && ` (${snapshot.skippedFiles} skipped)`}
                      {snapshot.failedFiles > 0 && (
                        <span className="text-rose-400"> ({snapshot.failedFiles} failed)</span>
                      )}
                    </span>
                    <span>
                      Data:{' '}
                      <strong className="text-slate-200">
                        {formatBytes(snapshot.transferredBytes)}
                      </strong>{' '}
                      / {formatBytes(snapshot.totalBytes)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5 text-indigo-400" />
                      {formatSpeed(snapshot.speedBytesPerSec)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-sky-400" />
                      {isActive
                        ? `ETA: ${formatDuration(snapshot.etaSeconds)}`
                        : `Elapsed: ${formatDuration(snapshot.elapsedSeconds)}`}
                    </span>
                    {snapshot.destinationLabel && (
                      <span className="max-w-xs truncate text-slate-300" title={snapshot.destinationLabel}>
                        → {snapshot.destinationLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-1.5">
                {isRunning && (
                  <button
                    type="button"
                    onClick={onPause}
                    className="flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/12"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}
                {isPaused && (
                  <button
                    type="button"
                    onClick={onResume}
                    className="flex items-center gap-1 rounded-lg bg-indigo-500 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-indigo-600"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                )}
                {isActive && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
                {!isActive && snapshot.jobId.startsWith('dl-') && snapshot.destinationLabel.startsWith('Local: ') && (
                  <button
                    type="button"
                    onClick={() =>
                      window.shareManager.openInExplorer(
                        snapshot.destinationLabel.replace(/^Local:\s*/, '')
                      )
                    }
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Folder
                  </button>
                )}
                {!isActive && (
                  <>
                    <button
                      type="button"
                      onClick={onExportLog}
                      className="flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/12"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={onClear}
                      className="rounded-lg border border-indigo-400/30 bg-indigo-500/20 px-2.5 py-1 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/30"
                    >
                      New Transfer
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                  title={expanded ? 'Collapse queue' : 'Expand queue'}
                >
                  {expanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Overall Progress Bar */}
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-950/60 p-0.5 ring-1 ring-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${snapshot.status === 'completed'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_12px_rgba(16,185,129,0.6)]'
                  : snapshot.status === 'cancelled' ||
                    snapshot.status === 'completed_with_errors'
                    ? 'bg-amber-500'
                    : 'bg-gradient-to-r from-indigo-500 to-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.6)]'
                  }`}
                style={{ width: `${snapshot.overallPercent}%` }}
              />
            </div>
          </div>

          {/* Per-File Queue */}
          {expanded && (
            <div className="max-h-40 overflow-auto border-t border-white/10 bg-slate-950/35">
              {snapshot.totalFiles > snapshot.files.length && (
                <div className="border-b border-white/6 bg-white/[0.03] px-3 py-1 text-[11px] text-slate-400">
                  Showing active &amp; recent {snapshot.files.length} of {snapshot.totalFiles.toLocaleString()} total files
                </div>
              )}
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-white/6">
                  {snapshot.files.map((f) => (
                    <tr key={f.id} className="hover:bg-white/[0.04]">
                      <td className="w-7 px-3 py-1.5">
                        {f.status === 'completed' && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        {f.status === 'failed' && (
                          <XCircle className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        {f.status === 'uploading' && (
                          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
                        )}
                        {(f.status === 'queued' ||
                          f.status === 'skipped' ||
                          f.status === 'cancelled') && (
                            <div className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                          )}
                      </td>
                      <td
                        className="max-w-xs truncate px-2 py-1.5 font-medium text-slate-200"
                        title={f.relativePath}
                      >
                        {f.relativePath}
                      </td>
                      <td className="w-24 px-2 py-1.5 text-right text-slate-400 tabular-nums">
                        {formatBytes(f.size)}
                      </td>
                      <td className="w-44 px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full rounded-full ${f.status === 'failed'
                                ? 'bg-rose-500'
                                : f.status === 'completed'
                                  ? 'bg-emerald-400'
                                  : 'bg-sky-400'
                                }`}
                              style={{ width: `${f.percent}%` }}
                            />
                          </div>
                          <span className="w-9 text-right font-mono text-[11px] text-slate-300">
                            {f.percent}%
                          </span>
                        </div>
                        {f.error && (
                          <div className="mt-0.5 truncate text-[10px] text-rose-400" title={f.error}>
                            {f.error}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </MagicBentoCard>
      )}
    </div>
  );
}
