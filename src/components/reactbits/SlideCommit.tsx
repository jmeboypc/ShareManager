import { useEffect, useRef, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { ArrowRight, Check, Loader2 } from 'lucide-react';

export interface SlideCommitProps {
  label?: string;
  committingLabel?: string;
  doneLabel?: string;
  disabled?: boolean;
  status?: 'idle' | 'committing' | 'done';
  variant?: 'indigo' | 'emerald';
  onCommit: () => void | Promise<void>;
}

/**
 * React Bits SlideCommit — slide-to-confirm micro-interaction with state morphing.
 */
export function SlideCommit({
  label = 'Slide to Copy to Cloud',
  committingLabel = 'Transferring…',
  doneLabel = 'Transfer Complete',
  disabled = false,
  status = 'idle',
  variant = 'indigo',
  onCommit,
}: SlideCommitProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [maxDrag, setMaxDrag] = useState(200);
  const thumbWidth = 44;
  const padding = 4;

  const x = useMotionValue(0);
  const fillWidth = useTransform(x, (v) => `${Math.max(thumbWidth + padding, v + thumbWidth + padding)}px`);
  const labelOpacity = useTransform(x, [0, maxDrag * 0.65], [1, 0]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setMaxDrag(Math.max(40, w - thumbWidth - padding * 2));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (status === 'idle') {
      animate(x, 0, { type: 'spring', stiffness: 420, damping: 32 });
    }
  }, [status, x]);

  const handleDragEnd = () => {
    if (disabled || status !== 'idle') return;
    const current = x.get();
    if (current >= maxDrag * 0.78) {
      animate(x, maxDrag, { type: 'spring', stiffness: 420, damping: 30 });
      onCommit();
    } else {
      animate(x, 0, { type: 'spring', stiffness: 420, damping: 30 });
    }
  };

  if (status === 'committing') {
    return (
      <motion.div
        initial={{ scale: 0.96, opacity: 0.9 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex h-11 w-64 items-center justify-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-4 text-xs font-semibold text-indigo-100 shadow-[0_0_24px_rgba(99,102,241,0.35)] backdrop-blur-md"
      >
        <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
        <span>{committingLabel}</span>
      </motion.div>
    );
  }

  if (status === 'done') {
    return (
      <motion.div
        initial={{ scale: 0.92 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 24 }}
        className="flex h-11 w-64 items-center justify-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.35)] backdrop-blur-md"
      >
        <Check className="h-4 w-4 text-emerald-300" />
        <span>{doneLabel}</span>
      </motion.div>
    );
  }

  const isEmerald = variant === 'emerald';

  return (
    <div
      ref={trackRef}
      className={`relative flex h-11 w-64 items-center overflow-hidden rounded-full border p-1 transition ${disabled
          ? 'cursor-not-allowed border-white/10 bg-slate-900/50 opacity-50'
          : isEmerald
            ? 'border-emerald-400/30 bg-slate-950/60 shadow-[inset_0_1px_4px_rgba(0,0,0,0.6)]'
            : 'border-indigo-400/30 bg-slate-950/60 shadow-[inset_0_1px_4px_rgba(0,0,0,0.6)]'
        }`}
    >
      {/* Dynamic progress trail */}
      <motion.div
        style={{ width: fillWidth }}
        className={`pointer-events-none absolute top-0 bottom-0 left-0 rounded-full ${isEmerald
            ? 'bg-gradient-to-r from-emerald-600/35 to-teal-500/35'
            : 'bg-gradient-to-r from-indigo-600/35 to-sky-500/35'
          }`}
      />

      {/* Centered shimmer label */}
      <motion.span
        style={{ opacity: labelOpacity }}
        className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center pr-3 pl-12 text-xs font-semibold tracking-wide text-slate-200 select-none"
      >
        {label}
      </motion.span>

      {/* Draggable thumb */}
      <motion.button
        type="button"
        disabled={disabled}
        drag={disabled ? false : 'x'}
        dragConstraints={{ left: 0, right: maxDrag }}
        dragElastic={0.04}
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        style={{ x }}
        whileHover={disabled ? undefined : { scale: 1.05 }}
        whileTap={disabled ? undefined : { scale: 0.97 }}
        className={`relative z-20 flex h-9 w-11 shrink-0 items-center justify-center rounded-full shadow-lg transition ${disabled
            ? 'cursor-not-allowed bg-slate-700 text-slate-400'
            : isEmerald
              ? 'cursor-grab bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-emerald-500/40 active:cursor-grabbing'
              : 'cursor-grab bg-gradient-to-br from-indigo-500 to-sky-500 text-white shadow-indigo-500/40 active:cursor-grabbing'
          }`}
        aria-label={label}
      >
        <ArrowRight className="h-4 w-4" />
      </motion.button>
    </div>
  );
}
