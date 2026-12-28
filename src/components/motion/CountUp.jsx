import React, { useEffect, useRef, useState } from 'react';
import { sanitizeCountUp, formatCountUp } from '../../lib/countUpFormat.js';

/**
 * Lightweight tabular-nums animated counter.
 * Supports prefixes ('$', '₹'), decimals, suffixes ('%', '/lead'), and commas.
 * Snaps immediately when prefers-reduced-motion is active.
 */
// Round70: array prefix/suffix/className React render se asal counter fake — s70.
const s70 = (v) => (typeof v === 'string' ? v : '');
export default function CountUp({
  value = 0,
  duration = 0.8,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
}) {
  const { valid, target: numericTarget, decimals: safeDecimals } = sanitizeCountUp(value, decimals);
  const [displayValue, setDisplayValue] = useState(numericTarget);
  const startValueRef = useRef(numericTarget);
  const startTimeRef = useRef(null);
  const animFrameRef = useRef(null);

  useEffect(() => {
    // Check for prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(numericTarget);
      return;
    }

    const startVal = startValueRef.current;
    const endVal = numericTarget;
    if (startVal === endVal) {
      setDisplayValue(endVal);
      return;
    }

    const durationMs = duration * 1000;
    startTimeRef.current = performance.now();

    const animate = (now) => {
      const elapsed = now - startTimeRef.current;
      const progress = Math.min(elapsed / durationMs, 1);
      // Ease-out cubic: 1 - (1 - progress)^3
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * ease;
      setDisplayValue(current);

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        startValueRef.current = endVal;
        setDisplayValue(endVal);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [numericTarget, duration]);

  const formatted = valid ? formatCountUp(displayValue, safeDecimals) : '—';

  return (
    <span className={`font-mono-num tabular-nums inline-block tracking-tight ${s70(className)}`}>
      {s70(prefix)}
      {formatted}
      {s70(suffix)}
    </span>
  );
}
