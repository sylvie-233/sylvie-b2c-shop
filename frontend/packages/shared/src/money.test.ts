import { describe, expect, it } from 'vitest';
import { centsToYuan, formatCents, formatMoney, parseYuan, yuanToCents } from './money';

describe('money', () => {
  it('yuanToCents 避免浮点误差', () => {
    expect(yuanToCents('0.1')).toBe(10);
    expect(yuanToCents('0.29')).toBe(29);
    expect(yuanToCents(19.99)).toBe(1999);
    expect(yuanToCents('0.1') + yuanToCents('0.2')).toBe(yuanToCents('0.3'));
    expect(yuanToCents('1.005')).toBe(101);
    expect(yuanToCents('.5')).toBe(50);
    expect(yuanToCents('-12.34')).toBe(-1234);
  });

  it('yuanToCents 拒绝非法输入', () => {
    expect(() => yuanToCents('abc')).toThrow();
    expect(() => yuanToCents('')).toThrow();
    expect(() => yuanToCents(Number.NaN)).toThrow();
    expect(() => yuanToCents(Number.POSITIVE_INFINITY)).toThrow();
  });

  it('centsToYuan 输出固定两位小数', () => {
    expect(centsToYuan(1999)).toBe('19.99');
    expect(centsToYuan(100)).toBe('1.00');
    expect(centsToYuan(5)).toBe('0.05');
    expect(centsToYuan(-5)).toBe('-0.05');
    expect(centsToYuan(0)).toBe('0.00');
  });

  it('formatMoney 格式化与兜底', () => {
    expect(formatMoney('1299.9')).toBe('¥1,299.90');
    expect(formatMoney('12.3', { showSymbol: false })).toBe('12.30');
    expect(formatMoney(0)).toBe('¥0.00');
    expect(formatMoney('-12.345')).toBe('-¥12.35');
    expect(formatMoney('abc')).toBe('¥0.00');
    expect(formatMoney(null, { fallback: '--' })).toBe('--');
    expect(formatMoney('1234.5', { thousands: false })).toBe('¥1234.50');
  });

  it('formatCents 与 parseYuan', () => {
    expect(formatCents(129990)).toBe('¥1,299.90');
    expect(formatCents(undefined)).toBe('¥0.00');
    expect(parseYuan('12.345')).toBe(12.35);
    expect(parseYuan('1,299')).toBeNull();
    expect(parseYuan('')).toBeNull();
    expect(parseYuan(null)).toBeNull();
  });
});
