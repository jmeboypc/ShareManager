import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface GlassSurfaceProps {
  children: ReactNode;
  borderRadius?: number;
  blur?: number;
  displace?: number;
  distortionScale?: number;
  backgroundOpacity?: number;
  saturation?: number;
  className?: string;
}

/**
 * React Bits GlassSurface — SVG displacement + frosted backdrop glassmorphism.
 */
export function GlassSurface({
  children,
  borderRadius = 16,
  blur = 14,
  displace = 0.5,
  distortionScale = -140,
  backgroundOpacity = 0.14,
  saturation = 1.35,
  className = '',
}: GlassSurfaceProps) {
  const uniqueId = useId().replace(/:/g, '-');
  const filterId = `glass-filter-${uniqueId}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const feImageRef = useRef<SVGFEImageElement>(null);
  const [size, setSize] = useState({ width: 400, height: 300 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    const ro = new ResizeObserver(update);
    ro.observe(el);
    update();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!feImageRef.current) return;
    const { width, height } = size;
    const edgeSize = Math.min(width, height) * 0.08;
    const svgContent = `
      <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="rg-${uniqueId}" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#0000"/>
            <stop offset="100%" stop-color="red"/>
          </linearGradient>
          <linearGradient id="bg-${uniqueId}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#0000"/>
            <stop offset="100%" stop-color="blue"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="${width}" height="${height}" fill="black"/>
        <rect x="0" y="0" width="${width}" height="${height}" rx="${borderRadius}" fill="url(#rg-${uniqueId})" />
        <rect x="0" y="0" width="${width}" height="${height}" rx="${borderRadius}" fill="url(#bg-${uniqueId})" style="mix-blend-mode: difference" />
        <rect x="${edgeSize}" y="${edgeSize}" width="${Math.max(1, width - edgeSize * 2)}" height="${Math.max(1, height - edgeSize * 2)}" rx="${borderRadius}" fill="hsl(0 0% 50% / 0.92)" style="filter:blur(${blur * 0.7}px)" />
      </svg>
    `;
    const dataUri = `data:image/svg+xml,${encodeURIComponent(svgContent)}`;
    feImageRef.current.setAttribute('href', dataUri);
  }, [size, borderRadius, blur, uniqueId]);

  const scale = distortionScale * displace;

  return (
    <div
      ref={containerRef}
      style={{
        borderRadius: `${borderRadius}px`,
        backdropFilter: `url(#${filterId}) blur(${blur}px) saturate(${saturation})`,
        WebkitBackdropFilter: `blur(${blur}px) saturate(${saturation})`,
        background: `rgba(15, 23, 42, ${Math.min(0.85, backgroundOpacity + 0.36)})`,
        boxShadow:
          '0 8px 32px rgba(2, 6, 23, 0.42), inset 0 1px 0 0 rgba(255, 255, 255, 0.14), inset 0 -1px 0 0 rgba(255, 255, 255, 0.05)',
      }}
      className={`relative border border-white/12 ${className}`}
    >
      <svg
        className="pointer-events-none absolute inset-0 h-0 w-0 opacity-0"
        aria-hidden="true"
      >
        <defs>
          <filter id={filterId} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
            <feImage
              ref={feImageRef}
              x="0"
              y="0"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              result="map"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale={scale}
              xChannelSelector="R"
              yChannelSelector="B"
              result="displaced"
            />
            <feGaussianBlur in="displaced" stdDeviation={displace * 0.35} />
          </filter>
        </defs>
      </svg>
      {children}
    </div>
  );
}
