import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { getEffectiveMotionSpec } from '../../lib/motionConfig';
import type { AnimationQuality } from '../../types/finance';

export function PageTransition({
  children,
  viewKey,
  quality,
}: {
  children: ReactNode;
  viewKey: string;
  quality: AnimationQuality;
}) {
  const spec = getEffectiveMotionSpec(quality);
  if (spec.durationMs === 0) {
    return <div className="w-full">{children}</div>;
  }
  return (
    <motion.div
      key={viewKey}
      initial={{ opacity: 0, y: spec.pageOffsetPx }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: spec.durationMs / 1000, ease: [0.16, 1, 0.3, 1] }}
      className="w-full"
    >
      {children}
    </motion.div>
  );
}

export function AnimatedCounter({
  value,
  formatFn,
  quality,
}: {
  value: number;
  formatFn: (n: number) => string;
  quality: AnimationQuality;
}) {
  const spec = getEffectiveMotionSpec(quality);
  const [displayed, setDisplayed] = useState(value);

  useEffect(() => {
    if (!spec.enableCounters || spec.durationMs === 0) {
      setDisplayed(value);
      return;
    }
    const startVal = displayed;
    const diff = value - startVal;
    if (diff === 0) return;

    const startTime = performance.now();
    const dur = Math.min(480, spec.durationMs * 2);
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayed(Math.round(startVal + diff * eased));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, spec.enableCounters, spec.durationMs]);

  return <span className="tabular-nums">{formatFn(displayed)}</span>;
}

export function ProgressRing({
  percent,
  size = 56,
  strokeWidth = 5,
  color = 'var(--uk-accent)',
  quality = 'standard',
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  quality?: AnimationQuality;
}) {
  const spec = getEffectiveMotionSpec(quality);
  const clamped = Math.max(0, Math.min(100, percent));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const targetOffset = circ - (clamped / 100) * circ;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0" aria-hidden="true">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--uk-border)"
        strokeWidth={strokeWidth}
      />
      <motion.circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circ}
        initial={spec.durationMs > 0 ? { strokeDashoffset: circ } : false}
        animate={{ strokeDashoffset: targetOffset }}
        transition={{ duration: spec.durationMs > 0 ? Math.max(0.25, spec.durationMs / 600) : 0, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export function AiProcessingBanner({
  active,
  stageLabel,
  quality,
}: {
  active: boolean;
  stageLabel: string;
  quality: AnimationQuality;
}) {
  if (!active) return null;
  const spec = getEffectiveMotionSpec(quality);
  return (
    <div className="flex items-center gap-3 px-4 py-3 border uk-border uk-surface-muted text-xs rounded-[var(--uk-radius)]">
      {spec.enablePulse ? (
        <motion.span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: 'var(--uk-accent)' }}
          animate={{ opacity: [0.35, 1, 0.35], scale: [0.92, 1.08, 0.92] }}
          transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : (
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--uk-accent)' }} />
      )}
      <span className="font-medium">{stageLabel}</span>
    </div>
  );
}
