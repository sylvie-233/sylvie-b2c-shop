import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  ConfirmDialog,
  DataTable,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import { RoleFormModal } from './components/RoleFormModal';
import {
  DATA_SCOPE_MAP,
  ENABLE_STATUS_MAP,
  STICKY_ACTIONS_COLUMN,
  truncateText,
} from './components/systemMeta';

type RoleItemDto = components['schemas']['RoleItemDto'];
type PermissionNodeDto = components['schemas']['PermissionNodeDto'];

interface RoleFilters {
  keyword: string;
  status: '' | '0' | '1';
}

const EMPTY_FILTERS: RoleFilters = { keyword: '', status: '' };
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type RoleFormState = { mode: 'create' } | { mode: 'edit'; role: RoleItemDto } | null;

export default function RolesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('system:role');

  const [draft, setDraft] = useState<RoleFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<RoleFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [formState, setFormState] = useState<RoleFormState>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleItemDto | null>(null);

  const rolesQuery = useQuery({
    queryKey: ['system', 'roles'],
    queryFn: () => apiCall<RoleItemDto[]>(adminClient.GET('/api/admin/roles')),
  });

  const treeQuery = useQuery({
    queryKey: ['system', 'permissions-tree'],
    queryFn: () =>
      apiCall<PermissionNodeDto[]>(adminClient.GET('/api/admin/permissions/tree')),
    enabled: formState !== null,
  });

  const invalidateRoles = () => {
    void queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
    void queryClient.invalidateQueries({ queryKey: ['system', 'permissions-tree'] });
  };

  const handleSearch = () => {
    setApplied({ keyword: draft.keyword.trim(), status: draft.status });
    setPage(1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await rolesQuery.refetch();
    if (result.isSuccess) {
      toast.success('角色列表已刷新');
    } else {
      toast.error(getErrorMessage(result.error, '刷新失败，请稍后重试'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await apiCall<unknown>(
        adminClient.DELETE('/api/admin/roles/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`已删除角色「${target.name}」`);
      invalidateRoles();
    } catch (error) {
      toast.error(getErrorMessage(error, '删除角色失败，请稍后重试'));
      throw error;
    }
  };

  const allRoles = rolesQuery.data ?? [];
  const filteredRoles = useMemo(() => {
    const kw = applied.keyword.trim().toLowerCase();
    return allRoles.filter((role) => {
      if (applied.status !== '' && String(role.status) !== applied.status) return false;
      if (
        kw &&
        !role.name.toLowerCase().includes(kw) &&
        !role.code.toLowerCase().includes(kw) &&
        !role.remark.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [allRoles, applied]);

  const columns: DataTableColumn<RoleItemDto>[] = [
    {
      key: 'name',
      title: '角色名称 / 编码',
      render: (row) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-ink-900">{row.name}</span>
            {row.isSystem ? (
              <Tag tone="neutral" size="sm">
                内置
              </Tag>
            ) : null}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-ink-400">{row.code}</div>
        </div>
      ),
    },
    {
      key: 'dataScope',
      title: '数据范围',
      render: (row) => (
        <StatusBadge map={DATA_SCOPE_MAP} value={row.dataScope} size="sm" />
      ),
    },
    {
      key: 'status',
      title: '状态',
      render: (row) => <StatusBadge map={ENABLE_STATUS_MAP} value={row.status} size="sm" />,
    },
    {
      key: 'isSystem',
      title: '内置',
      align: 'center',
      render: (row) =>
        row.isSystem ? (
          <Tag tone="brand" size="sm">
            是
          </Tag>
        ) : (
          <span className="text-xs text-ink-400">否</span>
        ),
    },
    {
      key: 'adminCount',
      title: '管理员数',
      align: 'center',
      render: (row) => (
        <span className="inline-flex min-w-6 justify-center text-sm font-medium text-ink-800 tabular-nums">
          {row.adminCount}
        </span>
      ),
    },
    {
      key: 'permissionCount',
      title: '权限数',
      align: 'center',
      render: (row) => (
        <span className="text-sm text-ink-700 tabular-nums">{row.permissionIds.length}</span>
      ),
    },
    {
      key: 'remark',
      title: '备注',
      render: (row) =>
        row.remark ? (
          <span className="block max-w-60 text-xs leading-5 text-ink-500" title={row.remark}>
            {truncateText(row.remark, 36)}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 112,
      ...STICKY_ACTIONS_COLUMN,
      render: (row) =>
        canManage ? (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setFormState({ mode: 'edit', role: row })}
            >
              编辑
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setDeleteTarget(row)}
            >
              <span className="text-danger-600">删除</span>
            </Button>
          </div>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        ),
    },
  ];

  const total = allRoles.length;
  const filtered = filteredRoles.length;
  const totalPages = Math.max(1, Math.ceil(filtered / size));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedRoles = useMemo(
    () => filteredRoles.slice((safePage - 1) * size, safePage * size),
    [filteredRoles, safePage, size],
  );
  const hasFilter = Boolean(applied.keyword || applied.status);

  return (
    <div className="space-y-5">
      <PageHeader
        title="角色权限"
        description="配置角色的数据范围与菜单、按钮权限；内置角色与仍有关联管理员的角色不可删除。"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={rolesQuery.isFetching && !rolesQuery.isLoading}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormState({ mode: 'create' })}
              >
                新增角色
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={rolesQuery.isFetching}>
        <FormField label="关键词" htmlFor="role-filter-keyword">
          <Input
            id="role-filter-keyword"
            leftIcon="search"
            value={draft.keyword}
            onChange={(event) => setDraft((prev) => ({ ...prev, keyword: event.target.value }))}
            placeholder="角色名称 / 编码 / 备注"
            maxLength={64}
          />
        </FormField>
        <FormField label="状态" htmlFor="role-filter-status">
          <Select
            id="role-filter-status"
            value={draft.status}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, status: event.target.value as RoleFilters['status'] }))
            }
            options={[
              { value: '', label: '全部状态' },
              { value: '0', label: '启用' },
              { value: '1', label: '停用' },
            ]}
          />
        </FormField>
      </FilterBar>

      {rolesQuery.isError && !rolesQuery.data ? (
        <QueryErrorState
          title="角色列表加载失败"
          message={getErrorMessage(rolesQuery.error, '无法获取角色列表，请稍后重试')}
          onRetry={() => void rolesQuery.refetch()}
          retrying={rolesQuery.isFetching}
        />
      ) : (
        <>
          {rolesQuery.isError ? (
            <StaleErrorBanner
              message={getErrorMessage(rolesQuery.error)}
              onRetry={() => void rolesQuery.refetch()}
              retrying={rolesQuery.isFetching}
            />
          ) : null}
          <DataTable<RoleItemDto>
            columns={columns}
            data={pagedRoles}
            loading={rolesQuery.isLoading}
            rowKey="id"
            title={
              rolesQuery.data
                ? hasFilter
                  ? `角色列表 · 筛选 ${filtered} / 共 ${total} 个`
                  : `角色列表 · 共 ${total} 个角色`
                : '角色列表'
            }
            showColumnSettings
            columnStorageKey="sylvie-admin-roles-columns"
            skeletonRows={6}
            minWidth={820}
            pagination={
              rolesQuery.data
                ? {
                    page: safePage,
                    size,
                    total: filtered,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    onChange: (nextPage, nextSize) => {
                      if (nextSize && nextSize !== size) {
                        setSize(nextSize);
                        setPage(1);
                      } else {
                        setPage(nextPage);
                      }
                    },
                  }
                : undefined
            }
            empty={
              <div className="py-2 text-center">
                <p className="text-sm font-medium text-ink-700">
                  {hasFilter ? '没有符合条件的角色' : '暂无角色'}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {hasFilter
                    ? '试试调整关键词或重置筛选条件'
                    : '点击右上角「新增角色」创建第一个角色'}
                </p>
                {hasFilter ? (
                  <Button variant="outline" size="sm" className="mt-3" onClick={handleReset}>
                    重置筛选
                  </Button>
                ) : null}
              </div>
            }
          />
        </>
      )}

      <RoleFormModal
        open={formState !== null}
        mode={formState?.mode ?? 'create'}
        role={formState?.mode === 'edit' ? formState.role : null}
        tree={treeQuery.data ?? []}
        treeLoading={treeQuery.isFetching && !treeQuery.data}
        treeError={
          treeQuery.isError && !treeQuery.data
            ? getErrorMessage(treeQuery.error, '无法获取权限树')
            : null
        }
        onRetryTree={() => void treeQuery.refetch()}
        onClose={() => setFormState(null)}
        onSaved={invalidateRoles}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        tone="danger"
        title="确认删除角色？"
        description={
          deleteTarget
            ? `将删除角色「${deleteTarget.name}」（${deleteTarget.code}）。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDelete}
      >
        <div className="space-y-2">
          <p>删除后该角色及其权限关联将被移除，且不可恢复。</p>
          {deleteTarget ? (
            <div className="rounded-lg bg-ink-50 px-3 py-2 text-xs leading-5 text-ink-600">
              当前关联管理员：
              <span className="font-medium text-ink-800">{deleteTarget.adminCount}</span> 人；
              已配置权限：
              <span className="font-medium text-ink-800">
                {deleteTarget.permissionIds.length}
              </span>{' '}
              项。
            </div>
          ) : null}
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700">
            内置角色或仍有管理员关联的角色不可删除；若触发限制，后端会返回具体原因。
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}
