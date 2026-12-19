import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Empty,
  Icon,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { FloorFormModal } from './components/FloorFormModal';
import {
  ENABLE_STATUS,
  FLOOR_TYPE,
  FormErrorAlert,
  MetaTag,
  QueryErrorCard,
  RefreshErrorBanner,
  RowActionButton,
  TimeRangeText,
  WEB_PREVIEW_BASE,
  summarizeJson,
} from './components/shared';

type FloorDto = components['schemas']['FloorDto'];
type FloorSaveRequest = components['schemas']['FloorSaveRequest'];

const EMPTY_FLOORS: FloorDto[] = [];

async function fetchFloors(): Promise<FloorDto[]> {
  return apiCall<FloorDto[]>(adminClient.GET('/api/admin/floors'));
}

/** 首页楼层管理：排序（上移/下移）、启停、新建/编辑与删除，支持跳转前台预览。 */
export default function FloorsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('content:floor');

  const listQuery = useQuery({
    queryKey: ['admin', 'floors'],
    queryFn: fetchFloors,
  });

  const floors = listQuery.data ?? EMPTY_FLOORS;
  const enabledCount = floors.filter((floor) => floor.status === 1).length;

  const [formTarget, setFormTarget] = useState<{ floor: FloorDto | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FloorDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  // 若列表刷新后数据为空则清理删除目标（避免陈旧引用）
  useEffect(() => {
    if (!deleteTarget) return;
    if (!floors.some((floor) => floor.id === deleteTarget.id)) {
      setDeleteTarget(null);
      setDeleteError(null);
    }
  }, [floors, deleteTarget]);

  const handleMove = async (index: number, direction: -1 | 1) => {
    if (pendingKey !== null) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= floors.length) return;
    const current = floors[index];
    const target = floors[targetIndex];
    if (!current || !target) return;

    const nextFloors = [...floors];
    nextFloors[index] = target;
    nextFloors[targetIndex] = current;
    const ids = nextFloors.map((floor) => floor.id);

    setPendingKey(`sort-${current.id}-${direction > 0 ? 'down' : 'up'}`);
    try {
      await apiCall(
        adminClient.PUT('/api/admin/floors/sort', {
          body: { ids },
        }),
      );
      toast.success(`楼层「${current.name}」已${direction < 0 ? '上移' : '下移'}`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'floors'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '楼层排序更新失败，请稍后重试'));
    } finally {
      setPendingKey(null);
    }
  };

  const handleToggle = async (floor: FloorDto) => {
    if (pendingKey !== null) return;
    const nextStatus = floor.status === 1 ? 0 : 1;
    const body: FloorSaveRequest = {
      name: floor.name,
      type: floor.type as 0 | 1 | 2 | 3 | 4,
      sort: floor.sort,
      configJson: floor.configJson,
      startAt: floor.startAt ?? null,
      endAt: floor.endAt ?? null,
      status: nextStatus as 0 | 1,
    };
    setPendingKey(`toggle-${floor.id}`);
    try {
      await apiCall(
        adminClient.PUT('/api/admin/floors/{id}', {
          params: { path: { id: floor.id } },
          body,
        }),
      );
      toast.success(`楼层「${floor.name}」已${nextStatus === 1 ? '启用' : '停用'}`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'floors'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '楼层状态切换失败，请稍后重试'));
    } finally {
      setPendingKey(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/floors/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`楼层「${deleteTarget.name}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'floors'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除楼层失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const sorting = pendingKey?.startsWith('sort-') ?? false;

  const columns: DataTableColumn<FloorDto>[] = [
    {
      key: 'index',
      title: '序号',
      width: 56,
      align: 'center',
      render: (_row, index) => (
        <span
          className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-ink-100 px-1.5 text-xs font-semibold text-ink-600 tabular-nums"
          title={`sort 值：${_row.sort}`}
        >
          {index + 1}
        </span>
      ),
    },
    {
      key: 'name',
      title: '名称',
      width: 150,
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-[130px] truncate font-medium text-ink-900" title={row.name}>
            {row.name}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.id}</p>
        </div>
      ),
    },
    {
      key: 'type',
      title: '类型',
      width: 76,
      render: (row) => (
        <MetaTag
          meta={
            FLOOR_TYPE[row.type] ?? { label: `类型 ${row.type}`, tone: 'neutral', color: '#78716c' }
          }
        />
      ),
    },
    {
      key: 'config',
      title: '配置摘要',
      width: 250,
      render: (row) => (
        <code
          className="block max-w-[230px] truncate rounded-md bg-ink-50 px-2 py-1 font-mono text-xs text-ink-600"
          title={row.configJson}
        >
          {summarizeJson(row.configJson)}
        </code>
      ),
    },
    {
      key: 'effective',
      title: '生效时间',
      width: 146,
      render: (row) => <TimeRangeText startAt={row.startAt} endAt={row.endAt} />,
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={ENABLE_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'actions',
      title: '操作',
      width: 290,
      render: (row, index) => {
        if (!canManage) return <span className="text-xs text-ink-400">仅查看</span>;
        return (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton
              icon="chevron-up"
              loading={pendingKey === `sort-${row.id}-up`}
              disabled={index === 0 || (sorting && pendingKey !== `sort-${row.id}-up`)}
              title={index === 0 ? '已在首位' : '上移一位'}
              onClick={() => void handleMove(index, -1)}
            >
              上移
            </RowActionButton>
            <RowActionButton
              icon="chevron-down"
              loading={pendingKey === `sort-${row.id}-down`}
              disabled={
                index === floors.length - 1 || (sorting && pendingKey !== `sort-${row.id}-down`)
              }
              title={index === floors.length - 1 ? '已在末位' : '下移一位'}
              onClick={() => void handleMove(index, 1)}
            >
              下移
            </RowActionButton>
            <RowActionButton
              icon={row.status === 1 ? 'x-circle' : 'check-circle'}
              loading={pendingKey === `toggle-${row.id}`}
              disabled={pendingKey !== null && pendingKey !== `toggle-${row.id}`}
              onClick={() => void handleToggle(row)}
            >
              {row.status === 1 ? '停用' : '启用'}
            </RowActionButton>
            <RowActionButton
              icon="edit"
              disabled={pendingKey !== null}
              onClick={() => setFormTarget({ floor: row })}
            >
              编辑
            </RowActionButton>
            <RowActionButton
              icon="trash"
              danger
              disabled={pendingKey !== null}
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="首页楼层"
        description="按顺序配置首页展示楼层（轮播、导航、专题、商品瀑布、公告），调整排序与生效时间"
        actions={
          <>
            <a
              href={WEB_PREVIEW_BASE}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-ink-300 bg-surface px-4 text-sm font-medium whitespace-nowrap text-ink-800 shadow-xs transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none"
            >
              <Icon name="external-link" size={15} />
              预览前台首页
            </a>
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
                onClick={() => setFormTarget({ floor: null })}
              >
                新建楼层
              </Button>
            ) : null}
          </>
        }
      />

      {listQuery.isError && !listQuery.data ? (
        <QueryErrorCard
          title="楼层列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取首页楼层，请稍后重试')}
          code={getApiErrorCode(listQuery.error)}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
        />
      ) : (
        <div className="space-y-4">
          {listQuery.isError && listQuery.data ? (
            <RefreshErrorBanner
              message={getErrorMessage(listQuery.error)}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
            />
          ) : null}

          <Card className="p-4 sm:p-5">
            <DataTable
              title={`首页楼层（共 ${floors.length} 个 · 已启用 ${enabledCount} / 12）`}
              columns={columns}
              data={floors}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={1060}
              tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
              skeletonRows={5}
              showColumnSettings
              columnStorageKey="admin-floors-columns"
              empty={
                <Empty
                  icon="layout-grid"
                  title="还没有首页楼层"
                  description={
                    canManage
                      ? '新建楼层后，前台首页将按排序依次展示；启用楼层最多 12 个'
                      : '暂无楼层数据，请稍后再试'
                  }
                  action={
                    canManage ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormTarget({ floor: null })}
                      >
                        新建楼层
                      </Button>
                    ) : undefined
                  }
                />
              }
            />
          </Card>
        </div>
      )}

      {formTarget ? (
        <FloorFormModal
          key={formTarget.floor ? formTarget.floor.id : 'create'}
          floor={formTarget.floor}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="确认删除楼层？"
        description={
          deleteTarget
            ? `删除楼层「${deleteTarget.name}」后，前台首页将不再展示该楼层，且不可恢复。`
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
