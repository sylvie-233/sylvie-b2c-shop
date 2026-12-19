import type { components } from '@sylvie/api-client';
import { Icon, cn } from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';

type AfterSaleDetailDto = components['schemas']['AfterSaleDetailDto'];

type StepState = 'done' | 'current' | 'upcoming' | 'danger' | 'muted';

interface ProgressStep {
  key: string;
  label: string;
  time?: string | null;
  state: StepState;
}

function buildSteps(detail: AfterSaleDetailDto): ProgressStep[] {
  const isType0 = detail.type === 0;
  const isType2 = detail.type === 2;

  const raw: Array<{ key: string; label: string; time?: string | null }> = [
    { key: 'apply', label: '提交申请', time: detail.createdAt },
    { key: 'audit', label: '平台审核', time: detail.auditedAt },
  ];
  if (!isType0) {
    raw.push({ key: 'ship', label: '买家寄回', time: detail.returnShippedAt });
    raw.push({ key: 'receive', label: '确认收货', time: detail.receivedAt });
  }
  raw.push({
    key: 'final',
    label: isType2 ? '换货发货' : '执行退款',
    time: isType2 ? detail.exchangeDeliveredAt : detail.finishedAt,
  });
  raw.push({ key: 'finish', label: '完成', time: detail.finishedAt });

  const doneMap: Record<string, boolean> = {
    apply: true,
    audit: Boolean(detail.auditedAt) && detail.status !== 6,
    ship: Boolean(detail.returnShippedAt),
    receive: Boolean(detail.receivedAt),
    final: detail.status === 5,
    finish: detail.status === 5,
  };

  let currentKey: string | null = null;
  let errorKey: string | null = null;
  switch (detail.status) {
    case 0:
      currentKey = 'audit';
      break;
    case 1:
      currentKey = 'ship';
      break;
    case 2:
      currentKey = isType0 ? 'audit' : 'receive';
      break;
    case 3:
    case 4:
      currentKey = 'final';
      break;
    case 6:
      errorKey = 'audit';
      break;
    default:
      break;
  }

  let mutedAssigned = false;
  return raw.map((step) => {
    if (errorKey === step.key) {
      return { ...step, label: '审核拒绝', state: 'danger' as const };
    }
    if (doneMap[step.key]) return { ...step, state: 'done' as const };
    if (currentKey === step.key) return { ...step, state: 'current' as const };
    if (detail.status === 7 && !mutedAssigned) {
      mutedAssigned = true;
      return { ...step, state: 'muted' as const };
    }
    return { ...step, state: 'upcoming' as const };
  });
}

const NODE_CLASSES: Record<StepState, string> = {
  done: 'border-brand-500 bg-brand-500 text-white',
  current: 'border-brand-500 bg-brand-50 text-brand-600 ring-4 ring-brand-100',
  upcoming: 'border-ink-200 bg-surface text-ink-400',
  danger: 'border-danger-500 bg-danger-50 text-danger-600',
  muted: 'border-ink-300 bg-ink-100 text-ink-500',
};

const LABEL_CLASSES: Record<StepState, string> = {
  done: 'text-ink-900',
  current: 'text-brand-700',
  upcoming: 'text-ink-500',
  danger: 'text-danger-700',
  muted: 'text-ink-500',
};

function stepTimeText(step: ProgressStep): string {
  if (step.time) return formatDateTime(step.time);
  if (step.state === 'done') return '已完成';
  if (step.state === 'current') return '进行中';
  if (step.state === 'danger') return '已拒绝';
  if (step.state === 'muted') return '已关闭';
  return '待处理';
}

export interface AfterSaleProgressProps {
  detail: AfterSaleDetailDto;
}

/** 售后处理进度：按类型展示 仅退款 / 退货退款 / 换货 的处理链路。 */
export function AfterSaleProgress({ detail }: AfterSaleProgressProps) {
  const steps = buildSteps(detail);

  return (
    <ol aria-label="售后处理进度" className="flex w-full items-start overflow-x-auto pt-1 pb-1">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <li
            key={step.key}
            aria-current={step.state === 'current' ? 'step' : undefined}
            className="relative flex min-w-[104px] flex-1 flex-col items-center px-1 text-center"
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
              ) : step.state === 'muted' ? (
                <Icon name="minus" size={13} strokeWidth={3} />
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

export default AfterSaleProgress;
