import type { Tone } from '@sylvie/shared';

export type ToneVariant = 'soft' | 'solid' | 'outline';

export interface ToneClassSet {
  soft: string;
  solid: string;
  outline: string;
  dot: string;
  icon: string;
}

/**
 * 语义色映射：全部使用完整 Tailwind 类名字面量，保证 Tailwind 4 能静态扫描到。
 */
export const TONE_CLASSES: Record<Tone, ToneClassSet> = {
  neutral: {
    soft: 'border-ink-200 bg-ink-100 text-ink-700',
    solid: 'border-ink-700 bg-ink-700 text-white',
    outline: 'border-ink-300 bg-transparent text-ink-700',
    dot: 'bg-ink-400',
    icon: 'text-ink-500',
  },
  brand: {
    soft: 'border-brand-200 bg-brand-50 text-brand-700',
    solid: 'border-brand-500 bg-brand-500 text-white',
    outline: 'border-brand-300 bg-transparent text-brand-700',
    dot: 'bg-brand-500',
    icon: 'text-brand-600',
  },
  success: {
    soft: 'border-success-200 bg-success-50 text-success-700',
    solid: 'border-success-600 bg-success-600 text-white',
    outline: 'border-success-200 bg-transparent text-success-700',
    dot: 'bg-success-500',
    icon: 'text-success-600',
  },
  warning: {
    soft: 'border-warning-200 bg-warning-50 text-warning-700',
    solid: 'border-warning-500 bg-warning-500 text-white',
    outline: 'border-warning-200 bg-transparent text-warning-700',
    dot: 'bg-warning-500',
    icon: 'text-warning-600',
  },
  danger: {
    soft: 'border-danger-200 bg-danger-50 text-danger-700',
    solid: 'border-danger-600 bg-danger-600 text-white',
    outline: 'border-danger-200 bg-transparent text-danger-700',
    dot: 'bg-danger-500',
    icon: 'text-danger-600',
  },
  info: {
    soft: 'border-info-200 bg-info-50 text-info-700',
    solid: 'border-info-600 bg-info-600 text-white',
    outline: 'border-info-200 bg-transparent text-info-700',
    dot: 'bg-info-500',
    icon: 'text-info-500',
  },
};

export function toneClass(tone: Tone = 'neutral', variant: ToneVariant = 'soft'): string {
  return TONE_CLASSES[tone][variant];
}
