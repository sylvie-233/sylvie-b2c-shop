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
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { AnnouncementFormModal } from './components/AnnouncementFormModal';
import {
  ENABLE_STATUS,
  ENABLE_STATUS_FILTER_OPTIONS,
  FormErrorAlert,
  QueryErrorCard,
  RefreshErrorBanner,
  RowActionButton,
  TimeRangeText,
} from './components/shared';

type AnnouncementDto = components['schemas']['AnnouncementDto'];
type PageAnnouncementDto = components['schemas']['PageAnnouncementDto'];

interface AnnouncementListQuery {
  keyword: string;
  status?: number;
  page: number;
  size: number;
}

async function fetchAnnouncements(
  params: AnnouncementListQuery,
): Promise<PageAnnouncementDto> {
  return apiCall<PageAnnouncementDto>(
    adminClient.GET('/api/admin/announcements', {
      params: {
        query: {
          keyword: params.keyword || undefined,
          status: params.status,
          page: params.page,
          size: params.size,
        },
      },
    }),
  );
}

function htmlToExcerpt(html: string, maxLength = 64): string {
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

/** 公告管理：关键词/状态筛选、分页列表、HTML 正文编辑与预览、置顶与生效时间配置。 */
export default function AnnouncementsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('content:announcement');

  const [draft, setDraft] = useState({ keyword: '', status: '' });
  const [query, setQuery] = useState<AnnouncementListQuery>({
    keyword: '',
    status: undefined,
    page: 1,
    size: 10,
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'announcements', query],
    queryFn: () => fetchAnnouncements(query),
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

  const [formTarget, setFormTarget] = useState<{ announcement: AnnouncementDto | null } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    const status = draft.status === '' ? undefined : Number(draft.status);
    if (keyword === query.keyword && status === query.status && query.page === 1) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword, status, page: 1 }));
  };

  const handleReset = () => {
    setDraft({ keyword: '', status: '' });
    if (query.keyword === '' && query.status === undefined && query.page === 1) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword: '', status: undefined, page: 1 }));
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/announcements/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`公告「${deleteTarget.title}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除公告失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const hasActiveFilter = query.keyword !== '' || query.status !== undefined;

  const columns: DataTableColumn<AnnouncementDto>[] = [
    {
      key: 'title',
      title: '标题',
      width: 360,
      render: (row) => {
        const excerpt = htmlToExcerpt(row.content);
        return (
          <div className="min-w-0">
            <p className="max-w-[360px] truncate font-medium text-ink-900" title={row.title}>
              {row.title}
            </p>
            {excerpt ? (
              <p className="mt-0.5 max-w-[360px] truncate text-xs text-ink-500" title={excerpt}>
                {excerpt}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'isTop',
      title: '置顶',
      width: 84,
      align: 'center',
      render: (row) =>
        row.isTop ? (
          <Tag tone="brand" variant="soft" size="sm" icon="star">
            置顶
          </Tag>
        ) : (
          <span className="text-xs text-ink-400">普通</span>
        ),
    },
    {
      key: 'effective',
      title: '生效时间',
      width: 184,
      render: (row) => <TimeRangeText startAt={row.startAt} endAt={row.endAt} />,
    },
    {
      key: 'status',
      title: '状态',
      width: 88,
      render: (row) => <StatusBadge map={ENABLE_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'createdAt',
      title: '创建时间',
      width: 152,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 150,
      render: (row) =>
        canManage ? (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton
              icon="edit"
              onClick={() => setFormTarget({ announcement: row })}
            >
              编辑
            </RowActionButton>
            <RowActionButton
              icon="trash"
              danger
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(row);
              }}
            >
              删除
            </RowActionButton>
          </div>
        ) : (
          <span className="text-xs text-ink-400">仅查看</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="公告管理"
        description="维护前台公告栏与公告弹窗内容，支持置顶、定时生效与 HTML 正文"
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
                onClick={() => setFormTarget({ announcement: null })}
              >
                新增公告
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={listQuery.isFetching}>
        <FormField label="关键词" htmlFor="announcement-keyword">
          <SearchInput
            id="announcement-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="公告标题关键词"
          />
        </FormField>
        <FormField label="状态" htmlFor="announcement-status-filter">
          <Select
            id="announcement-status-filter"
            options={ENABLE_STATUS_FILTER_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !data ? (
        <QueryErrorCard
          title="公告列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取公告列表，请稍后重试')}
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
              title={data ? `公告列表（共 ${data.total} 条）` : '公告列表'}
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={1060}
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-announcements-columns"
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
                  icon="bell"
                  title={hasActiveFilter ? '没有符合条件的公告' : '还没有公告'}
                  description={
                    hasActiveFilter
                      ? '试试调整关键词或状态筛选，或重置查询条件'
                      : canManage
                        ? '创建公告并设置生效时间，启用后将在前台公告栏展示'
                        : '暂无公告数据，请稍后再试'
                  }
                  action={
                    canManage && !hasActiveFilter ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormTarget({ announcement: null })}
                      >
                        新增公告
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
        <AnnouncementFormModal
          key={formTarget.announcement ? formTarget.announcement.id : 'create'}
          announcement={formTarget.announcement}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="确认删除公告？"
        description={
          deleteTarget
            ? `删除公告「${deleteTarget.title}」后，前台公告栏将不再展示，且不可恢复。`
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
