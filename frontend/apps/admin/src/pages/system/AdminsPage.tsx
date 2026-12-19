import { useEffect, useState } from 'react';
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
import { AdminFormModal } from './components/AdminFormModal';
import {
  AdminPasswordModal,
  AdminStatusModal,
  type AdminStatusTarget,
} from './components/AdminActionModals';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import {
  ADMIN_STATUS_MAP,
  STICKY_ACTIONS_COLUMN,
  formatDateTimeOrDash,
  textOrDash,
} from './components/systemMeta';

type AdminItemDto = components['schemas']['AdminItemDto'];
type RoleItemDto = components['schemas']['RoleItemDto'];
type PageAdminItemDto = components['schemas']['PageAdminItemDto'];

interface AdminFilters {
  keyword: string;
  status: '' | '0' | '1';
}

const EMPTY_FILTERS: AdminFilters = { keyword: '', status: '' };
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type AdminFormState = { mode: 'create' } | { mode: 'edit'; admin: AdminItemDto } | null;

export default function AdminsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('system:admin');

  const [draft, setDraft] = useState<AdminFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AdminFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [formState, setFormState] = useState<AdminFormState>(null);
  const [statusTarget, setStatusTarget] = useState<AdminStatusTarget | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<AdminItemDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminItemDto | null>(null);

  const adminsQuery = useQuery({
    queryKey: ['system', 'admins', applied.keyword, applied.status, page, size],
    queryFn: () =>
      apiCall<PageAdminItemDto>(
        adminClient.GET('/api/admin/admins', {
          params: {
            query: {
              keyword: applied.keyword || undefined,
              status: applied.status === '' ? undefined : Number(applied.status),
              page,
              size,
            },
          },
        }),
      ),
  });

  const rolesQuery = useQuery({
    queryKey: ['system', 'roles'],
    queryFn: () => apiCall<RoleItemDto[]>(adminClient.GET('/api/admin/roles')),
  });

  // 删除最后一条记录后，当前页可能超出总页数，自动回退到有效页
  useEffect(() => {
    if (!adminsQuery.data) return;
    const maxPage = Math.max(1, Math.ceil(adminsQuery.data.total / size));
    if (page > maxPage) setPage(maxPage);
  }, [adminsQuery.data, page, size]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['system', 'admins'] });
    void queryClient.invalidateQueries({ queryKey: ['system', 'roles'] });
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
    const result = await adminsQuery.refetch();
    if (result.isSuccess) {
      toast.success('管理员列表已刷新');
    } else {
      toast.error(getErrorMessage(result.error, '刷新失败，请稍后重试'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await apiCall<unknown>(
        adminClient.DELETE('/api/admin/admins/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`已删除管理员 ${target.username}（${target.nickname}）`);
      invalidateAll();
    } catch (error) {
      toast.error(getErrorMessage(error, '删除管理员失败，请稍后重试'));
      throw error;
    }
  };

  const columns: DataTableColumn<AdminItemDto>[] = [
    {
      key: 'id',
      title: 'ID',
      width: 72,
      render: (row) => (
        <span className="font-mono text-xs text-ink-500 tabular-nums">{row.id}</span>
      ),
    },
    {
      key: 'username',
      title: '用户名',
      render: (row) => (
        <span className="font-medium whitespace-nowrap text-ink-900">{row.username}</span>
      ),
    },
    {
      key: 'nickname',
      title: '昵称',
      render: (row) => <span className="whitespace-nowrap">{textOrDash(row.nickname)}</span>,
    },
    {
      key: 'mobile',
      title: '手机',
      render: (row) =>
        row.mobile ? (
          <span className="text-xs whitespace-nowrap text-ink-700 tabular-nums">{row.mobile}</span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'email',
      title: '邮箱',
      render: (row) =>
        row.email ? (
          <span className="text-xs break-all text-ink-600">{row.email}</span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'roleNames',
      title: '角色',
      render: (row) =>
        row.roleNames.length > 0 ? (
          <div className="flex max-w-40 flex-wrap gap-1">
            {row.roleNames.map((name, index) => (
              <Tag key={`${name}-${index}`} tone="neutral" size="sm">
                {name}
              </Tag>
            ))}
          </div>
        ) : (
          <span className="text-ink-400">未分配</span>
        ),
    },
    {
      key: 'isSuper',
      title: '超管',
      align: 'center',
      render: (row) =>
        row.isSuper ? (
          <Tag tone="brand" size="sm">
            是
          </Tag>
        ) : (
          <span className="text-xs text-ink-400">否</span>
        ),
    },
    {
      key: 'status',
      title: '状态',
      render: (row) => <StatusBadge map={ADMIN_STATUS_MAP} value={row.status} size="sm" />,
    },
    {
      key: 'lastLogin',
      title: '最后登录时间 / IP',
      render: (row) => (
        <div className="text-xs leading-5 whitespace-nowrap">
          <div className="text-ink-700">
            {row.lastLoginAt ? formatDateTimeOrDash(row.lastLoginAt) : '从未登录'}
          </div>
          <div className="font-mono text-ink-400">{row.lastLoginIp || '—'}</div>
        </div>
      ),
    },
    {
      key: 'createdAt',
      title: '创建时间',
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatDateTimeOrDash(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 200,
      ...STICKY_ACTIONS_COLUMN,
      render: (row) =>
        canManage ? (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setFormState({ mode: 'edit', admin: row })}
            >
              编辑
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() =>
                setStatusTarget({ admin: row, nextStatus: row.status === 0 ? 1 : 0 })
              }
            >
              <span className={row.status === 0 ? 'text-warning-600' : 'text-success-600'}>
                {row.status === 0 ? '禁用' : '启用'}
              </span>
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setPasswordTarget(row)}
            >
              重置密码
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

  const list = adminsQuery.data?.list ?? [];
  const total = adminsQuery.data?.total ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="管理员"
        description="管理后台账号、角色分配、启停状态与密码重置；当前登录账号与超级管理员受系统保护。"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={adminsQuery.isFetching && !adminsQuery.isLoading}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormState({ mode: 'create' })}
              >
                新增管理员
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={adminsQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="admin-filter-keyword">
          <Input
            id="admin-filter-keyword"
            leftIcon="search"
            value={draft.keyword}
            onChange={(event) => setDraft((prev) => ({ ...prev, keyword: event.target.value }))}
            placeholder="用户名 / 昵称 / 手机号"
            maxLength={64}
          />
        </FormField>
        <FormField label="状态" htmlFor="admin-filter-status">
          <Select
            id="admin-filter-status"
            value={draft.status}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, status: event.target.value as AdminFilters['status'] }))
            }
            options={[
              { value: '', label: '全部状态' },
              { value: '0', label: '启用' },
              { value: '1', label: '禁用' },
            ]}
          />
        </FormField>
      </FilterBar>

      {adminsQuery.isError && !adminsQuery.data ? (
        <QueryErrorState
          title="管理员列表加载失败"
          message={getErrorMessage(adminsQuery.error, '无法获取管理员列表，请稍后重试')}
          onRetry={() => void adminsQuery.refetch()}
          retrying={adminsQuery.isFetching}
        />
      ) : (
        <>
          {adminsQuery.isError ? (
            <StaleErrorBanner
              message={getErrorMessage(adminsQuery.error)}
              onRetry={() => void adminsQuery.refetch()}
              retrying={adminsQuery.isFetching}
            />
          ) : null}
          <DataTable<AdminItemDto>
            columns={columns}
            data={list}
            loading={adminsQuery.isLoading}
            rowKey="id"
            title={
              adminsQuery.data ? `管理员列表 · 共 ${total.toLocaleString('zh-CN')} 人` : '管理员列表'
            }
            showColumnSettings
            columnStorageKey="sylvie-admin-admins-columns"
            skeletonRows={10}
            minWidth={1120}
            pagination={
              adminsQuery.data
                ? {
                    page,
                    size,
                    total,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    onChange: (nextPage, nextSize) => {
                      setPage(nextPage);
                      if (nextSize && nextSize !== size) {
                        setSize(nextSize);
                        setPage(1);
                      }
                    },
                  }
                : undefined
            }
            empty={
              <div className="py-2 text-center">
                <p className="text-sm font-medium text-ink-700">暂无管理员</p>
                <p className="mt-1 text-xs text-ink-500">
                  {applied.keyword || applied.status
                    ? '没有符合筛选条件的管理员，试试调整关键词或重置筛选'
                    : '点击右上角「新增管理员」创建第一个后台账号'}
                </p>
              </div>
            }
          />
        </>
      )}

      <AdminFormModal
        open={formState !== null}
        mode={formState?.mode ?? 'create'}
        admin={formState?.mode === 'edit' ? formState.admin : null}
        roles={rolesQuery.data ?? []}
        rolesLoading={rolesQuery.isLoading}
        rolesError={
          rolesQuery.isError
            ? getErrorMessage(rolesQuery.error, '无法获取角色列表')
            : null
        }
        onRetryRoles={() => void rolesQuery.refetch()}
        onClose={() => setFormState(null)}
        onSaved={invalidateAll}
      />

      <AdminStatusModal
        target={statusTarget}
        onClose={() => setStatusTarget(null)}
        onSaved={invalidateAll}
      />

      <AdminPasswordModal
        target={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onSaved={invalidateAll}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        tone="danger"
        title="确认删除管理员？"
        description={
          deleteTarget
            ? `将删除管理员 ${deleteTarget.nickname}（@${deleteTarget.username}）。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDelete}
      >
        <div className="space-y-2">
          <p>删除后该账号将被软删除，全部登录令牌立即吊销且无法恢复。</p>
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700">
            系统限制：不能删除当前登录的自己，也不能删除超级管理员；若触发限制，后端会返回原因。
          </p>
        </div>
      </ConfirmDialog>
    </div>
  );
}
