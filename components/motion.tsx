"use client";

import { animate, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useState } from "react";

export const EASE = [0.22, 1, 0.36, 1] as const;
export const SPRING = { type: "spring", stiffness: 420, damping: 32 } as const;

export function Rise({ delay = 0, className, children }: { delay?: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

export function Ticker({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    const controls = animate(0, value, {
      ...(reduced ? { duration: 0 } : { type: "spring", duration: 1.2, bounce: 0 }),
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => controls.stop();
  }, [value, reduced]);
  return <span className="tabular">{shown}</span>;
}

/** A few pixels of pull toward the pointer, plus a spring press. */
export function Magnetic({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const x = useSpring(useMotionValue(0), SPRING);
  const y = useSpring(useMotionValue(0), SPRING);
  const pull = (n: number) => Math.max(-4, Math.min(4, n * 0.12));
  return (
    <motion.span
      className={`inline-flex ${className}`}
      style={{ x, y }}
      whileTap={reduced ? undefined : { scale: 0.96 }}
      onPointerMove={(e) => {
        if (reduced || e.pointerType !== "mouse") return;
        const box = e.currentTarget.getBoundingClientRect();
        x.set(pull(e.clientX - box.left - box.width / 2));
        y.set(pull(e.clientY - box.top - box.height / 2));
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.span>
  );
}
