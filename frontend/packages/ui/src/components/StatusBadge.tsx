'use client';

import { forwardRef, type HTMLAttributes } from 'react';
import type { StatusMeta, Tone } from '@sylvie/shared';
import { Tag, type TagSize } from './Tag';
import type { ToneVariant } from '../lib/tones';

export type { StatusMeta };

export interface StatusBadgeProps extends Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'onClose'
> {
  /** 直接传入状态元数据（可由 shared 的 getXxxStatusMeta 获取） */
  meta?: StatusMeta;
  /** 配合 map + value 查表 */
  map?: Partial<Record<string | number, StatusMeta>>;
  value?: string | number | null;
  /** 覆盖 label（优先级最高） */
  label?: string | number;
  /** 覆盖 tone（优先级最高） */
  tone?: Tone;
  variant?: ToneVariant;
  size?: TagSize;
  dot?: boolean;
}

/**
 * 状态标签：把 shared 的状态枚举（label / tone）映射为统一的视觉样式。
 * 用法示例：
 *   <StatusBadge meta={getOrderStatusMeta(order.status)} />
 *   <StatusBadge map={ORDER_STATUS} value={order.status} />
 */
export const StatusBadge = forwardRef<HTMLSpanElement, StatusBadgeProps>(function StatusBadge(
  { meta, map, value, label, tone, variant = 'soft', size = 'md', dot = true, className, ...rest },
  ref,
) {
  const fromMap = !meta && map && value !== null && value !== undefined ? map[value] : undefined;
  const resolved = meta ?? fromMap;
  const finalLabel = label ?? resolved?.label ?? value ?? '未知';
  const finalTone = tone ?? resolved?.tone ?? 'neutral';

  return (
    <Tag
      ref={ref}
      tone={finalTone}
      variant={variant}
      size={size}
      dot={dot}
      className={className}
      {...rest}
    >
      {finalLabel}
    </Tag>
  );
});
