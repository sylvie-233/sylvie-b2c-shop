import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  SearchInput,
  Select,
  StatusBadge,
  cn,
  useToast,
  type ConfirmTone,
  type DataTableColumn,
  type IconName,
} from '@sylvie/ui';
import { getActivityTypeMeta } from '@sylvie/shared';
import {
  adminClient,
  apiCall,
  getApiErrorCode,
  getErrorMessage,
} from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { ActivityFormModal } from './components/ActivityFormModal';
import {
  ACTIVITY_STATUS,
  ACTIVITY_STATUS_FILTER_OPTIONS,
  ACTIVITY_TYPE_FILTER_OPTIONS,
  FormErrorAlert,
  MetaTag,
  QueryErrorCard,
  RefreshErrorBanner,
  TimeRangeText,
} from './components/shared';

type ActivityAdminDto = components['schemas']['ActivityAdminDto'];
type ActivityAdminDetailDto = components['schemas']['ActivityAdminDetailDto'];
type PageActivityAdminDto = components['schemas']['PageActivityAdminDto'];

interface ActivityListQuery {
  keyword: string;
  type?: number;
  status?: number;
  page: number;
  size: number;
}

async function fetchActivities(params: ActivityListQuery): Promise<PageActivityAdminDto> {
  return apiCall<PageActivityAdminDto>(
    adminClient.GET('/api/admin/activities', {
      params: {
        query: {
          keyword: params.keyword || undefined,
          type: params.type,
          status: params.status,
          page: params.page,
          size: params.size,
        },
      },
    }),
  );
}

type NextActivityStatus = 1 | 2 | 3;

const STATUS_ACTION_COPY: Record<
  NextActivityStatus,
  {
    title: string;
    description: (name: string) => string;
    tone: ConfirmTone;
    confirmText: string;
    successText: string;
  }
> = {
  1: {
    title: '确认启用活动？',
    description: (name) =>
      `启用后活动「${name}」将按设定时间生效；单品活动需已配置活动商品，否则启用会失败。`,
    tone: 'default',
    confirmText: '确认启用',
    successText: '已启用',
  },
  2: {
    title: '确认停用活动？',
    description: (name) => `停用后活动「${name}」将立即停止生效并从前台下线，可随时重新启用。`,
    tone: 'warning',
    confirmText: '确认停用',
    successText: '已停用',
  },
  3: {
    title: '确认结束活动？',
    description: (name) =>
      `结束后活动「${name}」将停止生效且不再参与前台展示，结束后不可再通过状态按钮恢复。`,
    tone: 'danger',
    confirmText: '确认结束',
    successText: '已结束',
  },
};

function getStatusActions(
  status: number,
): { nextStatus: NextActivityStatus; label: string; icon: IconName }[] {
  if (status === 0) return [{ nextStatus: 1, label: '启用', icon: 'check-circle' }];
  if (status === 1) {
    return [
      { nextStatus: 2, label: '停用', icon: 'x-circle' },
      { nextStatus: 3, label: '结束', icon: 'clock' },
    ];
  }
  if (status === 2) {
    return [
      { nextStatus: 1, label: '启用', icon: 'check-circle' },
      { nextStatus: 3, label: '结束', icon: 'clock' },
    ];
  }
  return [];
}

function RowActionButton({
  children,
  icon,
  onClick,
  danger = false,
  disabled = false,
  loading = false,
  title,
}: {
  children: string;
  icon: IconName;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-40',
        danger
          ? 'text-danger-600 hover:bg-danger-50'
          : 'text-brand-600 hover:bg-brand-50',
      )}
    >
      <Icon name={loading ? 'refresh' : icon} size={13} className={loading ? 'animate-spin' : undefined} />
      {children}
    </button>
  );
}

