import { useCallback, useRef, useState, type ReactNode } from 'react';
import { GlassSurface } from './GlassSurface';

export interface MagicBentoCardProps {
  children: ReactNode;
  glowColor?: string; // RGB triplet e.g. "99, 102, 241"
  borderRadius?: number;
  className?: string;
}

/**
 * React Bits MagicBento Card — cursor-tracking spotlight & border glow over GlassSurface.
 */
export function MagicBentoCard({
  children,
  glowColor = '99, 102, 241',
  borderRadius = 16,
  className = '',
}: MagicBentoCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 50, y: 50, active: false });

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setCoords({ x, y, active: true });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setCoords((prev) => ({ ...prev, active: false }));
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`group relative overflow-hidden ${className}`}
      style={{ borderRadius: `${borderRadius}px` }}
    >
      <GlassSurface
        borderRadius={borderRadius}
        blur={16}
        displace={0.45}
        backgroundOpacity={0.18}
        className="flex h-full w-full flex-col overflow-hidden"
      >
        {/* Subtle cursor-tracking spotlight */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: coords.active ? 1 : 0,
            background: `radial-gradient(420px circle at ${coords.x}% ${coords.y}%, rgba(${glowColor}, 0.14), transparent 65%)`,
          }}
        />
        {/* Border glow ring */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            borderRadius: `${borderRadius}px`,
            opacity: coords.active ? 1 : 0,
            padding: '1px',
            background: `radial-gradient(280px circle at ${coords.x}% ${coords.y}%, rgba(${glowColor}, 0.55), transparent 60%)`,
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">{children}</div>
      </GlassSurface>
    </div>
  );
}
