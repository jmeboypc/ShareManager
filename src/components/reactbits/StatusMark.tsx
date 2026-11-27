import { motion, AnimatePresence } from 'motion/react';

export type StatusMarkState = 'idle' | 'loading' | 'success' | 'update' | 'error';

export interface StatusMarkProps {
  status: StatusMarkState;
  size?: number;
}

/**
 * React Bits StatusMark — 20px morphing SVG status glyph.
 */
export function StatusMark({ status, size = 18 }: StatusMarkProps) {
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <AnimatePresence mode="wait">
        {status === 'idle' && (
          <motion.svg
            key="idle"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{ duration: 0.18 }}
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="4 3"
              className="text-slate-400"
            />
          </motion.svg>
        )}

        {status === 'loading' && (
          <motion.svg
            key="loading"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: 360 }}
            exit={{ scale: 0.75, opacity: 0 }}
            transition={{
              rotate: { repeat: Infinity, duration: 0.9, ease: 'linear' },
              duration: 0.18,
            }}
            fill="none"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="rgba(56, 189, 248, 0.25)"
              strokeWidth="2.2"
            />
            <path
              d="M12 3a9 9 0 0 1 9 9"
              stroke="#38bdf8"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </motion.svg>
        )}

        {status === 'success' && (
          <motion.svg
            key="success"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            fill="none"
          >
            <circle cx="12" cy="12" r="9.5" fill="rgba(16, 185, 129, 0.18)" stroke="#34d399" strokeWidth="1.8" />
            <motion.path
              d="M8.5 12.5l2.3 2.3 4.8-5.2"
              stroke="#34d399"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.25, delay: 0.05 }}
            />
          </motion.svg>
        )}

        {status === 'update' && (
          <motion.svg
            key="update"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            fill="none"
          >
            <circle cx="12" cy="12" r="9.5" fill="rgba(56, 189, 248, 0.2)" stroke="#38bdf8" strokeWidth="1.8" />
            <motion.path
              d="M12 8v7m0 0l-3-3m3 3l3-3"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ y: -2, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.22 }}
            />
          </motion.svg>
        )}

        {status === 'error' && (
          <motion.svg
            key="error"
            viewBox="0 0 24 24"
            width={size}
            height={size}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            fill="none"
          >
            <circle cx="12" cy="12" r="9.5" fill="rgba(244, 63, 94, 0.18)" stroke="#fb7185" strokeWidth="1.8" />
            <path
              d="M9.5 9.5l5 5m0-5l-5 5"
              stroke="#fb7185"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </div>
  );
}
