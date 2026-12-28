import React from 'react';
import { motion } from 'framer-motion';

/**
 * Smooth mount / route content animation wrapper.
 */
// Round71: array className React render se asal class fake — s71 guard.
const s71 = (v) => (typeof v === 'string' ? v : '');
export default function AnimatedContent({
  children,
  className = '',
  delay = 0,
  yOffset = 8,
  ...props
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{
        duration: 0.28,
        delay,
        ease: [0.16, 1, 0.3, 1], // snappy spring-like cubic bezier
      }}
      className={s71(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
}
