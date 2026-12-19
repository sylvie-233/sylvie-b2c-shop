'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../cn';
import { IconButton } from './IconButton';
import { useOverlay } from '../lib/useOverlay';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  /** 点击遮罩关闭，默认 true */
  closeOnOverlayClick?: boolean;
  /** Escape 关闭，默认 true */
  closeOnEscape?: boolean;
  /** 显示右上角关闭按钮，默认 true */
  showCloseButton?: boolean;
  className?: string;
  overlayClassName?: string;
  bodyClassName?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** 无 title 时的无障碍名称 */
  'aria-label'?: string;
}

export const Modal = forwardRef<HTMLDivElement, ModalProps>(function Modal(
  {
    open,
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md',
    closeOnOverlayClick = true,
    closeOnEscape = true,
    showCloseButton = true,
    className,
    overlayClassName,
    bodyClassName,
    initialFocusRef,
    'aria-label': ariaLabel,
  },
  ref,
) {
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  useOverlay({
    open: open && mounted,
    onClose,
    containerRef: dialogRef,
    initialFocusRef,
    closeOnEscape,
    trapFocus: true,
    lockScroll: true,
  });

  if (!open || !mounted) return null;

  const hasHeader = Boolean(title || description || showCloseButton);

  const content = (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6',
        overlayClassName,
      )}
    >
      <div
        aria-hidden="true"
        onClick={closeOnOverlayClick ? onClose : undefined}
        className="absolute inset-0 animate-fade-in bg-overlay backdrop-blur-[2px] motion-reduce:animate-none"
      />
      <div
        ref={(node) => {
          dialogRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        aria-label={!title ? (ariaLabel ?? '对话框') : undefined}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex max-h-[calc(100dvh-2rem)] w-full animate-scale-in flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-surface shadow-modal focus:outline-none motion-reduce:animate-none',
          SIZE_CLASSES[size],
          className,
        )}
      >
        {hasHeader ? (
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4">
            <div className="min-w-0">
              {title ? (
                <h2 id={titleId} className="text-base leading-6 font-semibold text-ink-900">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm leading-5 text-ink-500">
                  {description}
                </p>
              ) : null}
            </div>
            {showCloseButton ? (
              <IconButton
                icon="x"
                label="关闭"
                size="sm"
                variant="ghost"
                onClick={onClose}
                className="-mt-1 -mr-1"
              />
            ) : null}
          </div>
        ) : null}
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto px-6',
            hasHeader ? 'pt-2 pb-5' : 'py-5',
            bodyClassName,
          )}
        >
          {children}
        </div>
        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-ink-100 px-6 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(content, document.body);
});