/** 活动管理：列表筛选、启停/结束、新增/编辑（单品商品项与满减/满赠规则）与删除。 */
export default function ActivitiesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('activity:manage');

  const [draft, setDraft] = useState({ keyword: '', type: '', status: '' });
  const [query, setQuery] = useState<ActivityListQuery>({
    keyword: '',
    type: undefined,
    status: undefined,
    page: 1,
    size: 10,
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'activities', query],
    queryFn: () => fetchActivities(query),
    placeholderData: keepPreviousData,
  });

  const data = listQuery.data;

  useEffect(() => {
    if (!data) return;
    const totalPages = Math.max(1, Math.ceil(data.total / query.size));
    if (query.page > totalPages) {
      setQuery((prev) => ({ ...prev, page: totalPages }));
    }
  }, [data, query.page, query.size]);

  const [formState, setFormState] = useState<{ detail: ActivityAdminDetailDto | null } | null>(
    null,
  );
  const [fetchingDetailId, setFetchingDetailId] = useState<number | null>(null);

  const [statusTarget, setStatusTarget] = useState<{
    activity: ActivityAdminDto;
    nextStatus: NextActivityStatus;
  } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ActivityAdminDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    const type = draft.type === '' ? undefined : Number(draft.type);
    const status = draft.status === '' ? undefined : Number(draft.status);
    if (
      keyword === query.keyword &&
      type === query.type &&
      status === query.status &&
      query.page === 1
    ) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword, type, status, page: 1 }));
  };

  const handleReset = () => {
    setDraft({ keyword: '', type: '', status: '' });
    if (
      query.keyword === '' &&
      query.type === undefined &&
      query.status === undefined &&
      query.page === 1
    ) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword: '', type: undefined, status: undefined, page: 1 }));
  };

  const handleEdit = async (row: ActivityAdminDto) => {
    if (fetchingDetailId !== null) return;
    setFetchingDetailId(row.id);
    try {
      const detail = await apiCall<ActivityAdminDetailDto>(
        adminClient.GET('/api/admin/activities/{id}', { params: { path: { id: row.id } } }),
      );
      setFormState({ detail });
    } catch (error) {
      toast.error(getErrorMessage(error, '加载活动详情失败，请稍后重试'));
    } finally {
      setFetchingDetailId(null);
    }
  };

  const invalidateLists = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'activities'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'marketing', 'stats'] }),
    ]);
  };

  const handleStatusConfirm = async () => {
    if (!statusTarget) return;
    const { activity, nextStatus } = statusTarget;
    const copy = STATUS_ACTION_COPY[nextStatus];
    setStatusError(null);
    try {
      await apiCall(
        adminClient.PUT('/api/admin/activities/{id}/status', {
          params: { path: { id: activity.id } },
          body: { status: nextStatus },
        }),
      );
      toast.success(`活动「${activity.name}」${copy.successText}`);
      await invalidateLists();
    } catch (error) {
      const message = getErrorMessage(error, '活动状态更新失败，请稍后重试');
      setStatusError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/activities/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`活动「${deleteTarget.name}」已删除`);
      await invalidateLists();
    } catch (error) {
      const message = getErrorMessage(error, '删除活动失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const hasActiveFilter =
    query.keyword !== '' || query.type !== undefined || query.status !== undefined;

  const columns: DataTableColumn<ActivityAdminDto>[] = [
    {
      key: 'name',
      title: '活动名 / 编号',
      width: 220,
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-ink-100 bg-ink-50">
            {row.coverUrl ? (
              <img
                src={row.coverUrl}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-ink-400">
                <Icon name="zap" size={17} />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="max-w-[150px] truncate font-medium text-ink-900" title={row.name}>
              {row.name}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-ink-500" title={row.activityNo}>
              {row.activityNo}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      title: '类型',
      width: 92,
      render: (row) => <MetaTag meta={getActivityTypeMeta(row.type)} />,
    },
    {
      key: 'time',
      title: '活动时间',
      width: 168,
      render: (row) => <TimeRangeText startAt={row.startAt} endAt={row.endAt} emptyText="—" />,
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={ACTIVITY_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'items',
      title: '商品 / 库存 / 已售',
      width: 128,
      render: (row) =>
        row.itemCount > 0 ? (
          <div className="flex flex-col gap-0.5 text-xs leading-5 whitespace-nowrap text-ink-600">
            <span>
              商品 <span className="font-medium text-ink-900">{row.itemCount}</span> 个
            </span>
            <span>
              库存{' '}
              {row.totalStock === 0 ? (
                <span className="font-medium text-ink-900">不限</span>
              ) : (
                <span className="font-medium text-ink-900">{row.totalStock}</span>
              )}
            </span>
            <span>
              已售 <span className="font-medium text-ink-900">{row.soldCount}</span>
            </span>
          </div>
        ) : (
          <span className="text-xs text-ink-400" title="无商品项，按规则 JSON 生效">
            规则活动
          </span>
        ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 60,
      align: 'center',
      render: (row) => <span className="text-ink-700">{row.sort}</span>,
    },
    {
      key: 'actions',
      title: '操作',
      width: 250,
      render: (row) => {
        if (!canManage) {
          return <span className="text-xs text-ink-400">仅查看</span>;
        }
        const statusActions = getStatusActions(row.status);
        const editable = row.status === 0 || row.status === 1;
        return (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton
              icon="edit"
              loading={fetchingDetailId === row.id}
              disabled={!editable}
              title={!editable ? '仅草稿或启用中的活动可编辑' : undefined}
              onClick={() => void handleEdit(row)}
            >
              编辑
            </RowActionButton>
            {statusActions.map((action) => (
              <RowActionButton
                key={action.nextStatus}
                icon={action.icon}
                danger={action.nextStatus === 3}
                onClick={() => {
                  setStatusError(null);
                  setStatusTarget({ activity: row, nextStatus: action.nextStatus });
                }}
              >
                {action.label}
              </RowActionButton>
            ))}
            <RowActionButton
              icon="trash"
              danger
              disabled={row.status === 1}
              title={row.status === 1 ? '启用中的活动不可删除，请先停用或结束' : undefined}
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(row);
              }}
            >
              删除
            </RowActionButton>
          </div>
        );
      },
    },
  ];

  const statusCopy = statusTarget ? STATUS_ACTION_COPY[statusTarget.nextStatus] : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="活动管理"
        description="配置限时折扣、秒杀、新人专享与满减/满赠活动，并管理启停与活动商品"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={listQuery.isFetching}
              onClick={() => void listQuery.refetch()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormState({ detail: null })}
              >
                新增活动
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={listQuery.isFetching}>
        <FormField label="关键词" htmlFor="activity-keyword">
          <SearchInput
            id="activity-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="活动名称 / 活动编号"
          />
        </FormField>
        <FormField label="活动类型" htmlFor="activity-type-filter">
          <Select
            id="activity-type-filter"
            options={ACTIVITY_TYPE_FILTER_OPTIONS}
            value={draft.type}
            onChange={(event) => setDraft((prev) => ({ ...prev, type: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="activity-status-filter">
          <Select
            id="activity-status-filter"
            options={ACTIVITY_STATUS_FILTER_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !data ? (
        <QueryErrorCard
          title="活动列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取活动列表，请稍后重试')}
          code={getApiErrorCode(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
        />
      ) : (
        <div className="space-y-4">
          {listQuery.isError && data ? (
            <RefreshErrorBanner
              message={getErrorMessage(listQuery.error)}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
            />
          ) : null}

          <Card className="p-4 sm:p-5">
            <DataTable
              title={data ? `活动列表（共 ${data.total} 个）` : '活动列表'}
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={1040}
              tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-activities-columns"
              pagination={{
                page: query.page,
                size: query.size,
                total: data?.total ?? 0,
                onChange: (nextPage, nextSize) =>
                  setQuery((prev) => ({
                    ...prev,
                    page: nextSize && nextSize !== prev.size ? 1 : nextPage,
                    size: nextSize ?? prev.size,
                  })),
                pageSizeOptions: [10, 20, 50],
              }}
              empty={
                <Empty
                  icon="zap"
                  title={hasActiveFilter ? '没有符合条件的活动' : '还没有活动'}
                  description={
                    hasActiveFilter
                      ? '试试调整关键词、活动类型或状态筛选，或重置查询条件'
                      : canManage
                        ? '创建限时折扣/秒杀/满减/满赠活动，配置后即可在前台生效'
                        : '暂无活动数据，请稍后再试'
                  }
                  action={
                    canManage && !hasActiveFilter ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormState({ detail: null })}
                      >
                        新增活动
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </Card>
        </div>
      )}

      {formState ? (
        <ActivityFormModal
          key={formState.detail ? formState.detail.id : 'create'}
          detail={formState.detail}
          onClose={() => setFormState(null)}
        />
      ) : null}

      <ConfirmDialog
        open={statusTarget !== null}
        onClose={() => {
          setStatusTarget(null);
          setStatusError(null);
        }}
        title={statusCopy?.title}
        description={
          statusTarget && statusCopy ? statusCopy.description(statusTarget.activity.name) : undefined
        }
        tone={statusCopy?.tone ?? 'default'}
        confirmText={statusCopy?.confirmText ?? '确认'}
        onConfirm={handleStatusConfirm}
      >
        {statusError ? <FormErrorAlert message={statusError} /> : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="确认删除活动？"
        description={
          deleteTarget
            ? `删除活动「${deleteTarget.name}」后不可恢复；存在进行中的活动订单预占时将无法删除。`
            : undefined
        }
        tone="danger"
        confirmText="确认删除"
        onConfirm={handleDeleteConfirm}
      >
        {deleteError ? <FormErrorAlert message={deleteError} /> : null}
      </ConfirmDialog>
    </div>
  );
}
