'use client';

import { cn, formatDateTime } from '@sylvie/shared';
import type { ApiSchemas } from '@/lib/api-types';

type LogisticsTraceDto = ApiSchemas['LogisticsTraceDto'];

export interface LogisticsTimelineProps {
  traces: LogisticsTraceDto[];
  className?: string;
}

/** 物流轨迹时间轴（后端已按最新在前返回）。 */
export function LogisticsTimeline({ traces, className }: LogisticsTimelineProps) {
  if (traces.length === 0) {
    return <p className="text-sm text-ink-500">暂无物流轨迹，请稍后重试。</p>;
  }

  return (
    <ol className={cn('relative', className)} aria-label="物流轨迹">
      {traces.map((trace, index) => {
        const latest = index === 0;
        const isLast = index === traces.length - 1;
        return (
          <li key={`${trace.time}-${index}`} className={cn('relative flex gap-3', !isLast && 'pb-5')}>
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute top-[18px] bottom-0 left-[7px] w-px bg-ink-200"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                'relative z-10 mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                latest ? 'bg-brand-500 ring-4 ring-brand-100' : 'bg-ink-300',
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-sm leading-5 break-words',
                  latest ? 'font-semibold text-ink-900' : 'text-ink-700',
                )}
              >
                {trace.description}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-400">
                <span className="tabular-nums">{formatDateTime(trace.time)}</span>
                {trace.location ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{trace.location}</span>
                  </>
                ) : null}
                {latest ? (
                  <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] leading-4 font-medium text-brand-700">
                    最新
                  </span>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default LogisticsTimeline;
