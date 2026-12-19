import { useCallback, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  Empty,
  Icon,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { AFTER_SALE_STATUS, ORDER_STATUS, formatDateTime, formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { MemberAvatar } from './components/MemberAvatar';
import { MemberStatusModal } from './components/MemberStatusModal';
import { MemberTagsModal } from './components/MemberTagsModal';
import { PointsAdjustModal } from './components/PointsAdjustModal';
import {
  MEMBER_STATUS,
  formatPoints,
  getGenderLabel,
  getLoginTypeLabel,
  getPointLogTypeMeta,
  getRegisterSourceLabel,
} from './components/memberMeta';

type MemberAdminDto = components['schemas']['MemberAdminDto'];
type MemberDetailDto = components['schemas']['MemberDetailDto'];
type PointLogDto = components['schemas']['PointLogDto'];
type PagePointLogDto = components['schemas']['PagePointLogDto'];
type PageAdminOrderItemDto = components['schemas']['PageAdminOrderItemDto'];
type AdminOrderItemDto = components['schemas']['AdminOrderItemDto'];
type MemberCouponItemDto = components['schemas']['MemberCouponItemDto'];
type PageMemberCouponItemDto = components['schemas']['PageMemberCouponItemDto'];
type AdminAfterSaleItemDto = components['schemas']['AdminAfterSaleItemDto'];
type PageAdminAfterSaleItemDto = components['schemas']['PageAdminAfterSaleItemDto'];

const DEFAULT_LOG_PAGE_SIZE = 10;

function MemberDetailSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载会员详情">
      <Card>
        <CardContent className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 shrink-0" radius="full" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-56" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-32" radius="xl" />
            ))}
          </div>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-6 w-full" />
              ))}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <Skeleton className="h-5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-16 w-full" radius="xl" />
              <Skeleton className="h-16 w-full" radius="xl" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function MemberDetailError({
  message,
  code,
  onRetry,
  retrying,
  onBack,
}: {
  message: string;
  code?: number;
  onRetry?: () => void;
  retrying?: boolean;
  onBack: () => void;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">会员详情加载失败</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button
              leftIcon={<Icon name="refresh" size={15} />}
              loading={Boolean(retrying)}
              onClick={onRetry}
            >
              重试
            </Button>
          ) : null}
          <Button
            variant="outline"
            leftIcon={<Icon name="arrow-left" size={15} />}
            onClick={onBack}
          >
            返回会员列表
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** 会员详情：资料卡、收货地址、积分流水分页、登录日志、最近订单，以及启用禁用/积分调整操作。 */
export default function MemberDetailPage() {
  const { id: idParam = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();

  const memberId = /^[1-9]\d*$/.test(idParam) ? Number(idParam) : Number.NaN;
  const validId = Number.isSafeInteger(memberId) && memberId > 0;

  const canViewOrders = hasPerm('order:view');
  const canViewAfterSales = hasPerm('aftersale:view');
  const canManage = hasPerm('member:manage');
  const canPoints = hasPerm('member:points');

  const [logPage, setLogPage] = useState(1);
  const [logSize, setLogSize] = useState(DEFAULT_LOG_PAGE_SIZE);
  const [statusOpen, setStatusOpen] = useState(false);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['admin', 'members', 'detail', memberId],
    queryFn: () =>
      apiCall<MemberDetailDto>(
        adminClient.GET('/api/admin/members/{id}', { params: { path: { id: memberId } } }),
      ),
    enabled: validId,
  });

  const logsQuery = useQuery({
    queryKey: ['admin', 'members', 'point-logs', memberId, logPage, logSize],
    queryFn: () =>
      apiCall<PagePointLogDto>(
        adminClient.GET('/api/admin/members/{id}/point-logs', {
          params: { path: { id: memberId }, query: { page: logPage, size: logSize } },
        }),
      ),
    enabled: validId,
    placeholderData: keepPreviousData,
  });

  const ordersQuery = useQuery({
    queryKey: ['admin', 'orders', 'list', 'member', memberId],
    queryFn: () =>
      apiCall<PageAdminOrderItemDto>(
        adminClient.GET('/api/admin/orders', {
          params: { query: { userId: memberId, page: 1, size: 10 } },
        }),
      ),
    enabled: validId && canViewOrders,
    placeholderData: keepPreviousData,
  });

  const couponsQuery = useQuery({
    queryKey: ['admin', 'members', 'coupons', memberId],
    queryFn: () =>
      apiCall<PageMemberCouponItemDto>(
        adminClient.GET('/api/admin/member-coupons', {
          params: { query: { userId: memberId, page: 1, size: 5 } },
        }),
      ),
    enabled: validId,
  });

  const afterSalesQuery = useQuery({
    queryKey: ['admin', 'members', 'after-sales', memberId],
    queryFn: () =>
      apiCall<PageAdminAfterSaleItemDto>(
        adminClient.GET('/api/admin/after-sales', {
          params: { query: { userId: memberId, page: 1, size: 5 } },
        }),
      ),
    enabled: validId && canViewAfterSales,
  });

  const handleUpdated = useCallback(
    (updated: MemberAdminDto) => {
      queryClient.setQueryData<MemberDetailDto>(['admin', 'members', 'detail', memberId], (prev) =>
        prev ? { ...prev, profile: updated } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: ['admin', 'members'] });
    },
    [memberId, queryClient],
  );

  const handleRefresh = async () => {
    const [detailResult, logsResult] = await Promise.all([
      detailQuery.refetch(),
      logsQuery.refetch(),
    ]);
    const ordersResult = canViewOrders ? await ordersQuery.refetch() : null;
    const failed = detailResult.isError
      ? detailResult
      : logsResult.isError
        ? logsResult
        : ordersResult?.isError
          ? ordersResult
          : null;
    if (!failed) {
      toast.success('会员信息已刷新');
    } else {
      toast.error(getErrorMessage(failed.error, '刷新会员信息失败，请稍后重试'));
    }
  };

  const goBack = () => navigate('/members');

  const pointColumns = useMemo<DataTableColumn<PointLogDto>[]>(
    () => [
      {
        key: 'createdAt',
        title: '时间',
        width: 140,
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-700 tabular-nums">
            {formatDateTime(row.createdAt) || '—'}
          </span>
        ),
      },
      {
        key: 'type',
        title: '类型',
        width: 92,
        render: (row) => {
          const meta = getPointLogTypeMeta(row.type, row.typeText);
          return (
            <Tag tone={meta.tone} variant="soft" size="sm">
              {row.typeText || meta.label}
            </Tag>
          );
        },
      },
      {
        key: 'changeQty',
        title: '变动',
        width: 82,
        align: 'right',
        render: (row) => (
          <span
            className={cn(
              'text-sm font-semibold tabular-nums',
              row.changeQty > 0
                ? 'text-success-700'
                : row.changeQty < 0
                  ? 'text-danger-600'
                  : 'text-ink-500',
            )}
          >
            {row.changeQty > 0
              ? `+${row.changeQty.toLocaleString('zh-CN')}`
              : row.changeQty.toLocaleString('zh-CN')}
          </span>
        ),
      },
      {
        key: 'balanceAfter',
        title: '变动后余额',
        width: 96,
        align: 'right',
        render: (row) => (
          <span className="text-sm text-ink-800 tabular-nums">
            {row.balanceAfter.toLocaleString('zh-CN')}
          </span>
        ),
      },
      {
        key: 'bizNo',
        title: '业务单号',
        width: 150,
        render: (row) =>
          row.bizNo ? (
            <span
              className="block max-w-[150px] truncate font-mono text-xs text-ink-600"
              title={row.bizNo}
            >
              {row.bizNo}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'remark',
        title: '备注',
        width: 160,
        render: (row) => (
          <span className="block max-w-[160px] truncate text-xs text-ink-600" title={row.remark}>
            {row.remark || '—'}
          </span>
        ),
      },
    ],
    [],
  );

  const orderColumns = useMemo<DataTableColumn<AdminOrderItemDto>[]>(
    () => [
      {
        key: 'orderNo',
        title: '订单号',
        width: 172,
        render: (row) => (
          <Link
            to={`/orders/${row.orderNo}`}
            className="rounded-sm font-mono text-[13px] font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            {row.orderNo}
          </Link>
        ),
      },
      {
        key: 'orderStatus',
        title: '状态',
        width: 92,
        render: (row) => <StatusBadge map={ORDER_STATUS} value={row.orderStatus} size="sm" />,
      },
      {
        key: 'productSummary',
        title: '商品摘要',
        width: 160,
        render: (row) => (
          <span
            className="block max-w-[160px] truncate text-sm text-ink-700"
            title={row.productSummary}
          >
            {row.productSummary || '—'}
          </span>
        ),
      },
      {
        key: 'payAmount',
        title: '应付金额',
        width: 104,
        align: 'right',
        render: (row) => (
          <span className="text-sm font-semibold text-ink-900 tabular-nums">
            {formatMoney(row.payAmount)}
          </span>
        ),
      },
      {
        key: 'createdAt',
        title: '下单时间',
        width: 140,
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-600 tabular-nums">
            {formatDateTime(row.createdAt) || '—'}
          </span>
        ),
      },
    ],
    [],
  );

  const headerBackButton = (
    <Button variant="outline" leftIcon={<Icon name="arrow-left" size={15} />} onClick={goBack}>
      返回会员列表
    </Button>
  );

  if (!validId) {
    return (
      <div className="space-y-5">
        <PageHeader title="会员详情" description={`会员 ID ${idParam || '—'}`} />
        <MemberDetailError message="会员 ID 无效，无法加载会员详情" onBack={goBack} />
      </div>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="会员详情"
          description={`会员 ID #${memberId}`}
          actions={headerBackButton}
        />
        <MemberDetailSkeleton />
      </div>
    );
  }

  const detail = detailQuery.data;
  if (!detail) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="会员详情"
          description={`会员 ID #${memberId}`}
          actions={headerBackButton}
        />
        <MemberDetailError
          message={getErrorMessage(detailQuery.error, '会员不存在或已被删除')}
          code={getApiErrorCode(detailQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={detailQuery.isFetching}
          onBack={goBack}
        />
      </div>
    );
  }

  const profile = detail.profile;
  const addresses = detail.addresses ?? [];
  const loginLogs = detail.loginLogs ?? [];
  const pointLogs = logsQuery.data?.list ?? [];
  const pointTotal = logsQuery.data?.total ?? 0;
  const recentOrders = ordersQuery.data?.list ?? [];
  const recentOrdersTotal = ordersQuery.data?.total ?? 0;
  const logsRefreshError = logsQuery.error && logsQuery.data ? logsQuery.error : null;
  const ordersRefreshError = ordersQuery.error && ordersQuery.data ? ordersQuery.error : null;
  const disabling = profile.status === 0;

  const headerActions = (
    <>
      {canPoints ? (
        <Button leftIcon={<Icon name="star" size={15} />} onClick={() => setPointsOpen(true)}>
          调整积分
        </Button>
      ) : null}
      {canManage ? (
        <Button variant="outline" leftIcon={<Icon name="tag" size={15} />} onClick={() => setTagsOpen(true)}>
          调整标签
        </Button>
      ) : null}
      {canManage ? (
        <Button
          variant="outline"
          className={cn(
            disabling
              ? 'border-danger-200 text-danger-600 hover:border-danger-300 hover:bg-danger-50 hover:text-danger-700'
              : 'border-success-200 text-success-700 hover:border-success-300 hover:bg-success-50 hover:text-success-700',
          )}
          leftIcon={<Icon name={disabling ? 'x-circle' : 'check-circle'} size={15} />}
          onClick={() => setStatusOpen(true)}
        >
          {disabling ? '禁用会员' : '启用会员'}
        </Button>
      ) : null}
      <Button
        variant="outline"
        leftIcon={<Icon name="refresh" size={15} />}
        loading={detailQuery.isFetching || logsQuery.isFetching || ordersQuery.isFetching}
        onClick={() => void handleRefresh()}
      >
        刷新
      </Button>
      {headerBackButton}
    </>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="会员详情"
        description={`会员 #${profile.id} · ${profile.nickname || '未设置昵称'} · ${profile.mobile || '—'}`}
        actions={headerActions}
      />

      {detailQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon name="alert-circle" size={14} className="shrink-0" />
            <span className="break-words">刷新失败：{getErrorMessage(detailQuery.error)}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            loading={detailQuery.isFetching}
            onClick={() => void handleRefresh()}
          >
            重试
          </Button>
        </div>
      ) : null}

      {/* 资料卡 */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <MemberAvatar url={profile.avatarUrl} name={profile.nickname} size={64} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-semibold tracking-tight text-ink-900">
                    {profile.nickname || '未设置昵称'}
                  </h2>
                  <StatusBadge map={MEMBER_STATUS} value={profile.status} size="sm" />
                  <Tag tone="brand" variant="soft" size="sm" icon="star">
                    Lv.{profile.level}
                  </Tag>
                </div>
                {(profile.tags ?? []).length > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {(profile.tags ?? []).map((tag) => (
                      <span
                        key={tag.id}
                        className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium text-white"
                        style={{ backgroundColor: tag.color || '#57534e' }}
                      >
                        {tag.name}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-500">
                  <span className="inline-flex items-center gap-1 font-mono text-ink-700">
                    <Icon name="user" size={14} className="text-ink-400" />
                    {profile.mobile || '—'}
                  </span>
                  <span>会员 ID #{profile.id}</span>
                  <span>性别：{getGenderLabel(profile.gender)}</span>
                  <span>来源：{getRegisterSourceLabel(profile.registerSource)}</span>
                </div>
              </div>
            </div>

            <dl className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-ink-100 bg-surface-subtle px-4 py-3">
                <dt className="text-[11px] text-ink-500">积分余额</dt>
                <dd className="mt-1 text-lg font-semibold text-brand-600 tabular-nums">
                  {formatPoints(profile.pointsBalance)}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-100 bg-surface-subtle px-4 py-3">
                <dt className="text-[11px] text-ink-500">会员等级</dt>
                <dd className="mt-1 text-lg font-semibold text-ink-900 tabular-nums">
                  Lv.{profile.level}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-100 bg-surface-subtle px-4 py-3">
                <dt className="text-[11px] text-ink-500">注册时间</dt>
                <dd className="mt-1 text-xs leading-5 font-medium text-ink-800 tabular-nums">
                  {formatDateTime(profile.createdAt) || '—'}
                </dd>
              </div>
              <div className="rounded-xl border border-ink-100 bg-surface-subtle px-4 py-3">
                <dt className="text-[11px] text-ink-500">最后登录</dt>
                <dd className="mt-1 text-xs leading-5 font-medium text-ink-800 tabular-nums">
                  {profile.lastLoginAt ? formatDateTime(profile.lastLoginAt) : '从未登录'}
                </dd>
              </div>
            </dl>
          </div>

          {profile.status === 1 ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-3 text-xs leading-5 text-danger-700"
            >
              <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">
                <span className="font-medium">该会员已被禁用/加入黑名单：</span>
                {profile.blacklistReason || '未填写原因'}
                {canManage ? '。启用后可恢复正常登录与购物权限。' : '。'}
              </span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* 主列 */}
        <div className="min-w-0 space-y-5 xl:col-span-2">
          {/* 优惠券 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>优惠券</CardTitle>
                <CardDescription className="mt-1">
                  会员领取与使用的优惠券记录
                </CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                共 {(couponsQuery.data?.total ?? 0).toLocaleString('zh-CN')} 张
              </Tag>
            </CardHeader>
            <CardContent>
              {couponsQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (couponsQuery.data?.list ?? []).length === 0 ? (
                <Empty size="sm" icon="ticket" title="暂无优惠券记录" description="该会员尚未领取过优惠券" />
              ) : (
                <ul className="divide-y divide-ink-100">
                  {(couponsQuery.data?.list ?? []).map((item: MemberCouponItemDto) => {
                    const statusLabel =
                      item.status === 0 ? '未使用' : item.status === 1 ? '已使用' : '已过期';
                    const statusTone =
                      item.status === 0 ? 'success' : item.status === 1 ? 'info' : 'neutral';
                    return (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink-900">
                            {item.couponName || `优惠券 #${item.couponId}`}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-500">
                            满 {formatMoney(item.minAmount)} 可用 · 有效期至 {formatDateTime(item.validEndAt) || '—'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-brand-600 tabular-nums">
                            {item.couponType === 1 ? '折扣券' : formatMoney(item.amount)}
                          </span>
                          <Tag tone={statusTone} variant="soft" size="sm">
                            {statusLabel}
                          </Tag>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* 售后记录 */}
          {canViewAfterSales ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>售后记录</CardTitle>
                  <CardDescription className="mt-1">该会员最近提交的售后申请</CardDescription>
                </div>
                <Tag tone="neutral" variant="soft" size="sm">
                  共 {(afterSalesQuery.data?.total ?? 0).toLocaleString('zh-CN')} 条
                </Tag>
              </CardHeader>
              <CardContent>
                {afterSalesQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : afterSalesQuery.isError ? (
                  <p className="text-sm text-ink-500">
                    {getErrorMessage(afterSalesQuery.error, '售后记录加载失败')}
                  </p>
                ) : (afterSalesQuery.data?.list ?? []).length === 0 ? (
                  <Empty size="sm" icon="undo" title="暂无售后记录" description="该会员暂无售后申请" />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {(afterSalesQuery.data?.list ?? []).map((item: AdminAfterSaleItemDto) => (
                      <li key={item.afterSaleNo} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <Link
                            to={`/after-sales/${item.afterSaleNo}`}
                            className="font-mono text-xs font-medium text-brand-600 hover:underline"
                          >
                            {item.afterSaleNo}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-ink-500">
                            {item.productName} {item.skuName} · {item.reasonText || '售后申请'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-ink-600 tabular-nums">
                            {formatMoney(item.applyAmount)}
                          </span>
                          <StatusBadge map={AFTER_SALE_STATUS} value={item.status} size="sm" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* 积分流水 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>积分流水</CardTitle>
                <CardDescription className="mt-1">记录积分获取、抵扣与后台调整明细</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                当前余额 {formatPoints(profile.pointsBalance)}
              </Tag>
            </CardHeader>
            <CardContent>
              {logsQuery.isError && !logsQuery.data ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Icon name="alert-circle" size={14} className="shrink-0" />
                    <span className="break-words">
                      积分流水加载失败：{getErrorMessage(logsQuery.error)}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={logsQuery.isFetching}
                    onClick={() => void logsQuery.refetch()}
                  >
                    重试
                  </Button>
                </div>
              ) : (
                <>
                  {logsRefreshError ? (
                    <div
                      role="alert"
                      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Icon name="alert-circle" size={14} className="shrink-0" />
                        <span className="break-words">
                          刷新失败：{getErrorMessage(logsRefreshError)}
                        </span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={logsQuery.isFetching}
                        onClick={() => void logsQuery.refetch()}
                      >
                        重试
                      </Button>
                    </div>
                  ) : null}
                  <DataTable<PointLogDto>
                    columns={pointColumns}
                    data={pointLogs}
                    rowKey="id"
                    loading={logsQuery.isLoading}
                    title={`积分流水（共 ${pointTotal.toLocaleString('zh-CN')} 条）`}
                    showColumnSettings
                    columnStorageKey="admin-member-point-logs-columns"
                    minWidth={700}
                    empty={
                      <Empty
                        size="sm"
                        icon="history"
                        title="暂无积分流水"
                        description="该会员尚无积分变动记录"
                      />
                    }
                    pagination={{
                      page: logPage,
                      size: logSize,
                      total: pointTotal,
                      onChange: (nextPage, nextSize) => {
                        if (nextSize && nextSize !== logSize) {
                          setLogSize(nextSize);
                          setLogPage(1);
                          return;
                        }
                        setLogPage(nextPage);
                      },
                      pageSizeOptions: [10, 20, 50, 100],
                    }}
                  />
                </>
              )}
            </CardContent>
          </Card>

          {/* 最近订单 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>最近订单</CardTitle>
                <CardDescription className="mt-1">
                  {canViewOrders && ordersQuery.data
                    ? `共 ${recentOrdersTotal.toLocaleString('zh-CN')} 笔订单，展示最近 ${recentOrders.length} 笔`
                    : '该会员最近的 10 笔订单'}
                </CardDescription>
              </div>
              {canViewOrders ? (
                <Link
                  to={`/orders/list?userId=${profile.id}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  全部订单
                  <Icon name="arrow-right" size={13} />
                </Link>
              ) : null}
            </CardHeader>
            <CardContent>
              {!canViewOrders ? (
                <Empty
                  size="sm"
                  icon="eye-off"
                  title="无订单查看权限"
                  description="当前账号未授予 order:view 权限，无法查看该会员的订单记录"
                />
              ) : ordersQuery.isError && !ordersQuery.data ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Icon name="alert-circle" size={14} className="shrink-0" />
                    <span className="break-words">
                      最近订单加载失败：{getErrorMessage(ordersQuery.error)}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={ordersQuery.isFetching}
                    onClick={() => void ordersQuery.refetch()}
                  >
                    重试
                  </Button>
                </div>
              ) : (
                <>
                  {ordersRefreshError ? (
                    <div
                      role="alert"
                      className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Icon name="alert-circle" size={14} className="shrink-0" />
                        <span className="break-words">
                          刷新失败：{getErrorMessage(ordersRefreshError)}
                        </span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={ordersQuery.isFetching}
                        onClick={() => void ordersQuery.refetch()}
                      >
                        重试
                      </Button>
                    </div>
                  ) : null}
                  <DataTable<AdminOrderItemDto>
                    columns={orderColumns}
                    data={recentOrders}
                    rowKey="orderNo"
                    loading={ordersQuery.isLoading}
                    showColumnSettings={false}
                    minWidth={680}
                    empty={
                      <Empty
                        size="sm"
                        icon="file-text"
                        title="暂无订单"
                        description="该会员尚未在商城下单"
                      />
                    }
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 侧列 */}
        <div className="min-w-0 space-y-5">
          {/* 收货地址 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>收货地址</CardTitle>
                <CardDescription className="mt-1">会员维护的收货地址列表</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                {addresses.length} 个
              </Tag>
            </CardHeader>
            <CardContent>
              {addresses.length === 0 ? (
                <Empty
                  size="sm"
                  icon="map-pin"
                  title="暂无收货地址"
                  description="该会员尚未添加收货地址"
                />
              ) : (
                <ul className="space-y-3">
                  {addresses.map((address) => (
                    <li
                      key={address.id}
                      className="rounded-xl border border-ink-100 bg-surface-subtle/70 p-3.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink-900">
                          {address.receiverName}
                        </span>
                        <span className="font-mono text-xs text-ink-600">
                          {address.receiverPhone}
                        </span>
                        {address.isDefault ? (
                          <Tag tone="brand" variant="soft" size="sm">
                            默认
                          </Tag>
                        ) : null}
                        {address.tag ? (
                          <Tag tone="neutral" variant="soft" size="sm">
                            {address.tag}
                          </Tag>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-ink-600">
                        {address.province} {address.city} {address.district} {address.detailAddress}
                        {address.postalCode ? `（邮编 ${address.postalCode}）` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* 登录日志 */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>登录日志</CardTitle>
                <CardDescription className="mt-1">最近 10 次登录记录</CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                {loginLogs.length} 条
              </Tag>
            </CardHeader>
            <CardContent>
              {loginLogs.length === 0 ? (
                <Empty
                  size="sm"
                  icon="shield"
                  title="暂无登录日志"
                  description="该会员尚无登录记录"
                />
              ) : (
                <ul className="divide-y divide-ink-100">
                  {loginLogs.map((log) => (
                    <li key={log.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-800 tabular-nums">
                          <Icon name="clock" size={13} className="text-ink-400" />
                          {formatDateTime(log.createdAt) || '—'}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Tag tone={log.success ? 'success' : 'danger'} variant="soft" size="sm">
                            {log.success ? '登录成功' : '登录失败'}
                          </Tag>
                          <Tag tone="neutral" variant="soft" size="sm">
                            {getLoginTypeLabel(log.loginType)}
                          </Tag>
                        </div>
                      </div>
                      <div className="mt-1.5 space-y-0.5 text-[11px] leading-4 text-ink-500">
                        <p className="font-mono">IP：{log.ip || '—'}</p>
                        <p className="break-all" title={log.userAgent}>
                          设备：{log.userAgent || '—'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {tagsOpen ? (
        <MemberTagsModal
          key={profile.id}
          member={profile}
          onClose={() => setTagsOpen(false)}
        />
      ) : null}
      {statusOpen ? (
        <MemberStatusModal
          member={profile}
          onClose={() => setStatusOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
      {pointsOpen ? (
        <PointsAdjustModal
          member={profile}
          onClose={() => setPointsOpen(false)}
          onUpdated={handleUpdated}
        />
      ) : null}
    </div>
  );
}
