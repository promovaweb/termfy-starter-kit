/**
 * Motion presets of the web interface (spec 1.0.0-web-mode, adapted from Mcpfy), for `motion/react`.
 * Durations mirror the CSS tokens (--dur-micro 120 ms, --dur-short 180 ms,
 * --dur-panel 240 ms). `MotionConfig reducedMotion="user"` in main.tsx
 * drops transforms when the person asks for reduced motion and keeps the
 * opacity, which is the reduced version the spec asks for.
 */
import type { TargetAndTransition, Transition, Variants } from "motion/react";

/** Ease-out used by entrances (cubic-bezier of --ease-out). */
export const easeOut = [0.22, 1, 0.36, 1] as const;

/** Route entrance: fade and 8 px rise in 180 ms. */
export const routeTransition: { initial: TargetAndTransition; animate: TargetAndTransition; transition: Transition } = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, ease: easeOut },
};

/** Parent of a short cascade: 30 ms between children, capped by short lists. */
export const listParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.03 } },
};

/** Child of a short cascade: fade and 4 px rise. */
export const listItem: Variants = {
  hidden: { opacity: 0, y: 4 },
  show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: easeOut } },
};
