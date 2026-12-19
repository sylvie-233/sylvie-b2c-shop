'use client';

import {
  forwardRef,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { formatCountdown, splitCountdown } from '@sylvie/shared';
import { cn } from '../cn';

export interface CountdownProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'prefix'
> {
  /** 目标时间（ISO 字符串 / 时间戳 / Date） */
  target: string | number | Date;
  /** 倒计时归零时触发一次（target 变化后重置） */
  onEnd?: () => void;
  /** 是否始终显示天数段，默认剩余 >= 1 天时显示 */
  showDays?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

const SEGMENT =
  'inline-flex min-w-7 items-center justify-center rounded-md bg-ink-900 px-1.5 py-1 text-xs leading-4 font-semibold text-white tabular-nums';
const COLON = 'px-0.5 text-xs font-semibold text-ink-400';

/**
 * 倒计时组件（精确到秒，避免 SSR 水合不一致：首帧渲染占位符，挂载后计算剩余时间）。
 */
export const Countdown = forwardRef<HTMLDivElement, CountdownProps>(function Countdown(
  { target, onEnd, showDays = false, prefix, suffix, className, ...rest },
  ref,
) {
  const targetMs = useMemo(() => {
    const date = target instanceof Date ? target : new Date(target);
    return date.getTime();
  }, [target]);

  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    if (!Number.isFinite(targetMs)) {
      setRemainingMs(0);
      return;
    }

    let ended = false;
    const update = () => {
      const diff = targetMs - Date.now();
      if (diff <= 0) {
        setRemainingMs(0);
        if (!ended) {
          ended = true;
          onEndRef.current?.();
        }
        return;
      }
      setRemainingMs(diff);
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  const parts = remainingMs === null ? null : splitCountdown(remainingMs);
  const daysVisible = showDays || (parts?.days ?? 0) > 0;
  const displayDays = parts ? String(parts.days).padStart(2, '0') : '--';
  const displayHours = parts ? pad2(parts.hours) : '--';
  const displayMinutes = parts ? pad2(parts.minutes) : '--';
  const displaySeconds = parts ? pad2(parts.seconds) : '--';
  const label =
    remainingMs === null
      ? '倒计时加载中'
      : remainingMs <= 0
        ? '倒计时已结束'
        : `剩余时间 ${formatCountdown(remainingMs, { showDays })}`;

  return (
    <div
      ref={ref}
      role="timer"
      aria-label={label}
      className={cn('inline-flex items-center gap-1.5', className)}
      {...rest}
    >
      {prefix ? <span className="text-xs text-ink-500">{prefix}</span> : null}
      <span aria-hidden="true" className="inline-flex items-center gap-1">
        {daysVisible ? (
          <>
            <span className={SEGMENT}>{displayDays}</span>
            <span className="text-xs text-ink-500">天</span>
            <span className={COLON}>:</span>
          </>
        ) : null}
        <span className={SEGMENT}>{displayHours}</span>
        <span className={COLON}>:</span>
        <span className={SEGMENT}>{displayMinutes}</span>
        <span className={COLON}>:</span>
        <span className={SEGMENT}>{displaySeconds}</span>
      </span>
      {suffix ? <span className="text-xs text-ink-500">{suffix}</span> : null}
    </div>
  );
});
