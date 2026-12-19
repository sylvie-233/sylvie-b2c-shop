import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  formatDate,
  formatDateTime,
  relativeTime,
  splitCountdown,
} from './datetime';
import { cn } from './cn';
import { maskMobile } from './mask';

describe('datetime', () => {
  it('formatDateTime / formatDate 按 Asia/Shanghai 展示', () => {
    const iso = '2026-12-19T10:05:09+08:00';
    expect(formatDateTime(iso)).toBe('2026-12-19 10:05');
    expect(formatDateTime(iso, { withSeconds: true })).toBe('2026-12-19 10:05:09');
    expect(formatDate(iso)).toBe('2026-12-19');
    expect(formatDateTime('2026-12-19T02:00:00Z')).toBe('2026-12-19 10:00');
    expect(formatDateTime('not-a-date')).toBe('');
    expect(formatDate(null)).toBe('');
  });

  it('splitCountdown / formatCountdown', () => {
    expect(splitCountdown(90_000)).toMatchObject({
      days: 0,
      hours: 0,
      minutes: 1,
      seconds: 30,
      totalSeconds: 90,
    });
    expect(formatCountdown(90_125_000)).toBe('1天 01:02:05');
    expect(formatCountdown(65_000)).toBe('00:01:05');
    expect(formatCountdown(-100)).toBe('00:00:00');
    expect(formatCountdown(500, { showDays: true })).toBe('0天 00:00:01');
  });

  it('relativeTime', () => {
    const now = new Date('2026-12-19T12:00:00+08:00');
    expect(relativeTime('2026-12-19T11:59:30+08:00', now)).toBe('刚刚');
    expect(relativeTime('2026-12-19T11:55:00+08:00', now)).toBe('5 分钟前');
    expect(relativeTime('2026-12-19T10:00:00+08:00', now)).toBe('2 小时前');
    expect(relativeTime('2026-12-17T12:00:00+08:00', now)).toBe('2 天前');
    expect(relativeTime('2026-12-01T12:00:00+08:00', now)).toBe('2026-12-01');
    expect(relativeTime('2026-12-19T12:05:00+08:00', now)).toBe('5 分钟后');
  });
});

describe('maskMobile', () => {
  it('脱敏手机号', () => {
    expect(maskMobile('13812345678')).toBe('138****5678');
    expect(maskMobile(' 13812345678 ')).toBe('138****5678');
    expect(maskMobile('')).toBe('');
    expect(maskMobile(null)).toBe('');
    expect(maskMobile('12345')).toBe('12345');
    expect(maskMobile('13812345678', { prefix: 3, suffix: 2 })).toBe('138******78');
  });
});

describe('cn', () => {
  it('合并类名并过滤假值', () => {
    expect(cn('a', false, null, undefined, ['b', ['c']], { d: true, e: false })).toBe('a b c d');
    expect(cn()).toBe('');
  });
});
