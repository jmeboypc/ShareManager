import { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { GlassSurface } from './reactbits/GlassSurface';

interface TermsModalProps {
  open: boolean;
  requireAcceptance?: boolean;
  onAccept?: () => void;
  onClose: () => void;
}

export function TermsModal({
  open,
  requireAcceptance = false,
  onAccept,
  onClose,
}: TermsModalProps) {
  const [text, setText] = useState('Loading Terms & Conditions…');

  useEffect(() => {
    if (!open) return;
    window.shareManager.getLicenseText().then(setText).catch(() => {
      setText('Unable to load LICENSE.txt.');
    });
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
      <GlassSurface
        borderRadius={20}
        blur={20}
        displace={0.5}
        backgroundOpacity={0.42}
        className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">
              Terms &amp; Conditions (EULA)
            </h2>
          </div>
          {!requireAcceptance && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-5">
          <pre className="font-sans text-xs leading-relaxed whitespace-pre-wrap text-slate-200">
            {text}
          </pre>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.03] px-5 py-3 text-xs">
          <button
            type="button"
            onClick={() => window.shareManager.openExternalUrl('https://jruss.co.uk')}
            className="text-sky-300 hover:underline"
          >
            jruss.co.uk
          </button>
          {requireAcceptance && onAccept ? (
            <button
              type="button"
              onClick={onAccept}
              className="rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 px-4 py-1.5 font-semibold text-white hover:brightness-110"
            >
              I Accept Terms &amp; Conditions
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-indigo-500 px-4 py-1.5 font-semibold text-white hover:bg-indigo-600"
            >
              Close
            </button>
          )}
        </div>
      </GlassSurface>
    </div>
  );
}
