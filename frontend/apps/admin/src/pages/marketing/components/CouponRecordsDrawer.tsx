import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  DataTable,
  Drawer,
  Empty,
  FormField,
  Icon,
  Select,
  StatusBadge,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import {
  COUPON_RECORD_STATUS,
  COUPON_RECORD_STATUS_OPTIONS,
  MetaTag,
  RECEIVE_SOURCE,
} from './shared';

type CouponAdminDto = components['schemas']['CouponAdminDto'];
type CouponRecordAdminDto = components['schemas']['CouponRecordAdminDto'];
type PageCouponRecordAdminDto = components['schemas']['PageCouponRecordAdminDto'];

const PAGE_SIZE = 10;

export interface CouponRecordsDrawerProps {
  coupon: CouponAdminDto | null;
  open: boolean;
  onClose: () => void;
}

/** 优惠券领取记录抽屉：按状态筛选、分页查看会员领取/使用情况。 */
export function CouponRecordsDrawer({ coupon, open, onClose }: CouponRecordsDrawerProps) {
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (open) {
      setStatusFilter('');
      setPage(1);
    }
  }, [open, coupon?.id]);

  const couponId = coupon?.id ?? 0;

  const query = useQuery({
    queryKey: ['admin', 'coupon-records', couponId, statusFilter, page],
    queryFn: () =>
      apiCall<PageCouponRecordAdminDto>(
        adminClient.GET('/api/admin/coupons/{id}/records', {
          params: {
            path: { id: couponId },
            query: {
              status: statusFilter === '' ? undefined : Number(statusFilter),
              page,
              size: PAGE_SIZE,
            },
          },
        }),
      ),
    enabled: open && coupon !== null,
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  });

  const data = query.data;

  useEffect(() => {
    if (!data) return;
    const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    if (page > totalPages) setPage(totalPages);
  }, [data, page]);

  const columns = useMemo<DataTableColumn<CouponRecordAdminDto>[]>(
    () => [
      {
        key: 'user',
        title: '用户',
        width: 170,
        render: (row) => (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-900" title={row.userNickname}>
              {row.userNickname || '未命名会员'}
            </p>
            <p className="mt-0.5 font-mono text-xs text-ink-500">{row.userMobile || '—'}</p>
          </div>
        ),
      },
      {
        key: 'source',
        title: '来源',
        width: 100,
        render: (row) => <MetaTag meta={RECEIVE_SOURCE[row.receiveSource] ?? RECEIVE_SOURCE[0]} />,
      },
      {
        key: 'status',
        title: '状态',
        width: 96,
        render: (row) => (
          <StatusBadge map={COUPON_RECORD_STATUS} value={row.status} size="sm" />
        ),
      },
      {
        key: 'validity',
        title: '有效期',
        width: 168,
        render: (row) => (
          <span className="flex flex-col gap-0.5 text-xs leading-5 whitespace-nowrap text-ink-600">
            <span>{formatDateTime(row.validStartAt)}</span>
            <span className="text-ink-400">至 {formatDateTime(row.validEndAt)}</span>
          </span>
        ),
      },
      {
        key: 'orderNo',
        title: '订单号',
        width: 168,
        render: (row) =>
          row.orderNo ? (
            <span className="font-mono text-xs text-ink-700" title={row.orderNo}>
              {row.orderNo}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'createdAt',
        title: '领取时间',
        width: 140,
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-600">
            {formatDateTime(row.createdAt)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="xl"
      title={coupon ? `领取记录 · ${coupon.name}` : '领取记录'}
      description={
        coupon
          ? `券编号 ${coupon.couponNo} · 已领 ${coupon.receivedCount} 张 / 已用 ${coupon.usedCount} 张`
          : undefined
      }
      footer={
        <Button variant="outline" onClick={onClose}>
          关闭
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <FormField label="记录状态" htmlFor="coupon-record-status" className="w-44">
            <Select
              id="coupon-record-status"
              options={COUPON_RECORD_STATUS_OPTIONS}
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
            />
          </FormField>
          {data ? (
            <span className="pb-2 text-xs text-ink-500">
              共 <span className="font-medium text-ink-800">{data.total}</span> 条记录
            </span>
          ) : null}
        </div>

        {query.isError && !data ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-danger-200 bg-danger-50/60 px-4 py-10 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-danger-100 text-danger-600">
              <Icon name="alert-circle" size={22} />
            </span>
            <p className="mt-3 text-sm font-medium text-ink-900">领取记录加载失败</p>
            <p className="mt-1 max-w-sm text-xs leading-5 text-ink-500">
              {getErrorMessage(query.error, '无法获取领取记录，请稍后重试')}
            </p>
            {getApiErrorCode(query.error) !== undefined ? (
              <p className="mt-1 font-mono text-[11px] text-ink-400">
                错误码：{getApiErrorCode(query.error)}
              </p>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              leftIcon={<Icon name="refresh" size={14} />}
              loading={query.isFetching}
              onClick={() => void query.refetch()}
            >
              重试
            </Button>
          </div>
        ) : (
          <>
            {query.isError && data ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700"
              >
                <span className="break-words">
                  刷新失败：{getErrorMessage(query.error)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  loading={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : null}

            <DataTable
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={query.isLoading}
              minWidth={760}
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-coupon-records-columns"
              pagination={{
                page,
                size: PAGE_SIZE,
                total: data?.total ?? 0,
                onChange: (nextPage) => setPage(nextPage),
                showSizeChanger: false,
                pageSizeOptions: [PAGE_SIZE],
              }}
              empty={
                <Empty
                  size="sm"
                  icon="ticket"
                  title="暂无领取记录"
                  description={
                    statusFilter === ''
                      ? '该优惠券尚未发放或被领取，可尝试定向发放'
                      : '当前状态下没有领取记录，换个状态筛选试试'
                  }
                />
              }
            />
          </>
        )}
      </div>
    </Drawer>
  );
}

export default CouponRecordsDrawer;
