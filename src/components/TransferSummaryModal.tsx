import { AlertTriangle, CheckCircle2, Download, ExternalLink, XCircle } from 'lucide-react';
import type { TransferSnapshot } from '../types';
import { formatBytes, formatDuration } from '../utils/format';
import { GlassSurface } from './reactbits/GlassSurface';

interface TransferSummaryModalProps {
  snapshot: TransferSnapshot | null;
  onExportLog: () => void;
  onConfirmContinue: () => void;
}

export function TransferSummaryModal({
  snapshot,
  onExportLog,
  onConfirmContinue,
}: TransferSummaryModalProps) {
  if (!snapshot) return null;

  const isDownload = snapshot.jobId.startsWith('dl-');
  const isSuccess = snapshot.status === 'completed';
  const isCancelled = snapshot.status === 'cancelled';
  const failedItems = snapshot.files.filter((f) => f.status === 'failed');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <GlassSurface
        borderRadius={20}
        blur={20}
        displace={0.5}
        backgroundOpacity={0.42}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-white/10 bg-white/[0.04] px-5 py-4">
          {isSuccess ? (
            <div className="rounded-xl bg-emerald-500/20 p-2 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          ) : isCancelled ? (
            <div className="rounded-xl bg-amber-500/20 p-2 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
          ) : (
            <div className="rounded-xl bg-rose-500/20 p-2 text-rose-400">
              <XCircle className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-white">
              {isSuccess
                ? isDownload
                  ? 'Download Complete'
                  : 'Transfer Complete'
                : isCancelled
                ? 'Transfer Cancelled'
                : 'Transfer Finished with Errors'}
            </h2>
            <p className="truncate text-xs text-slate-400" title={snapshot.destinationLabel}>
              {snapshot.destinationLabel}
            </p>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5 text-xs">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-center">
              <div className="text-lg font-bold text-emerald-300 tabular-nums">
                {snapshot.completedFiles}
              </div>
              <div className="text-[11px] text-emerald-200/80">Succeeded</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-center">
              <div className="text-lg font-bold text-slate-200 tabular-nums">
                {snapshot.skippedFiles}
              </div>
              <div className="text-[11px] text-slate-400">Skipped</div>
            </div>
            <div
              className={`rounded-xl border p-3 text-center ${
                snapshot.failedFiles > 0
                  ? 'border-rose-500/35 bg-rose-500/15'
                  : 'border-white/10 bg-white/[0.04]'
              }`}
            >
              <div
                className={`text-lg font-bold tabular-nums ${
                  snapshot.failedFiles > 0 ? 'text-rose-300' : 'text-slate-200'
                }`}
              >
                {snapshot.failedFiles}
              </div>
              <div
                className={`text-[11px] ${
                  snapshot.failedFiles > 0 ? 'text-rose-200/80' : 'text-slate-400'
                }`}
              >
                Failed
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/50 px-3.5 py-2.5 text-slate-300">
            <span>
              Total Data: <strong className="text-white">{formatBytes(snapshot.transferredBytes)}</strong>
            </span>
            <span>
              Elapsed: <strong className="text-white">{formatDuration(snapshot.elapsedSeconds)}</strong>
            </span>
          </div>

          {/* Failed Files List (if any) */}
          {failedItems.length > 0 && (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              <div className="mb-2 font-semibold text-rose-200">
                Failed Items ({failedItems.length})
              </div>
              <div className="max-h-36 space-y-1.5 overflow-auto pr-1">
                {failedItems.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-lg border border-rose-500/20 bg-slate-950/60 px-2.5 py-1.5"
                  >
                    <div className="truncate font-medium text-slate-100">{f.relativePath}</div>
                    <div className="truncate text-[11px] text-rose-300">{f.error}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Warnings (if any) */}
          {snapshot.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
              <div className="mb-1.5 font-semibold text-amber-200">
                Notes / Skipped ({snapshot.warnings.length})
              </div>
              <ul className="max-h-24 space-y-1 overflow-auto text-[11px] text-amber-100/80">
                {snapshot.warnings.map((w, i) => (
                  <li key={i} className="truncate" title={w}>
                    • {w}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.03] px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportLog}
              className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-2 font-medium text-slate-200 transition hover:bg-white/12"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
            {isDownload && snapshot.destinationLabel.startsWith('Local: ') && (
              <button
                type="button"
                onClick={() =>
                  window.shareManager.openInExplorer(
                    snapshot.destinationLabel.replace(/^Local:\s*/, '')
                  )
                }
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 font-medium text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Folder
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onConfirmContinue}
            className="rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-2 font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:brightness-110"
          >
            Done &amp; Continue
          </button>
        </div>
      </GlassSurface>
    </div>
  );
}
