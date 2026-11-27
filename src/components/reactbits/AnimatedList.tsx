import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';

export interface AnimatedListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T, index: number) => ReactNode;
  listKey?: string;
  showGradients?: boolean;
  emptyState?: ReactNode;
  className?: string;
}

/**
 * React Bits AnimatedList — staggered spring entrance + scroll-edge fade gradients.
 */
export function AnimatedList<T>({
  items,
  getKey,
  renderItem,
  listKey = 'default',
  showGradients = true,
  emptyState,
  className = '',
}: AnimatedListProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [topOpacity, setTopOpacity] = useState(0);
  const [bottomOpacity, setBottomOpacity] = useState(0);

  const updateGradients = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    setTopOpacity(Math.min(1, scrollTop / 32));
    const distFromBottom = scrollHeight - (scrollTop + clientHeight);
    setBottomOpacity(scrollHeight <= clientHeight ? 0 : Math.min(1, distFromBottom / 32));
  }, []);

  useEffect(() => {
    updateGradients();
  }, [items.length, listKey, updateGradients]);

  return (
    <div className={`relative min-h-0 flex-1 ${className}`}>
      <div
        ref={scrollRef}
        onScroll={updateGradients}
        className="h-full overflow-y-auto pr-0.5"
      >
        {items.length === 0 ? (
          emptyState || (
            <div className="flex h-36 items-center justify-center text-xs text-slate-400">
              No items
            </div>
          )
        ) : (
          <div className="divide-y divide-white/6">
            {items.map((item, idx) => (
              <motion.div
                key={`${listKey}:${getKey(item)}`}
                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(idx * 0.015, 0.22),
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {renderItem(item, idx)}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {showGradients && (
        <>
          <div
            className="pointer-events-none absolute top-0 right-0 left-0 h-8 bg-gradient-to-b from-slate-950/70 to-transparent transition-opacity duration-200"
            style={{ opacity: topOpacity }}
          />
          <div
            className="pointer-events-none absolute right-0 bottom-0 left-0 h-10 bg-gradient-to-t from-slate-950/75 to-transparent transition-opacity duration-200"
            style={{ opacity: bottomOpacity }}
          />
        </>
      )}
    </div>
  );
}
