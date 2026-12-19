import { cn } from '@sylvie/shared';

export interface CartBadgeProps {
  count: number;
  className?: string;
}

/** 购物车角标：0 不展示，超过 99 显示 99+。 */
export function CartBadge({ count, className }: CartBadgeProps) {
  if (!Number.isFinite(count) || count <= 0) return null;
  const text = count > 99 ? '99+' : String(Math.trunc(count));

  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] leading-none font-bold text-white ring-2 ring-surface tabular-nums',
        className,
      )}
    >
      {text}
    </span>
  );
}

export default CartBadge;
