'use client';

import { useEffect, useMemo, useState } from 'react';
import { centsToYuan, cn, formatMoney, yuanToCents } from '@sylvie/shared';
import { Button, Input } from '@sylvie/ui';

export interface PricePreset {
  label: string;
  min: string | null;
  max: string | null;
}

/** 默认价格区间预设（min/max 均为规范化后的两位小数元字符串，null 表示不限）。 */
export const DEFAULT_PRICE_PRESETS: readonly PricePreset[] = [
  { label: '¥0 - ¥1,000', min: null, max: '1000.00' },
  { label: '¥1,000 - ¥3,000', min: '1000.00', max: '3000.00' },
  { label: '¥3,000 - ¥5,000', min: '3000.00', max: '5000.00' },
  { label: '¥5,000 - ¥8,000', min: '5000.00', max: '8000.00' },
  { label: '¥8,000 以上', min: '8000.00', max: null },
];

const MAX_AMOUNT_CENTS = 999_999_999_999;

function cleanPriceText(raw: string): string {
  return raw.trim().replace(/[¥￥,\s]/g, '');
}

/**
 * 把用户输入或 URL 参数归一化为两位小数的金额字符串（如 "1000" → "1000.00"）。
 * 非数字、负数、超过两位小数或超出范围返回 null。
 */
export function canonicalizePrice(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = cleanPriceText(String(raw));
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  try {
    const cents = yuanToCents(cleaned);
    if (cents < 0 || cents > MAX_AMOUNT_CENTS) return null;
    return centsToYuan(cents);
  } catch {
    return null;
  }
}

/** 从 URL 的 minPrice/maxPrice 中解析合法区间；非法或最低价高于最高价时忽略该区间。 */
export function parsePriceRangeParams(
  minRaw: string | null | undefined,
  maxRaw: string | null | undefined,
): { minPrice: string | null; maxPrice: string | null } {
  const minPrice = canonicalizePrice(minRaw);
  const maxPrice = canonicalizePrice(maxRaw);
  if (minPrice && maxPrice && yuanToCents(minPrice) > yuanToCents(maxPrice)) {
    return { minPrice: null, maxPrice: null };
  }
  return { minPrice, maxPrice };
}

/** 生成价格区间展示文案，如「¥1,000.00 - ¥3,000.00」「¥8,000.00 以上」。 */
export function formatPriceRangeLabel(
  minPrice: string | null | undefined,
  maxPrice: string | null | undefined,
): string {
  const min = minPrice ?? null;
  const max = maxPrice ?? null;
  if (min && max) {
    return `¥${formatMoney(min, { showSymbol: false })} - ¥${formatMoney(max, { showSymbol: false })}`;
  }
  if (min) return `¥${formatMoney(min, { showSymbol: false })} 以上`;
  if (max) return `¥${formatMoney(max, { showSymbol: false })} 以下`;
  return '不限';
}

type PriceDraftState = { kind: 'empty' } | { kind: 'valid'; value: string } | { kind: 'invalid' };

function parseDraft(raw: string): PriceDraftState {
  const cleaned = cleanPriceText(raw);
  if (!cleaned) return { kind: 'empty' };
  const canonical = canonicalizePrice(cleaned);
  return canonical ? { kind: 'valid', value: canonical } : { kind: 'invalid' };
}

export interface PriceFilterProps {
  minPrice: string | null;
  maxPrice: string | null;
  onChange: (minPrice: string | null, maxPrice: string | null) => void;
  presets?: readonly PricePreset[];
  disabled?: boolean;
  className?: string;
}

/**
 * 价格区间筛选：预设快捷区间 + 自定义 min/max 输入（就地校验，整数分比较）。
 * 受控于外部的规范化金额字符串；本地输入草稿与外部同步，避免 URL 更新导致输入抖动。
 */
export function PriceFilter({
  minPrice,
  maxPrice,
  onChange,
  presets = DEFAULT_PRICE_PRESETS,
  disabled = false,
  className,
}: PriceFilterProps) {
  const [minDraft, setMinDraft] = useState(minPrice ?? '');
  const [maxDraft, setMaxDraft] = useState(maxPrice ?? '');

  useEffect(() => {
    setMinDraft(minPrice ?? '');
    setMaxDraft(maxPrice ?? '');
  }, [minPrice, maxPrice]);

  const validation = useMemo(() => {
    const minState = parseDraft(minDraft);
    const maxState = parseDraft(maxDraft);
    const minValue = minState.kind === 'valid' ? minState.value : null;
    const maxValue = maxState.kind === 'valid' ? maxState.value : null;

    if (minState.kind === 'invalid' || maxState.kind === 'invalid') {
      return {
        error: '请输入有效金额（非负数字，最多两位小数）',
        min: minValue,
        max: maxValue,
        minInvalid: minState.kind === 'invalid',
        maxInvalid: maxState.kind === 'invalid',
        valid: false,
      };
    }
    if (minValue && maxValue && yuanToCents(minValue) > yuanToCents(maxValue)) {
      return {
        error: '最低价不能高于最高价',
        min: minValue,
        max: maxValue,
        minInvalid: true,
        maxInvalid: true,
        valid: false,
      };
    }
    return {
      error: null as string | null,
      min: minValue,
      max: maxValue,
      minInvalid: false,
      maxInvalid: false,
      valid: true,
    };
  }, [minDraft, maxDraft]);

  const unchanged = validation.min === minPrice && validation.max === maxPrice;
  const applyDisabled = disabled || !validation.valid || unchanged;

  const handleApply = () => {
    if (applyDisabled) return;
    onChange(validation.min, validation.max);
  };

  const hasRange = Boolean(minPrice || maxPrice);

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink-800">价格区间</h3>
        {hasRange && !disabled ? (
          <button
            type="button"
            onClick={() => onChange(null, null)}
            className="rounded text-xs text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            清除
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="价格区间预设">
        {presets.map((preset) => {
          const active = minPrice === preset.min && maxPrice === preset.max;
          return (
            <button
              key={preset.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => (active ? onChange(null, null) : onChange(preset.min, preset.max))}
              className={cn(
                'inline-flex h-8 items-center rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:pointer-events-none disabled:opacity-55',
                active
                  ? 'border-brand-500 bg-brand-50 font-medium text-brand-700'
                  : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-600',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              size="sm"
              inputMode="decimal"
              autoComplete="off"
              placeholder="最低价"
              aria-label="最低价（元）"
              value={minDraft}
              disabled={disabled}
              invalid={validation.minInvalid}
              onChange={(event) => setMinDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleApply();
                }
              }}
            />
          </div>
          <span aria-hidden="true" className="shrink-0 text-xs text-ink-400">
            —
          </span>
          <div className="min-w-0 flex-1">
            <Input
              size="sm"
              inputMode="decimal"
              autoComplete="off"
              placeholder="最高价"
              aria-label="最高价（元）"
              value={maxDraft}
              disabled={disabled}
              invalid={validation.maxInvalid}
              onChange={(event) => setMaxDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleApply();
                }
              }}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            disabled={applyDisabled}
            onClick={handleApply}
          >
            确定
          </Button>
        </div>
        {validation.error ? (
          <p role="alert" className="mt-1.5 text-xs leading-4 text-danger-600">
            {validation.error}
          </p>
        ) : (
          <p className="mt-1.5 text-[11px] leading-4 text-ink-400">
            输入自定义价格（元），留空表示不限
          </p>
        )}
      </div>
    </div>
  );
}

export default PriceFilter;
