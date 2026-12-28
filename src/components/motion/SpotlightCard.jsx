import React, { useRef, useState, useCallback } from 'react';

/**
 * Card surface with a subtle mouse-following Crafture Forest-Green spotlight effect.
 */
// Round71: array className/spotlightColor/size coercion se asal
// style fake — s71/n71 guard, children React-node salamat.
const s71 = (v) => (typeof v === 'string' ? v : '');
const n71 = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
export default function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(21, 128, 61, 0.08)',
  size = 360,
  ...props
}) {
  const containerRef = useRef(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = useCallback((e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  const handleMouseEnter = useCallback(() => {
    setOpacity(1);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setOpacity(0);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-white transition-all duration-200 hover:border-emerald-200/80 hover:shadow-sm ${s71(className)}`}
      {...props}
    >
      {/* Radial Spotlight Glow */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity,
          background: `radial-gradient(${n71(size, 360)}px circle at ${position.x}px ${position.y}px, ${s71(spotlightColor) || 'rgba(21, 128, 61, 0.08)'}, transparent 80%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
