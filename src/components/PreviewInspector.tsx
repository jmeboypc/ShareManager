import { ExternalLink, Eye, FileText, Folder, X } from 'lucide-react';
import type { FilePreviewData } from '../types';
import { formatBytes, formatDate } from '../utils/format';
import { MagicBentoCard } from './reactbits/MagicBento';

interface PreviewInspectorProps {
  preview: FilePreviewData | null;
  loading: boolean;
  onClose: () => void;
}

export function PreviewInspector({ preview, loading, onClose }: PreviewInspectorProps) {
  if (!preview && !loading) return null;

  return (
    <MagicBentoCard glowColor="168, 85, 247" className="w-80 shrink-0">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-purple-400" />
          <h3 className="text-xs font-semibold tracking-wider text-slate-100 uppercase">
            File Preview
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-400">
          Loading preview…
        </div>
      ) : preview ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto p-3.5">
          {/* Header summary */}
          <div className="mb-3 flex items-start gap-2.5">
            <div className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-200">
              {preview.isDirectory ? (
                <Folder className="h-5 w-5 text-amber-400" />
              ) : (
                <FileText className="h-5 w-5 text-indigo-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-white" title={preview.name}>
                {preview.name}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {preview.source === 'local' ? 'Local / SAN / NAS' : 'Microsoft 365 Cloud'}
              </div>
            </div>
          </div>

          {/* Visual Content Preview */}
          {preview.kind === 'image' && preview.dataUrl && (
            <div className="mb-3 overflow-hidden rounded-xl border border-white/10 bg-slate-950/60 p-2">
              <img
                src={preview.dataUrl}
                alt={preview.name}
                className="max-h-56 w-full rounded-lg object-contain"
              />
            </div>
          )}

          {preview.kind === 'text' && preview.content !== undefined && (
            <div className="mb-3 flex flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950/80">
              <pre className="max-h-64 overflow-auto p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-200">
                {preview.content || '(Empty file)'}
              </pre>
              {preview.truncated && (
                <div className="border-t border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-slate-400">
                  Preview truncated to first 128 KB
                </div>
              )}
            </div>
          )}

          {(preview.kind === 'binary' || preview.kind === 'folder') && preview.message && (
            <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs text-slate-300">
              {preview.message}
            </div>
          )}

          {/* Metadata Table */}
          <dl className="space-y-2 rounded-xl border border-white/10 bg-slate-950/40 p-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Size</dt>
              <dd className="font-medium text-slate-100">
                {preview.isDirectory ? 'Folder' : formatBytes(preview.size)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-400">Modified</dt>
              <dd className="font-medium text-slate-100">{formatDate(preview.modifiedAt)}</dd>
            </div>
            {preview.extension && (
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Type</dt>
                <dd className="font-mono text-indigo-300">{preview.extension}</dd>
              </div>
            )}
            {preview.path && (
              <div className="pt-1">
                <dt className="text-slate-400">Source Path</dt>
                <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-300">
                  {preview.path}
                </dd>
              </div>
            )}
          </dl>

          {/* Actions */}
          <div className="mt-3 flex flex-col gap-2">
            {preview.webUrl && (
              <button
                type="button"
                onClick={() => window.shareManager.openExternalUrl(preview.webUrl!)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 transition hover:brightness-110"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in SharePoint / OneDrive Web
              </button>
            )}
            {preview.path && (
              <button
                type="button"
                onClick={() => window.shareManager.openInExplorer(preview.path!)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/12"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Reveal in Windows Explorer
              </button>
            )}
          </div>
        </div>
      ) : null}
    </MagicBentoCard>
  );
}
