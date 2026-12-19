import { useCallback, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { MemberAvatar } from './components/MemberAvatar';
import { MemberStatusModal } from './components/MemberStatusModal';
import { MemberTagsModal } from './components/MemberTagsModal';
import { PointsAdjustModal } from './components/PointsAdjustModal';
import {
  MEMBER_STATUS,
  MEMBER_STATUS_OPTIONS,
  formatPoints,
  getRegisterSourceLabel,
} from './components/memberMeta';

type MemberAdminDto = components['schemas']['MemberAdminDto'];
type PageMemberAdminDto = components['schemas']['PageMemberAdminDto'];
type MemberTagDto = components['schemas']['MemberTagDto'];

const DEFAULT_PAGE_SIZE = 10;

interface MemberFilters {
  keyword: string;
  status: string;
  tagId: string;
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: MemberFilters = {
  keyword: '',
  status: '',
  tagId: '',
  startDate: '',
  endDate: '',
};

function buildMemberQuery(filters: MemberFilters, page: number, size: number) {
  return {
    keyword: filters.keyword.trim() || undefined,
    status: filters.status !== '' ? Number(filters.status) : undefined,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
    tagId: filters.tagId ? Number(filters.tagId) : undefined,
    page,
    size,
  };
}

function MemberListError({
  message,
  code,
  onRetry,
  retrying,
}: {
  message: string;
  code?: number;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">会员列表加载失败</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <Button
          className="mt-5"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重试
        </Button>
      </div>
    </Card>
  );
}

/** 会员列表：关键词/状态/注册日期筛选、分页、启用禁用与积分调整。 */
export default function MemberListPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();

  const canManage = hasPerm('member:manage');
  const canPoints = hasPerm('member:points');

  const [draft, setDraft] = useState<MemberFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<MemberFilters>(EMPTY_FILTERS);
  const [dateError, setDateError] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const [statusTarget, setStatusTarget] = useState<MemberAdminDto | null>(null);
  const [pointsTarget, setPointsTarget] = useState<MemberAdminDto | null>(null);
  const [tagsTarget, setTagsTarget] = useState<MemberAdminDto | null>(null);

  const tagsQuery = useQuery({
    queryKey: ['admin', 'member-tags'],
    queryFn: () => apiCall<MemberTagDto[]>(adminClient.GET('/api/admin/member-tags')),
  });

  const query = useQuery({
    queryKey: ['admin', 'members', 'list', applied, page, size],
    queryFn: () =>
      apiCall<PageMemberAdminDto>(
        adminClient.GET('/api/admin/members', {
          params: { query: buildMemberQuery(applied, page, size) },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const members = query.data?.list ?? [];
  const total = query.data?.total ?? 0;
  const refreshError = query.error && query.data ? query.error : null;

  const updateField = <K extends keyof MemberFilters>(key: K, value: MemberFilters[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (key === 'startDate' || key === 'endDate') setDateError(undefined);
  };

  const handleSearch = () => {
    if (draft.startDate && draft.endDate && draft.startDate > draft.endDate) {
      setDateError('开始日期不能晚于结束日期');
      return;
    }
    setDateError(undefined);
    setApplied({ ...draft, keyword: draft.keyword.trim() });
    setPage(1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setDateError(undefined);
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('会员列表已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新会员列表失败'));
    }
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
      return;
    }
    setPage(nextPage);
  };

  const handleMemberUpdated = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'members'] });
  }, [queryClient]);

  const columns = useMemo<DataTableColumn<MemberAdminDto>[]>(
    () => [
      {
        key: 'id',
        title: 'ID',
        width: 56,
        render: (row) => <span className="font-mono text-xs text-ink-600">#{row.id}</span>,
      },
      {
        key: 'mobile',
        title: '手机号',
        width: 122,
        render: (row) => (
          <span className="font-mono text-[13px] text-ink-900">{row.mobile || '—'}</span>
        ),
      },
      {
        key: 'nickname',
        title: '昵称 / 头像',
        width: 190,
        render: (row) => (
          <div className="flex items-center gap-2.5">
            <MemberAvatar url={row.avatarUrl} name={row.nickname} size={36} />
            <div className="min-w-0">
              <Link
                to={`/members/${row.id}`}
                className="block max-w-[150px] truncate rounded-sm text-sm font-medium text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                title={row.nickname || `会员 #${row.id}`}
              >
                {row.nickname || '未设置昵称'}
              </Link>
              <p className="mt-0.5 text-[11px] text-ink-400">会员 ID #{row.id}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'level',
        title: '等级',
        width: 76,
        render: (row) => (
          <Tag tone="brand" variant="soft" size="sm" icon="star">
            Lv.{row.level}
          </Tag>
        ),
      },
      {
        key: 'points',
        title: '积分',
        width: 88,
        align: 'right',
        render: (row) => (
          <span className="text-sm font-medium text-ink-900 tabular-nums">
            {formatPoints(row.pointsBalance)}
          </span>
        ),
      },
      {
        key: 'status',
        title: '状态',
        width: 112,
        render: (row) => (
          <div className="space-y-1">
            <StatusBadge map={MEMBER_STATUS} value={row.status} size="sm" />
            {row.status === 1 && row.blacklistReason ? (
              <p
                className="max-w-[150px] truncate text-[11px] text-danger-600"
                title={row.blacklistReason}
              >
                {row.blacklistReason}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        key: 'source',
        title: '来源',
        width: 78,
        render: (row) => (
          <Tag tone="neutral" variant="soft" size="sm">
            {getRegisterSourceLabel(row.registerSource)}
          </Tag>
        ),
      },
      {
        key: 'createdAt',
        title: '注册时间',
        width: 140,
        render: (row) => (
          <span className="text-xs whitespace-nowrap text-ink-700 tabular-nums">
            {formatDateTime(row.createdAt) || '—'}
          </span>
        ),
      },
      {
        key: 'lastLoginAt',
        title: '最后登录',
        width: 140,
        render: (row) =>
          row.lastLoginAt ? (
            <span className="text-xs whitespace-nowrap text-ink-700 tabular-nums">
              {formatDateTime(row.lastLoginAt)}
            </span>
          ) : (
            <span className="text-xs text-ink-400">从未登录</span>
          ),
      },
      {
        key: 'tags',
        title: '标签',
        width: 150,
        render: (row) => {
          const tags = row.tags ?? [];
          if (tags.length === 0) return <span className="text-xs text-ink-400">—</span>;
          return (
            <div className="flex flex-wrap gap-1">
              {tags.slice(0, 3).map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium text-white"
                  style={{ backgroundColor: tag.color || '#57534e' }}
                >
                  {tag.name}
                </span>
              ))}
              {tags.length > 3 ? <span className="text-[11px] text-ink-400">+{tags.length - 3}</span> : null}
            </div>
          );
        },
      },
      {
        key: 'actions',
        title: '操作',
        width: 190,
        align: 'right',
        render: (row) => (
          <div className="flex items-center justify-end gap-3 whitespace-nowrap">
            <Link
              to={`/members/${row.id}`}
              className="rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              详情
            </Link>
            {canManage ? (
              <button
                type="button"
                onClick={() => setTagsTarget(row)}
                className="rounded-md text-xs font-medium text-ink-600 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                标签
              </button>
            ) : null}
            {canPoints ? (
              <button
                type="button"
                onClick={() => setPointsTarget(row)}
                className="rounded-md text-xs font-medium text-ink-600 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                调整积分
              </button>
            ) : null}
            {canManage ? (
              <button
                type="button"
                onClick={() => setStatusTarget(row)}
                className={cn(
                  'rounded-md text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                  row.status === 0
                    ? 'text-danger-600 hover:text-danger-700'
                    : 'text-success-700 hover:text-success-800',
                )}
              >
                {row.status === 0 ? '禁用' : '启用'}
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage, canPoints],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="会员管理"
        description="查询会员资料与来源，管理会员状态并手动调整积分"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={query.isFetching}
            onClick={() => void handleRefresh()}
          >
            刷新
          </Button>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="关键词" htmlFor="member-filter-keyword">
          <SearchInput
            id="member-filter-keyword"
            value={draft.keyword}
            onChange={(value) => updateField('keyword', value)}
            onSearch={() => handleSearch()}
            placeholder="手机号 / 昵称"
            aria-label="手机号或昵称关键词"
          />
        </FormField>
        <FormField label="会员状态" htmlFor="member-filter-status">
          <Select
            id="member-filter-status"
            value={draft.status}
            options={MEMBER_STATUS_OPTIONS}
            onChange={(event) => updateField('status', event.target.value)}
          />
        </FormField>
        <FormField label="会员标签" htmlFor="member-filter-tagId">
          <Select
            id="member-filter-tagId"
            value={draft.tagId}
            options={[
              { value: '', label: '全部标签' },
              ...(tagsQuery.data ?? []).map((tag) => ({
                value: String(tag.id),
                label: `${tag.name}（${tag.memberCount}）`,
              })),
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, tagId: event.target.value }))}
          />
        </FormField>
        <FormField label="注册开始日期" htmlFor="member-filter-startDate">
          <Input
            id="member-filter-startDate"
            type="date"
            value={draft.startDate}
            onChange={(event) => updateField('startDate', event.target.value)}
          />
        </FormField>
        <FormField label="注册结束日期" htmlFor="member-filter-endDate" error={dateError}>
          <Input
            id="member-filter-endDate"
            type="date"
            value={draft.endDate}
            onChange={(event) => updateField('endDate', event.target.value)}
            invalid={Boolean(dateError)}
          />
        </FormField>
      </FilterBar>

      {query.isError && !query.data ? (
        <MemberListError
          message={getErrorMessage(query.error, '会员列表加载失败，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <Card padding="sm">
          {refreshError ? (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon name="alert-circle" size={14} className="shrink-0" />
                <span className="break-words">刷新失败：{getErrorMessage(refreshError)}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                loading={query.isFetching}
                onClick={() => void handleRefresh()}
              >
                重试
              </Button>
            </div>
          ) : null}

          <DataTable<MemberAdminDto>
            columns={columns}
            data={members}
            rowKey="id"
            loading={query.isLoading}
            title={`会员列表（共 ${total.toLocaleString('zh-CN')} 位）`}
            showColumnSettings
            columnStorageKey="admin-members-columns"
            minWidth={1100}
            empty={
              <Empty
                size="sm"
                icon="users"
                title="暂无会员"
                description="未找到符合条件的会员，请调整筛选条件后重试"
              />
            }
            pagination={{
              page,
              size,
              total,
              onChange: handlePageChange,
              pageSizeOptions: [10, 20, 50, 100],
            }}
          />
        </Card>
      )}

      {statusTarget ? (
        <MemberStatusModal
          member={statusTarget}
          onClose={() => setStatusTarget(null)}
          onUpdated={handleMemberUpdated}
        />
      ) : null}
      {tagsTarget ? (
        <MemberTagsModal member={tagsTarget} onClose={() => setTagsTarget(null)} />
      ) : null}
      {pointsTarget ? (
        <PointsAdjustModal
          member={pointsTarget}
          onClose={() => setPointsTarget(null)}
          onUpdated={handleMemberUpdated}
        />
      ) : null}
    </div>
  );
}
