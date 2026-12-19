import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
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
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import {
  ENABLE_STATUS,
  PRODUCT_ERROR_CODES,
  formatCount,
  formatDateTimeSafe,
  type BrandDto,
} from './components/catalog';
import { BrandFormModal } from './components/BrandFormModal';
import { InlineErrorBanner, QueryErrorCard } from './components/QueryFeedback';

interface BrandFilters {
  keyword: string;
  status: string;
}

const EMPTY_FILTERS: BrandFilters = { keyword: '', status: '' };
const EMPTY_ROWS: BrandDto[] = [];
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

/** 品牌管理：关键词/状态筛选、分页列表、新增/编辑品牌与删除。 */
export default function BrandsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('brand:manage');

  const [draft, setDraft] = useState<BrandFilters>({ ...EMPTY_FILTERS });
  const [applied, setApplied] = useState<BrandFilters>({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [formTarget, setFormTarget] = useState<{ brand: BrandDto | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BrandDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const brandQuery = useQuery({
    queryKey: ['admin', 'brands', 'list', applied, page, size],
    queryFn: () => {
      const query: { keyword?: string; status?: number; page: number; size: number } = {
        page,
        size,
      };
      if (applied.keyword) query.keyword = applied.keyword;
      if (applied.status !== '') query.status = Number(applied.status);
      return apiCall(adminClient.GET('/api/admin/brands', { params: { query } }));
    },
    retry: 1,
  });

  const data = brandQuery.data;
  const rows = data?.list ?? EMPTY_ROWS;
  const total = data?.total ?? 0;
  const filterActive = applied.keyword !== '' || applied.status !== '';

  useEffect(() => {
    if (!data) return;
    if (data.list.length === 0 && page > 1) {
      const maxPage = Math.max(1, Math.ceil(data.total / size));
      if (page > maxPage) setPage(maxPage);
    }
  }, [data, page, size]);

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    if (keyword.length > 50) {
      toast.error('关键词长度不能超过 50 个字符');
      return;
    }
    const next: BrandFilters = { keyword, status: draft.status };
    if (next.keyword === applied.keyword && next.status === applied.status) {
      if (page !== 1) setPage(1);
      else void brandQuery.refetch();
      return;
    }
    setDraft(next);
    setApplied(next);
    setPage(1);
  };

  const handleReset = () => {
    setDraft({ ...EMPTY_FILTERS });
    if (applied.keyword === '' && applied.status === '' && page === 1) {
      void brandQuery.refetch();
      return;
    }
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await brandQuery.refetch();
    if (result.isSuccess) toast.success('品牌列表已刷新');
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const handleSaved = (_saved: BrandDto, isEdit: boolean) => {
    setFormTarget(null);
    if (!isEdit && page !== 1) setPage(1);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'brands'] });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/brands/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`品牌「${deleteTarget.name}」已删除`);
      if (rows.length <= 1 && page > 1) setPage(page - 1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'brands'] });
    } catch (error) {
      const message =
        getApiErrorCode(error) === PRODUCT_ERROR_CODES.CONFLICT
          ? '品牌下存在关联商品，无法删除'
          : getErrorMessage(error, '删除品牌失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const columns: DataTableColumn<BrandDto>[] = [
    {
      key: 'logo',
      title: 'Logo',
      width: 76,
      render: (row) => (
        <div className="h-11 w-11 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
          {row.logoUrl ? (
            <img
              src={row.logoUrl}
              alt={row.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-ink-400">
              <Icon name="tag" size={18} />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      title: '品牌名称',
      width: 180,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-900" title={row.name}>
            {row.name}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.id}</p>
        </div>
      ),
    },
    {
      key: 'description',
      title: '品牌描述',
      width: 320,
      render: (row) =>
        row.description ? (
          <p className="line-clamp-2 max-w-[320px] text-xs leading-5 text-ink-600" title={row.description}>
            {row.description}
          </p>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 80,
      align: 'center',
      render: (row) => <span className="text-sm text-ink-700 tabular-nums">{row.sort}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 96,
      render: (row) => <StatusBadge map={ENABLE_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'createdAt',
      title: '创建时间',
      width: 160,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatDateTimeSafe(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 150,
      render: (row) => {
        if (!canManage) return <span className="text-ink-400">—</span>;
        return (
          <div className="flex flex-wrap items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              leftIcon={<Icon name="edit" size={13} />}
              onClick={() => setFormTarget({ brand: row })}
            >
              编辑
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
              leftIcon={<Icon name="trash" size={13} />}
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(row);
              }}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  const emptyState = (
    <Empty
      size="sm"
      icon="tag"
      title={filterActive ? '未找到匹配的品牌' : '暂无品牌'}
      description={
        filterActive
          ? '换个关键词或状态筛选后再试'
          : canManage
            ? '点击「新增品牌」创建第一个品牌'
            : '暂无符合条件的品牌记录'
      }
      action={
        filterActive ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="rotate-ccw" size={14} />}
            onClick={handleReset}
          >
            清空筛选
          </Button>
        ) : canManage ? (
          <Button
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() => setFormTarget({ brand: null })}
          >
            新增品牌
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="品牌管理"
        description={
          data
            ? `共 ${formatCount(total)} 个品牌 · 维护品牌资料、Logo 与展示状态`
            : '维护品牌资料与展示状态'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={brandQuery.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormTarget({ brand: null })}
              >
                新增品牌
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={brandQuery.isFetching}>
        <FormField label="品牌名称" htmlFor="brand-filter-keyword">
          <SearchInput
            id="brand-filter-keyword"
            value={draft.keyword}
            placeholder="输入品牌名称关键词"
            maxLength={50}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            onSearch={handleSearch}
          />
        </FormField>
        <FormField label="状态" htmlFor="brand-filter-status">
          <Select
            id="brand-filter-status"
            value={draft.status}
            options={[
              { value: '', label: '全部状态' },
              { value: '0', label: '启用' },
              { value: '1', label: '停用' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {brandQuery.isError && !data ? (
        <QueryErrorCard
          title="品牌列表加载失败"
          message={getErrorMessage(brandQuery.error, '无法获取品牌列表，请稍后重试')}
          code={getApiErrorCode(brandQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={brandQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {brandQuery.isError ? (
            <InlineErrorBanner
              message={`刷新失败：${getErrorMessage(brandQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={brandQuery.isFetching}
            />
          ) : null}
          <DataTable
            columns={columns}
            data={rows}
            loading={brandQuery.isLoading}
            rowKey="id"
            minWidth={960}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-brands-columns"
            title={data ? `共 ${formatCount(total)} 个品牌` : '品牌列表'}
            empty={emptyState}
            pagination={
              data && data.total > 0
                ? {
                    page,
                    size,
                    total: data.total,
                    onChange: handlePageChange,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                  }
                : undefined
            }
          />
        </div>
      )}

      {formTarget ? (
        <BrandFormModal
          key={formTarget.brand ? `edit-${formTarget.brand.id}` : 'create'}
          brand={formTarget.brand}
          onClose={() => setFormTarget(null)}
          onSaved={handleSaved}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        tone="danger"
        title="确认删除品牌？"
        description={
          deleteTarget
            ? `「${deleteTarget.name}」删除后不可恢复；品牌下存在商品时无法删除。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDeleteConfirm}
      >
        {deleteError ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
          >
            <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
            <span className="break-words">{deleteError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
