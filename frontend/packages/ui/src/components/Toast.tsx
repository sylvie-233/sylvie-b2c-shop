'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../cn';
import { TONE_CLASSES } from '../lib/tones';
import { Icon, type IconName } from './Icon';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export type ToastPosition = 'top-center' | 'top-right' | 'bottom-center' | 'bottom-right';

export interface ToastOptions {
  message: ReactNode;
  title?: ReactNode;
  tone?: ToastTone;
  /** 自动关闭毫秒数，默认 3000；传 0 表示不自动关闭 */
  duration?: number;
  /** 指定 id 可用于替换同 id 的旧提示 */
  id?: string;
}

type ToastShortcutOptions = Omit<ToastOptions, 'message' | 'tone'>;

export interface ToastApi {
  show: (options: ToastOptions) => string;
  success: (message: ReactNode, options?: ToastShortcutOptions) => string;
  error: (message: ReactNode, options?: ToastShortcutOptions) => string;
  info: (message: ReactNode, options?: ToastShortcutOptions) => string;
  warning: (message: ReactNode, options?: ToastShortcutOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

export interface ToastProviderProps {
  children: ReactNode;
  /** 默认自动关闭时间（毫秒），默认 3000 */
  duration?: number;
  /** 最多同时展示数量，默认 4 */
  max?: number;
  /** 展示位置，默认 top-center */
  position?: ToastPosition;
}

interface ToastRecord {
  id: string;
  message: ReactNode;
  title?: ReactNode;
  tone: ToastTone;
  duration: number;
}

const TOAST_META: Record<ToastTone, { icon: IconName; colorClass: string }> = {
  success: { icon: 'check-circle', colorClass: TONE_CLASSES.success.icon },
  error: { icon: 'x-circle', colorClass: TONE_CLASSES.danger.icon },
  info: { icon: 'info', colorClass: TONE_CLASSES.info.icon },
  warning: { icon: 'alert-circle', colorClass: TONE_CLASSES.warning.icon },
};

const POSITION_CLASSES: Record<ToastPosition, string> = {
  'top-center': 'top-4 left-1/2 -translate-x-1/2 items-center',
  'top-right': 'top-4 right-4 items-end',
  'bottom-center': 'bottom-4 left-1/2 -translate-x-1/2 items-center',
  'bottom-right': 'bottom-4 right-4 items-end',
};

const DEDUPE_WINDOW_MS = 3000;

const ToastContext = createContext<ToastApi | null>(null);

function getMessageKey(message: ReactNode): string | undefined {
  if (typeof message === 'string') return `s:${message.trim()}`;
  if (typeof message === 'number') return `n:${String(message)}`;
  return undefined;
}

export function ToastProvider({
  children,
  duration: defaultDuration = 3000,
  max = 4,
  position = 'top-center',
}: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [mounted, setMounted] = useState(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const recentRef = useRef<Map<string, { at: number; id: string }>>(new Map());
  const counterRef = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const removeToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback((id: string, duration: number) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    if (duration > 0) {
      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
      timersRef.current.set(id, timer);
    }
  }, []);

  const pauseToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const show = useCallback(
    (options: ToastOptions): string => {
      const { message, title, tone = 'info', duration = defaultDuration, id: providedId } = options;
      const now = Date.now();

      // 清理过期的去重记录
      for (const [key, record] of recentRef.current) {
        if (now - record.at >= DEDUPE_WINDOW_MS) {
          recentRef.current.delete(key);
        }
      }

      const key = getMessageKey(message);
      if (!providedId && key) {
        const recent = recentRef.current.get(key);
        if (recent && now - recent.at < DEDUPE_WINDOW_MS) {
          return recent.id;
        }
      }

      const id = providedId ?? `toast-${now}-${counterRef.current++}`;
      if (key) {
        recentRef.current.set(key, { at: now, id });
      }

      const record: ToastRecord = { id, message, title, tone, duration };
      setToasts((prev) => {
        const filtered = providedId ? prev.filter((item) => item.id !== providedId) : prev;
        const next = [...filtered, record];
        return next.length > max ? next.slice(next.length - max) : next;
      });
      scheduleDismiss(id, duration);
      return id;
    },
    [defaultDuration, max, scheduleDismiss],
  );

  const success = useCallback(
    (message: ReactNode, options?: ToastShortcutOptions) =>
      show({ ...options, message, tone: 'success' }),
    [show],
  );

  const error = useCallback(
    (message: ReactNode, options?: ToastShortcutOptions) =>
      show({ ...options, message, tone: 'error' }),
    [show],
  );

  const info = useCallback(
    (message: ReactNode, options?: ToastShortcutOptions) =>
      show({ ...options, message, tone: 'info' }),
    [show],
  );

  const warning = useCallback(
    (message: ReactNode, options?: ToastShortcutOptions) =>
      show({ ...options, message, tone: 'warning' }),
    [show],
  );

  const dismissAll = useCallback(() => {
    for (const timer of timersRef.current.values()) clearTimeout(timer);
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({ show, success, error, info, warning, dismiss: removeToast, dismissAll }),
    [show, success, error, info, warning, removeToast, dismissAll],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted
        ? createPortal(
            <div
              className={cn(
                'pointer-events-none fixed z-[70] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2',
                POSITION_CLASSES[position],
              )}
            >
              {toasts.map((toast) => {
                const meta = TOAST_META[toast.tone];
                return (
                  <div
                    key={toast.id}
                    role={toast.tone === 'error' ? 'alert' : 'status'}
                    aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
                    onMouseEnter={() => pauseToast(toast.id)}
                    onMouseLeave={() => scheduleDismiss(toast.id, toast.duration)}
                    className="pointer-events-auto flex w-full animate-toast-in items-start gap-3 rounded-xl border border-ink-200/80 bg-surface px-4 py-3 shadow-popover motion-reduce:animate-none"
                  >
                    <Icon name={meta.icon} size={18} className={cn('mt-0.5', meta.colorClass)} />
                    <div className="min-w-0 flex-1">
                      {toast.title ? (
                        <p className="text-sm leading-5 font-medium text-ink-900">{toast.title}</p>
                      ) : null}
                      <div
                        className={cn(
                          'text-sm leading-5 break-words text-ink-700',
                          toast.title ? 'mt-0.5' : undefined,
                        )}
                      >
                        {toast.message}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="关闭提示"
                      onClick={() => removeToast(toast.id)}
                      className="-mt-0.5 -mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast 必须在 <ToastProvider> 内使用');
  }
  return context;
}
