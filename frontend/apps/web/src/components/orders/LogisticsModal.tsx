'use client';

import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { formatDateTime } from '@sylvie/shared';
import { Button, Empty, Icon, Modal, Skeleton, Tag, useToast } from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { LogisticsTimeline } from './LogisticsTimeline';
import { copyText, orderLogisticsKey } from './order-utils';

export interface LogisticsModalProps {
  open: boolean;
  orderNo: string;
  onClose: () => void;
}

function LogisticsContentSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="物流信息加载中">
      <div className="flex items-center gap-3 rounded-xl border border-ink-200 p-4">
        <Skeleton className="h-6 w-6" radius="full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-52" />
        </div>
      </div>
      <div className="space-y-4">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex gap-3">
            <Skeleton className="h-4 w-4" radius="full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-36" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LogisticsModal({ open, orderNo, onClose }: LogisticsModalProps) {
  const toast = useToast();

  const logisticsQuery = useQuery({
    queryKey: orderLogisticsKey(orderNo),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/orders/{no}/logistics', {
          params: { path: { no: orderNo } },
        }),
      ),
    enabled: open && Boolean(orderNo),
    staleTime: 10_000,
  });

  const data = logisticsQuery.data;

  const handleCopy = async () => {
    if (!data?.trackingNo) return;
    const ok = await copyText(data.trackingNo);
    if (ok) toast.success('运单号已复制');
    else toast.error('复制失败，请手动长按复制');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="物流信息"
      description={orderNo ? `订单号：${orderNo}` : undefined}
      size="md"
      footer={
        <Button variant="outline" size="md" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {logisticsQuery.isPending ? (
        <LogisticsContentSkeleton />
      ) : logisticsQuery.isError ? (
        <div className="rounded-xl border border-danger-200 bg-danger-50/60 p-5 text-center">
          <Icon name="alert-circle" size={24} className="mx-auto text-danger-600" />
          <p className="mt-2 text-sm font-medium text-ink-900">物流信息加载失败</p>
          <p className="mt-1 text-xs text-ink-500">{getErrorMessage(logisticsQuery.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            loading={logisticsQuery.isFetching}
            onClick={() => void logisticsQuery.refetch()}
            leftIcon={<Icon name="refresh" size={14} />}
          >
            重试
          </Button>
        </div>
      ) : !data || !data.delivered ? (
        <Empty
          icon="truck"
          size="sm"
          title="暂无物流信息"
          description="订单发货后，可在这里查看快递公司与物流轨迹。"
        />
      ) : (
        <div>
          <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Icon name="truck" size={17} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink-900">
                    {data.companyName || '快递公司'}
                  </p>
                  <p className="text-xs text-ink-500">运单号</p>
                </div>
              </div>
              {data.state ? (
                <Tag tone="info" variant="soft" size="sm">
                  {data.state}
                </Tag>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-ink-200 bg-surface px-3 py-1.5 font-mono text-sm font-semibold tracking-wide text-ink-900">
                {data.trackingNo || '—'}
              </span>
              {data.trackingNo ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleCopy()}
                  leftIcon={<Icon name="copy" size={14} />}
                >
                  复制单号
                </Button>
              ) : null}
            </div>

            {data.deliveredAt ? (
              <p className="mt-2.5 text-xs text-ink-500">
                发货时间：<span className="tabular-nums">{formatDateTime(data.deliveredAt)}</span>
              </p>
            ) : null}
          </div>

          <div className="mt-5">
            <h3 className="mb-3 text-sm font-semibold text-ink-900">物流轨迹</h3>
            <LogisticsTimeline traces={data.traces ?? []} />
          </div>
        </div>
      )}
    </Modal>
  );
}

export default LogisticsModal;
