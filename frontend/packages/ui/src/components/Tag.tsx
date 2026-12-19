'use client';

import { forwardRef, type HTMLAttributes, type MouseEvent } from 'react';
import type { Tone } from '@sylvie/shared';
import { cn } from '../cn';
import { Icon, type IconName } from './Icon';
import { TONE_CLASSES, type ToneVariant } from '../lib/tones';

export type TagSize = 'sm' | 'md';

const SIZE_CLASSES: Record<TagSize, string> = {
  sm: 'h-5 rounded-md px-1.5 text-[11px]',
  md: 'h-6 rounded-lg px-2 text-xs',
};

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'onClose'> {
  tone?: Tone;
  variant?: ToneVariant;
  size?: TagSize;
  dot?: boolean;
  icon?: IconName;
  closable?: boolean;
  onClose?: () => void;
}

export const Tag = forwardRef<HTMLSpanElement, TagProps>(function Tag(
  {
    tone = 'neutral',
    variant = 'soft',
    size = 'md',
    dot = false,
    icon,
    closable = false,
    onClose,
    className,
    children,
    ...rest
  },
  ref,
) {
  const handleClose = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    event.preventDefault();
    onClose?.();
  };

  return (
    <span
      ref={ref}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 border font-medium leading-none whitespace-nowrap',
        SIZE_CLASSES[size],
        TONE_CLASSES[tone][variant],
        className,
      )}
      {...rest}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', TONE_CLASSES[tone].dot)} /> : null}
      {icon ? <Icon name={icon} size={12} strokeWidth={2} /> : null}
      {children}
      {closable ? (
        <button
          type="button"
          aria-label="移除标签"
          onClick={handleClose}
          className="-mr-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full opacity-60 transition-opacity hover:bg-black/5 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <Icon name="x" size={10} strokeWidth={2.5} />
        </button>
      ) : null}
    </span>
  );
});
