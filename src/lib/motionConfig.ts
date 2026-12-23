import type { AnimationQuality } from '../types/finance';

export interface MotionSpec {
  quality: AnimationQuality;
  label: string;
  desc: string;
  durationMs: number;
  pageOffsetPx: number;
  enableCounters: boolean;
  enableStagger: boolean;
  enablePulse: boolean;
}

export const MOTION_SPECS: Record<AnimationQuality, MotionSpec> = {
  off: {
    quality: 'off',
    label: 'Mati (Off)',
    desc: 'Tanpa transisi untuk efisiensi baterai dan aksesibilitas maksimal.',
    durationMs: 0,
    pageOffsetPx: 0,
    enableCounters: false,
    enableStagger: false,
    enablePulse: false,
  },
  essential: {
    quality: 'essential',
    label: 'Esensial',
    desc: 'Hanya umpan balik minimal pada tombol dan dialog.',
    durationMs: 120,
    pageOffsetPx: 4,
    enableCounters: false,
    enableStagger: false,
    enablePulse: false,
  },
  standard: {
    quality: 'standard',
    label: 'Standar',
    desc: 'Transisi halus dan cepat (default yang direkomendasikan).',
    durationMs: 200,
    pageOffsetPx: 8,
    enableCounters: true,
    enableStagger: true,
    enablePulse: true,
  },
  high: {
    quality: 'high',
    label: 'Tinggi',
    desc: 'Transisi lebih ekspresif untuk grafik, kartu, dan panel.',
    durationMs: 320,
    pageOffsetPx: 14,
    enableCounters: true,
    enableStagger: true,
    enablePulse: true,
  },
  cinematic: {
    quality: 'cinematic',
    label: 'Sinematik',
    desc: 'Easin halus bergaya presentasi editorial (gunakan pada perangkat bertenaga).',
    durationMs: 460,
    pageOffsetPx: 20,
    enableCounters: true,
    enableStagger: true,
    enablePulse: true,
  },
};

const STORAGE_KEY = 'uang_kas_motion_quality';

export function loadMotionQuality(): AnimationQuality {
  try {
    const val = localStorage.getItem(STORAGE_KEY) as AnimationQuality | null;
    if (val && val in MOTION_SPECS) return val;
  } catch {
    // ignore
  }
  return 'standard';
}

export function saveMotionQuality(q: AnimationQuality) {
  try {
    localStorage.setItem(STORAGE_KEY, q);
    document.documentElement.dataset.motion = q;
  } catch {
    // ignore
  }
}

export function getEffectiveMotionSpec(quality: AnimationQuality): MotionSpec {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return MOTION_SPECS.off;
  return MOTION_SPECS[quality] ?? MOTION_SPECS.standard;
}
