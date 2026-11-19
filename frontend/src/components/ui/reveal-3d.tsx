'use client';

import { useRef, type ReactNode } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

type Direction = 'up' | 'left' | 'right';

const directionOffset: Record<Direction, Record<string, number>> = {
  up: { rotateX: 16, y: 42 },
  left: { rotateY: -18, x: -42 },
  right: { rotateY: 18, x: 42 },
};

/**
 * Scroll-triggered 3D perspective entrance.
 * Elements tilt in from 3D space with smooth rotation and settle flat as you scroll,
 * providing authentic depth rather than a flat 2D fade.
 */
export function Reveal3D({
  children,
  className = '',
  direction = 'up',
  delay = 0,
  once = false,
}: {
  children: ReactNode;
  className?: string;
  direction?: Direction;
  delay?: number;
  once?: boolean;
}) {
  const offset = directionOffset[direction];
  return (
    <div className={className} style={{ perspective: 1200 }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.92, ...offset }}
        whileInView={{ opacity: 1, scale: 1, rotateX: 0, rotateY: 0, x: 0, y: 0 }}
        viewport={{ once, amount: 0.15 }}
        transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Continuous scroll-linked parallax drift for background layers
 */
export function Parallax({
  children,
  className = '',
  speed = 0.15,
}: {
  children: ReactNode;
  className?: string;
  speed?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [`${-speed * 100}px`, `${speed * 100}px`]);

  return (
    <div ref={ref} className={className}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}
