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
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { TopicFormModal } from './components/TopicFormModal';
import {
  FormErrorAlert,
  PUBLISH_STATUS,
  PUBLISH_STATUS_FILTER_OPTIONS,
  QueryErrorCard,
  RefreshErrorBanner,
  RowActionButton,
  WEB_PREVIEW_BASE,
} from './components/shared';

type TopicDto = components['schemas']['TopicDto'];
type PageTopicDto = components['schemas']['PageTopicDto'];

interface TopicListQuery {
  keyword: string;
  status?: number;
  page: number;
  size: number;
}

async function fetchTopics(params: TopicListQuery): Promise<PageTopicDto> {
  return apiCall<PageTopicDto>(
    adminClient.GET('/api/admin/topics', {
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

/** 专题页管理：列表筛选、新增/编辑（楼层配置 JSON）、复制、预览与删除。 */
export default function TopicsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('content:topic');

  const [draft, setDraft] = useState({ keyword: '', status: '' });
  const [query, setQuery] = useState<TopicListQuery>({
    keyword: '',
    status: undefined,
    page: 1,
    size: 10,
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'topics', query],
    queryFn: () => fetchTopics(query),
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

  const [formTarget, setFormTarget] = useState<{ topic: TopicDto | null } | null>(null);
  const [copyingId, setCopyingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TopicDto | null>(null);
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

  const handleCopy = async (topic: TopicDto) => {
    if (copyingId !== null) return;
    setCopyingId(topic.id);
    try {
      const copied = await apiCall<TopicDto>(
        adminClient.POST('/api/admin/topics/{id}/copy', {
          params: { path: { id: topic.id } },
        }),
      );
      toast.success(`已复制为「${copied.title}」（编码：${copied.code}，状态：草稿）`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'topics'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '复制专题失败，请稍后重试'));
    } finally {
      setCopyingId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/topics/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`专题「${deleteTarget.title}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'topics'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除专题失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const hasActiveFilter = query.keyword !== '' || query.status !== undefined;

  const columns: DataTableColumn<TopicDto>[] = [
    {
      key: 'cover',
      title: '封面',
      width: 112,
      render: (row) =>
        row.coverUrl ? (
          <span className="block h-12 w-20 overflow-hidden rounded-lg border border-ink-200 bg-ink-50">
            <img
              src={row.coverUrl}
              alt={row.title}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </span>
        ) : (
          <span className="flex h-12 w-20 items-center justify-center rounded-lg border border-dashed border-ink-300 bg-ink-50 text-ink-400">
            <Icon name="sparkles" size={20} />
          </span>
        ),
    },
    {
      key: 'title',
      title: '标题 / 编码',
      width: 260,
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-[250px] truncate font-medium text-ink-900" title={row.title}>
            {row.title}
          </p>
          <p
            className="mt-0.5 max-w-[250px] truncate font-mono text-xs text-ink-500"
            title={`/topics/${row.code}`}
          >
            /topics/{row.code}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 96,
      render: (row) => <StatusBadge map={PUBLISH_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'publishedAt',
      title: '发布时间',
      width: 156,
      render: (row) =>
        row.publishedAt ? (
          <span className="text-xs whitespace-nowrap text-ink-600">
            {formatDateTime(row.publishedAt)}
          </span>
        ) : (
          <span className="text-xs text-ink-400">未发布</span>
        ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 280,
      render: (row) => {
        if (!canManage) {
          return (
            <a
              href={`${WEB_PREVIEW_BASE}/topics/${encodeURIComponent(row.code)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              <Icon name="external-link" size={13} />
              预览
            </a>
          );
        }
        const previewUrl = `${WEB_PREVIEW_BASE}/topics/${encodeURIComponent(row.code)}`;
        return (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton
              icon="edit"
              disabled={copyingId !== null}
              onClick={() => setFormTarget({ topic: row })}
            >
              编辑
            </RowActionButton>
            <RowActionButton
              icon="copy"
              loading={copyingId === row.id}
              disabled={copyingId !== null && copyingId !== row.id}
              onClick={() => void handleCopy(row)}
            >
              复制
            </RowActionButton>
            {row.status === 1 ? (
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="在新窗口预览前台专题页"
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <Icon name="external-link" size={13} />
                预览
              </a>
            ) : (
              <span
                title="发布后可预览前台专题页"
                className="inline-flex h-7 cursor-not-allowed items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-400 opacity-70"
              >
                <Icon name="external-link" size={13} />
                预览
              </span>
            )}
            <RowActionButton
              icon="trash"
              danger
              disabled={copyingId !== null}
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
        title="专题页"
        description="创建营销专题页并配置楼层 JSON，支持发布、复制与前台预览（/topics/{code}）"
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
                onClick={() => setFormTarget({ topic: null })}
              >
                新增专题
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={listQuery.isFetching}>
        <FormField label="关键词" htmlFor="topic-keyword">
          <SearchInput
            id="topic-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="专题标题 / 编码"
          />
        </FormField>
        <FormField label="状态" htmlFor="topic-status-filter">
          <Select
            id="topic-status-filter"
            options={PUBLISH_STATUS_FILTER_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !data ? (
        <QueryErrorCard
          title="专题列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取专题列表，请稍后重试')}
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
              title={data ? `专题列表（共 ${data.total} 个）` : '专题列表'}
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={980}
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-topics-columns"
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
                  icon="sparkles"
                  title={hasActiveFilter ? '没有符合条件的专题' : '还没有专题'}
                  description={
                    hasActiveFilter
                      ? '试试调整关键词或状态筛选，或重置查询条件'
                      : canManage
                        ? '创建专题页并配置楼层 JSON，发布后可在前台 /topics/{code} 访问'
                        : '暂无专题数据，请稍后再试'
                  }
                  action={
                    canManage && !hasActiveFilter ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormTarget({ topic: null })}
                      >
                        新增专题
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
        <TopicFormModal
          key={formTarget.topic ? formTarget.topic.id : 'create'}
          topic={formTarget.topic}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="确认删除专题？"
        description={
          deleteTarget
            ? `删除专题「${deleteTarget.title}」后，前台 /topics/${deleteTarget.code} 将无法访问，且不可恢复。`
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
