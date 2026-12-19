import { cn } from '@sylvie/shared';
import { Icon, type IconName } from '@sylvie/ui';

export interface ServicePromisesProps {
  className?: string;
}

const PROMISES: ReadonlyArray<{ icon: IconName; title: string; description: string }> = [
  { icon: 'shield', title: '正品保障', description: '官方直采，假一赔十' },
  { icon: 'truck', title: '极速发货', description: '现货 24 小时内发出' },
  { icon: 'rotate-ccw', title: '7 天无理由', description: '签收后 7 天内可退换' },
  { icon: 'headset', title: '贴心客服', description: '每日 9:00–22:00 在线' },
];

/** 首页 / 列表页服务承诺条。 */
export function ServicePromises({ className }: ServicePromisesProps) {
  return (
    <section
      aria-label="服务承诺"
      className={cn(
        'grid grid-cols-2 gap-3 rounded-2xl border border-ink-200/70 bg-surface p-3 shadow-xs sm:grid-cols-4 sm:gap-4 sm:p-5',
        className,
      )}
    >
      {PROMISES.map((item) => (
        <div key={item.title} className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100/80">
            <Icon name={item.icon} size={19} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-900 sm:text-sm">{item.title}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-ink-500">{item.description}</p>
          </div>
        </div>
      ))}
    </section>
  );
}

export default ServicePromises;
