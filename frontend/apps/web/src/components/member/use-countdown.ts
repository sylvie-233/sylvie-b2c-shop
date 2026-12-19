'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface SmsCountdown {
  /** 剩余秒数（0 表示可再次发送） */
  remaining: number;
  /** 是否处于倒计时中 */
  active: boolean;
  /** 从指定秒数开始倒计时（默认 60 秒） */
  start: (seconds?: number) => void;
  /** 立即结束倒计时 */
  reset: () => void;
}

/**
 * 短信验证码 60 秒倒计时（基于截止时间戳，避免页面切后台后计时漂移）。
 */
export function useSmsCountdown(defaultSeconds = 60): SmsCountdown {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const defaultRef = useRef(defaultSeconds);
  defaultRef.current = defaultSeconds;

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setDeadline(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const start = useCallback((seconds?: number) => {
    const target = Math.max(1, Math.floor(seconds ?? defaultRef.current));
    setRemaining(target);
    setDeadline(Date.now() + target * 1000);
  }, []);

  const reset = useCallback(() => {
    setRemaining(0);
    setDeadline(null);
  }, []);

  return { remaining, active: remaining > 0, start, reset };
}
