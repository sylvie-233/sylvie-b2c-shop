import { Icon, cn } from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import type { AdminOrderDetailDto } from './orderMeta';

type StepState = 'done' | 'current' | 'upcoming' | 'danger';

interface ProgressStep {
  key: string;
  label: string;
  time?: string | null;
  state: StepState;
}

function resolveBaseState(step: { done: boolean }, notDoneMarked: { value: boolean }): StepState {
  if (step.done) return 'done';
  if (!notDoneMarked.value) {
    notDoneMarked.value = true;
    return 'current';
  }
  return 'upcoming';
}

function buildSteps(order: AdminOrderDetailDto): ProgressStep[] {
  if (order.orderStatus === 4) {
    const steps: ProgressStep[] = [
      { key: 'created', label: '提交订单', time: order.createdAt, state: 'done' },
    ];
    if (order.paidAt) {
      steps.push({ key: 'paid', label: '支付成功', time: order.paidAt, state: 'done' });
    }
    steps.push({ key: 'cancelled', label: '已取消', time: order.cancelledAt, state: 'danger' });
    return steps;
  }

  const base = [
    { key: 'created', label: '提交订单', time: order.createdAt, done: true },
    {
      key: 'paid',
      label: '支付成功',
      time: order.paidAt,
      done: Boolean(order.paidAt) || order.orderStatus !== 0,
    },
    {
      key: 'delivered',
      label: '商家发货',
      time: order.deliveredAt,
      done: Boolean(order.deliveredAt),
    },
    {
      key: 'received',
      label: '确认收货',
      time: order.receivedAt || order.finishedAt,
      done: order.orderStatus === 3 || Boolean(order.receivedAt),
    },
  ];

  if (order.orderStatus === 3) {
    return base.map((step) => ({ ...step, state: 'done' as const }));
  }

  if (order.orderStatus === 5) {
    const marked = { value: false };
    const steps: ProgressStep[] = base.map((step) => ({
      ...step,
      state: resolveBaseState(step, marked),
    }));
    steps.push({
      key: 'aftersale',
      label: '售后处理中',
      time: undefined,
      state: marked.value ? 'upcoming' : 'current',
    });
    return steps;
  }

  const marked = { value: false };
  return base.map((step) => ({
    ...step,
    state: resolveBaseState(step, marked),
  }));
}

const NODE_CLASSES: Record<StepState, string> = {
  done: 'border-brand-500 bg-brand-500 text-white',
  current: 'border-brand-500 bg-brand-50 text-brand-600 ring-4 ring-brand-100',
  upcoming: 'border-ink-200 bg-surface text-ink-400',
  danger: 'border-danger-500 bg-danger-50 text-danger-600',
};

const LABEL_CLASSES: Record<StepState, string> = {
  done: 'text-ink-900',
  current: 'text-brand-700',
  upcoming: 'text-ink-500',
  danger: 'text-danger-700',
};

function stepTimeText(step: ProgressStep): string {
  if (step.time) return formatDateTime(step.time);
  if (step.state === 'done') return '已完成';
  if (step.state === 'current') return '进行中';
  if (step.state === 'danger') return '已关闭';
  return '待处理';
}

export interface OrderProgressProps {
  order: AdminOrderDetailDto;
}

/** 订单履约进度：提交订单 → 支付 → 发货 → 确认收货，支持取消与售后中状态。 */
export function OrderProgress({ order }: OrderProgressProps) {
  const steps = buildSteps(order);

  return (
    <ol aria-label="订单进度" className="flex w-full items-start overflow-x-auto pt-1 pb-1">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <li
            key={step.key}
            aria-current={step.state === 'current' ? 'step' : undefined}
            className="relative flex min-w-[112px] flex-1 flex-col items-center px-1 text-center"
          >
            {!isLast ? (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-3.5 left-1/2 h-0.5 w-full',
                  step.state === 'done' ? 'bg-brand-400' : 'bg-ink-200',
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-semibold',
                NODE_CLASSES[step.state],
              )}
            >
              {step.state === 'done' ? (
                <Icon name="check" size={14} strokeWidth={3} />
              ) : step.state === 'danger' ? (
                <Icon name="x" size={13} strokeWidth={3} />
              ) : (
                <span>{index + 1}</span>
              )}
            </span>
            <span className={cn('mt-2 text-xs font-medium', LABEL_CLASSES[step.state])}>
              {step.label}
            </span>
            <span className="mt-0.5 text-[11px] leading-4 whitespace-nowrap text-ink-400">
              {stepTimeText(step)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default OrderProgress;
