import React from 'react';
import { motion } from 'framer-motion';

/**
 * Forest-Green CTA button with subtle animated edge shimmer & spring micro-tap.
 */
// Round70: array size/type/className coercion se asal CTA variant fake — s70.
const s70 = (v) => (typeof v === 'string' ? v : '');
export default function ShimmerButton({
  children,
  onClick,
  disabled = false,
  className = '',
  size = 'md',
  type = 'button',
  ...props
}) {
  const sizeClasses = {
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-9 px-3.5 text-xs gap-2',
    lg: 'h-10 px-4 text-sm gap-2',
  }[s70(size)] || 'h-9 px-3.5 text-xs gap-2';

  return (
    <motion.button
      type={s70(type) || 'button'}
      onClick={onClick}
      disabled={disabled}
      whileHover={disabled ? undefined : { scale: 1.015 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 450, damping: 25 }}
      className={`group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-lg bg-[#15803D] font-medium text-white shadow-xs transition-colors hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50 ${sizeClasses} ${s70(className)}`}
      {...props}
    >
      {/* Light shimmer sweep across button */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-full top-0 block -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent opacity-0 transition-opacity duration-500 group-hover:animate-[shimmer_1.4s_infinite] group-hover:opacity-100"
      />
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </motion.button>
  );
}
