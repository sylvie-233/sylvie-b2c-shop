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
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { BannerFormModal } from './components/BannerFormModal';
import {
  BANNER_LINK_TYPE,
  BANNER_POSITION,
  BANNER_POSITION_FILTER_OPTIONS,
  ENABLE_STATUS,
  ENABLE_STATUS_FILTER_OPTIONS,
  FormErrorAlert,
  MetaTag,
  QueryErrorCard,
  RefreshErrorBanner,
  RowActionButton,
  TimeRangeText,
} from './components/shared';

type BannerDto = components['schemas']['BannerDto'];
type PageBannerDto = components['schemas']['PageBannerDto'];

interface BannerListQuery {
  keyword: string;
  position?: number;
  status?: number;
  page: number;
  size: number;
}

async function fetchBanners(params: BannerListQuery): Promise<PageBannerDto> {
  return apiCall<PageBannerDto>(
    adminClient.GET('/api/admin/banners', {
      params: {
        query: {
          keyword: params.keyword || undefined,
          position: params.position,
          status: params.status,
          page: params.page,
          size: params.size,
        },
      },
    }),
  );
}

/** Banner 管理：按位置/状态/关键词筛选，图片上传与跳转配置，支持新增、编辑、删除与分页。 */
export default function BannersPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('content:banner');

  const [draft, setDraft] = useState({ keyword: '', position: '', status: '' });
  const [query, setQuery] = useState<BannerListQuery>({
    keyword: '',
    position: undefined,
    status: undefined,
    page: 1,
    size: 10,
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'banners', query],
    queryFn: () => fetchBanners(query),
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

  const [formTarget, setFormTarget] = useState<{ banner: BannerDto | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BannerDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    const position = draft.position === '' ? undefined : Number(draft.position);
    const status = draft.status === '' ? undefined : Number(draft.status);
    if (
      keyword === query.keyword &&
      position === query.position &&
      status === query.status &&
      query.page === 1
    ) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({ ...prev, keyword, position, status, page: 1 }));
  };

  const handleReset = () => {
    setDraft({ keyword: '', position: '', status: '' });
    if (
      query.keyword === '' &&
      query.position === undefined &&
      query.status === undefined &&
      query.page === 1
    ) {
      void listQuery.refetch();
      return;
    }
    setQuery((prev) => ({
      ...prev,
      keyword: '',
      position: undefined,
      status: undefined,
      page: 1,
    }));
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/banners/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`Banner「${deleteTarget.title || `#${deleteTarget.id}`}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除 Banner 失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const hasActiveFilter =
    query.keyword !== '' || query.position !== undefined || query.status !== undefined;

  const columns: DataTableColumn<BannerDto>[] = [
    {
      key: 'image',
      title: '图片',
      width: 112,
      render: (row) =>
        row.imageUrl ? (
          <a
            href={row.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="在新窗口查看原图"
            className="block h-12 w-20 overflow-hidden rounded-lg border border-ink-200 bg-ink-50 transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <img
              src={row.imageUrl}
              alt={row.title || 'Banner 图片'}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </a>
        ) : (
          <span className="flex h-12 w-20 items-center justify-center rounded-lg border border-dashed border-ink-300 bg-ink-50 text-ink-400">
            <Icon name="image" size={20} />
          </span>
        ),
    },
    {
      key: 'title',
      title: '标题',
      width: 170,
      render: (row) =>
        row.title ? (
          <p className="max-w-[150px] truncate font-medium text-ink-900" title={row.title}>
            {row.title}
          </p>
        ) : (
          <span className="text-ink-400">未命名</span>
        ),
    },
    {
      key: 'link',
      title: '跳转',
      width: 170,
      render: (row) => {
        if (row.linkType === 0) {
          return <span className="text-xs text-ink-400">无跳转</span>;
        }
        const meta = BANNER_LINK_TYPE[row.linkType];
        return (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <MetaTag
              meta={meta ?? { label: `类型 ${row.linkType}`, tone: 'neutral', color: '#78716c' }}
            />
            <span
              className="block max-w-[150px] truncate font-mono text-xs text-ink-600"
              title={row.linkValue}
            >
              {row.linkValue || '—'}
            </span>
          </div>
        );
      },
    },
    {
      key: 'position',
      title: '位置',
      width: 96,
      render: (row) => (
        <MetaTag
          meta={
            BANNER_POSITION[row.position] ?? {
              label: `位置 ${row.position}`,
              tone: 'neutral',
              color: '#78716c',
            }
          }
        />
      ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 56,
      align: 'center',
      render: (row) => <span className="text-ink-700">{row.sort}</span>,
    },
    {
      key: 'effective',
      title: '生效时间',
      width: 156,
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
      width: 132,
      render: (row) =>
        canManage ? (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton icon="edit" onClick={() => setFormTarget({ banner: row })}>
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
        title="Banner 管理"
        description="管理首页轮播、类目页与活动页的 Banner 图片、跳转目标与投放时间"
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
                onClick={() => setFormTarget({ banner: null })}
              >
                新增 Banner
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={listQuery.isFetching}>
        <FormField label="关键词" htmlFor="banner-keyword">
          <SearchInput
            id="banner-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="Banner 标题关键词"
          />
        </FormField>
        <FormField label="展示位置" htmlFor="banner-position-filter">
          <Select
            id="banner-position-filter"
            options={BANNER_POSITION_FILTER_OPTIONS}
            value={draft.position}
            onChange={(event) => setDraft((prev) => ({ ...prev, position: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="banner-status-filter">
          <Select
            id="banner-status-filter"
            options={ENABLE_STATUS_FILTER_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {listQuery.isError && !data ? (
        <QueryErrorCard
          title="Banner 列表加载失败"
          message={getErrorMessage(listQuery.error, '无法获取 Banner 列表，请稍后重试')}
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
              title={data ? `Banner 列表（共 ${data.total} 条）` : 'Banner 列表'}
              columns={columns}
              data={data?.list ?? []}
              rowKey="id"
              loading={listQuery.isLoading}
              minWidth={1040}
              tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
              skeletonRows={6}
              showColumnSettings
              columnStorageKey="admin-banners-columns"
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
                  icon="image"
                  title={hasActiveFilter ? '没有符合条件的 Banner' : '还没有 Banner'}
                  description={
                    hasActiveFilter
                      ? '试试调整关键词、展示位置或状态筛选，或重置查询条件'
                      : canManage
                        ? '上传 Banner 图片并设置跳转和位置，即可在前台展示'
                        : '暂无 Banner 数据，请稍后再试'
                  }
                  action={
                    canManage && !hasActiveFilter ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        onClick={() => setFormTarget({ banner: null })}
                      >
                        新增 Banner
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
        <BannerFormModal
          key={formTarget.banner ? formTarget.banner.id : 'create'}
          banner={formTarget.banner}
          onClose={() => setFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        title="确认删除 Banner？"
        description={
          deleteTarget
            ? `删除 Banner「${deleteTarget.title || `#${deleteTarget.id}`}」后，前台对应位置将不再展示，且不可恢复。`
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
