import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { downloadWithAuth } from '@/lib/download';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import {
  LOW_STOCK_THRESHOLD,
  PRODUCT_ERROR_CODES,
  PRODUCT_STATUS,
  buildCategoryOptions,
  flattenCategoryTree,
  formatCount,
  formatPriceRange,
  parseNonNegativeInt,
  type AdminProductItemDto,
  type BatchPublishResult,
} from './components/catalog';
import { ProductImportModal } from './components/ProductImportModal';
import { InlineErrorBanner, QueryErrorCard } from './components/QueryFeedback';

interface ProductFilters {
  keyword: string;
  categoryId: string;
  brandId: string;
  status: string;
  minStock: string;
  maxStock: string;
}

const EMPTY_FILTERS: ProductFilters = {
  keyword: '',
  categoryId: '',
  brandId: '',
  status: '',
  minStock: '',
  maxStock: '',
};

const EMPTY_ROWS: AdminProductItemDto[] = [];
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

function filtersEqual(a: ProductFilters, b: ProductFilters): boolean {
  return (
    a.keyword === b.keyword &&
    a.categoryId === b.categoryId &&
    a.brandId === b.brandId &&
    a.status === b.status &&
    a.minStock === b.minStock &&
    a.maxStock === b.maxStock
  );
}

/** 商品列表：多条件筛选、批量上下架、单行编辑/复制/上下架/删除与批量导入。 */
export default function ProductListPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();

  const canCreate = hasPerm('product:create');
  const canEdit = hasPerm('product:update');
  const canDelete = hasPerm('product:delete');
  const canPublish = hasPerm('product:publish');
  const canImport = hasPerm('product:import');
  const canBatch = canPublish;

  const [draft, setDraft] = useState<ProductFilters>({ ...EMPTY_FILTERS });
  const [applied, setApplied] = useState<ProductFilters>({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [copyingId, setCopyingId] = useState<number | null>(null);
  const [publishingId, setPublishingId] = useState<number | null>(null);
  const [publishTarget, setPublishTarget] = useState<AdminProductItemDto | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProductItemDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [bulkTarget, setBulkTarget] = useState<{ publish: boolean } | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<BatchPublishResult | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/categories/tree')),
    retry: 1,
  });

  const brandsQuery = useQuery({
    queryKey: ['admin', 'brands', 'options', 'enabled'],
    queryFn: () =>
      apiCall(
        adminClient.GET('/api/admin/brands', { params: { query: { status: 0, size: 100 } } }),
      ),
    retry: 1,
  });

  const productQuery = useQuery({
    queryKey: ['admin', 'products', 'list', applied, page, size],
    queryFn: () => {
      const query: {
        keyword?: string;
        categoryId?: number;
        brandId?: number;
        status?: number;
        minStock?: number;
        maxStock?: number;
        page: number;
        size: number;
      } = { page, size };
      if (applied.keyword) query.keyword = applied.keyword;
      if (applied.categoryId) query.categoryId = Number(applied.categoryId);
      if (applied.brandId) query.brandId = Number(applied.brandId);
      if (applied.status !== '') query.status = Number(applied.status);
      if (applied.minStock !== '') query.minStock = Number(applied.minStock);
      if (applied.maxStock !== '') query.maxStock = Number(applied.maxStock);
      return apiCall(adminClient.GET('/api/admin/products', { params: { query } }));
    },
    retry: 1,
  });

  const data = productQuery.data;
  const rows = data?.list ?? EMPTY_ROWS;
  const total = data?.total ?? 0;

  const flatCategories = useMemo(
    () => flattenCategoryTree(categoriesQuery.data ?? []),
    [categoriesQuery.data],
  );

  const categoryOptions = useMemo(() => {
    const forbidden =
      categoriesQuery.isError && getApiErrorCode(categoriesQuery.error) === 20003;
    const firstLabel = categoriesQuery.isLoading
      ? '全部类目（加载中…）'
      : categoriesQuery.isError
        ? forbidden
          ? '全部类目'
          : '全部类目（加载失败）'
        : '全部类目';
    return [
      { value: '', label: firstLabel },
      ...buildCategoryOptions(flatCategories).map((item) => ({
        value: String(item.value),
        label: item.label,
      })),
    ];
  }, [categoriesQuery.error, categoriesQuery.isError, categoriesQuery.isLoading, flatCategories]);

  const brandOptions = useMemo(() => {
    const forbidden = brandsQuery.isError && getApiErrorCode(brandsQuery.error) === 20003;
    const firstLabel = brandsQuery.isLoading
      ? '全部品牌（加载中…）'
      : brandsQuery.isError
        ? forbidden
          ? '全部品牌'
          : '全部品牌（加载失败）'
        : '全部品牌';
    return [
      { value: '', label: firstLabel },
      ...(brandsQuery.data?.list ?? []).map((brand) => ({
        value: String(brand.id),
        label: brand.name,
      })),
    ];
  }, [
    brandsQuery.data,
    brandsQuery.error,
    brandsQuery.isError,
    brandsQuery.isLoading,
  ]);

  const pageIds = useMemo(() => rows.map((row) => row.id), [rows]);

  const selectedOnPage = useMemo(
    () => pageIds.filter((id) => selectedIds.has(id)),
    [pageIds, selectedIds],
  );
  const allSelected = pageIds.length > 0 && selectedOnPage.length === pageIds.length;
  const someSelected = selectedOnPage.length > 0 && !allSelected;

  const filterActive = !filtersEqual(applied, EMPTY_FILTERS);

  // 数据变化后清理不在当前页的选择
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(pageIds);
      const next = new Set<number>();
      for (const id of prev) {
        if (visible.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [pageIds]);

  // 删除/筛选导致页码越界时回到有效页
  useEffect(() => {
    if (!data) return;
    if (data.list.length === 0 && page > 1) {
      const maxPage = Math.max(1, Math.ceil(data.total / size));
      if (page > maxPage) setPage(maxPage);
    }
  }, [data, page, size]);

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pageIds));
    }
  };

  const handleSearch = () => {
    const keyword = draft.keyword.trim();
    if (keyword.length > 50) {
      toast.error('关键词长度不能超过 50 个字符');
      return;
    }
    const minText = draft.minStock.trim();
    const maxText = draft.maxStock.trim();
    let minStock: number | undefined;
    let maxStock: number | undefined;
    if (minText) {
      const value = parseNonNegativeInt(minText);
      if (value === null) {
        toast.error('最低库存需为非负整数');
        return;
      }
      minStock = value;
    }
    if (maxText) {
      const value = parseNonNegativeInt(maxText);
      if (value === null) {
        toast.error('最高库存需为非负整数');
        return;
      }
      maxStock = value;
    }
    if (minStock !== undefined && maxStock !== undefined && minStock > maxStock) {
      toast.error('最低库存不能大于最高库存');
      return;
    }

    const next: ProductFilters = {
      keyword,
      categoryId: draft.categoryId,
      brandId: draft.brandId,
      status: draft.status,
      minStock: minStock !== undefined ? String(minStock) : '',
      maxStock: maxStock !== undefined ? String(maxStock) : '',
    };

    if (filtersEqual(next, applied)) {
      if (page !== 1) {
        setPage(1);
        setSelectedIds(new Set());
      } else {
        void productQuery.refetch();
      }
      return;
    }
    setDraft(next);
    setApplied(next);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleReset = () => {
    setDraft({ ...EMPTY_FILTERS });
    setSelectedIds(new Set());
    if (filtersEqual(applied, EMPTY_FILTERS) && page === 1) {
      void productQuery.refetch();
      return;
    }
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadWithAuth('/api/admin/products/export', 'products.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出商品失败'));
    } finally {
      setExporting(false);
    }
  };

  const handleRefresh = async () => {
    const result = await productQuery.refetch();
    if (result.isSuccess) toast.success('商品列表已刷新');
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
    setSelectedIds(new Set());
  };

  const openBulk = (publish: boolean) => {
    const count = selectedOnPage.length;
    if (count === 0) {
      toast.warning('请先勾选需要操作的商品');
      return;
    }
    if (count > 100) {
      toast.error('一次最多操作 100 个商品');
      return;
    }
    setBulkError(null);
    setBulkTarget({ publish });
  };

  const handleBulkConfirm = async () => {
    if (!bulkTarget) return;
    const ids = selectedOnPage;
    if (ids.length === 0) {
      setBulkError('请先勾选需要操作的商品');
      throw new Error('empty selection');
    }
    if (ids.length > 100) {
      const message = '一次最多操作 100 个商品';
      setBulkError(message);
      toast.error(message);
      throw new Error(message);
    }
    setBulkError(null);
    try {
      const result = await apiCall<BatchPublishResult>(
        adminClient.POST('/api/admin/products/batch-publish', {
          body: { ids, publish: bulkTarget.publish },
        }),
      );
      setSelectedIds(new Set());
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      if (result.failCount === 0) {
        toast.success(
          `批量${bulkTarget.publish ? '上架' : '下架'}成功，共 ${result.successCount} 个商品`,
        );
      } else {
        toast.warning(`操作完成：成功 ${result.successCount} 个，失败 ${result.failCount} 个`);
        setBulkResult(result);
      }
    } catch (error) {
      const message = getErrorMessage(error, '批量操作失败，请稍后重试');
      setBulkError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleCopy = async (row: AdminProductItemDto) => {
    if (copyingId !== null) return;
    setCopyingId(row.id);
    try {
      const copied = await apiCall(
        adminClient.POST('/api/admin/products/{id}/copy', { params: { path: { id: row.id } } }),
      );
      toast.success(`已复制为「${copied.name}」（默认下架，库存为 0）`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      if (page !== 1) setPage(1);
    } catch (error) {
      toast.error(getErrorMessage(error, '复制商品失败，请稍后重试'));
    } finally {
      setCopyingId(null);
    }
  };

  const handlePublishNow = async (row: AdminProductItemDto) => {
    if (publishingId !== null) return;
    setPublishingId(row.id);
    try {
      await apiCall(
        adminClient.POST('/api/admin/products/{id}/publish', {
          params: { path: { id: row.id } },
          body: { publish: true },
        }),
      );
      toast.success(`商品「${row.name}」已上架`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '上架失败，请稍后重试'));
    } finally {
      setPublishingId(null);
    }
  };

  const handlePublishConfirm = async () => {
    if (!publishTarget) return;
    setPublishError(null);
    try {
      await apiCall(
        adminClient.POST('/api/admin/products/{id}/publish', {
          params: { path: { id: publishTarget.id } },
          body: { publish: false },
        }),
      );
      toast.success(`商品「${publishTarget.name}」已下架`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    } catch (error) {
      const message = getErrorMessage(error, '下架失败，请稍后重试');
      setPublishError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/products/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`商品「${deleteTarget.name}」已删除`);
      setSelectedIds((prev) => {
        if (!prev.has(deleteTarget.id)) return prev;
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      if (rows.length <= 1 && page > 1) {
        setPage(page - 1);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    } catch (error) {
      const message =
        getApiErrorCode(error) === PRODUCT_ERROR_CODES.PRODUCT_HAS_ORDER
          ? '商品已有订单关联，只能下架不能删除'
          : getErrorMessage(error, '删除商品失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleImported = () => {
    if (page !== 1) setPage(1);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  };

  const columns: DataTableColumn<AdminProductItemDto>[] = [];

  if (canBatch) {
    columns.push({
      key: 'select',
      title: '选择',
      width: 52,
      align: 'center',
      render: (row) => (
        <Checkbox
          checked={selectedIds.has(row.id)}
          onChange={() => toggleRow(row.id)}
          aria-label={`选择商品 ${row.name}`}
        />
      ),
    });
  }

  columns.push(
    {
      key: 'mainImage',
      title: '主图',
      width: 80,
      render: (row) => (
        <div className="h-12 w-12 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
          {row.mainImage ? (
            <img
              src={row.mainImage}
              alt={row.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-ink-400">
              <Icon name="image" size={18} />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      title: '商品名称',
      width: 176,
      render: (row) => (
        <div className="min-w-0">
          {canEdit ? (
            <Link
              to={`/products/edit/${row.id}`}
              title={row.name}
              className="line-clamp-2 rounded-sm text-sm font-medium text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              {row.name}
            </Link>
          ) : (
            <p
              className="line-clamp-2 text-sm font-medium text-ink-900"
              title={row.name}
            >
              {row.name}
            </p>
          )}
          {row.subtitle ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-ink-500" title={row.subtitle}>
              {row.subtitle}
            </p>
          ) : null}
          <p className="mt-1 font-mono text-[11px] text-ink-400">
            {row.productNo || `#${row.id}`} · {row.skuCount} 个 SKU
          </p>
        </div>
      ),
    },
    {
      key: 'categoryBrand',
      title: '类目 / 品牌',
      width: 116,
      render: (row) => (
        <div className="space-y-1 text-xs">
          <p className="flex min-w-0 items-center gap-1 text-ink-700">
            <Icon name="folder" size={12} className="shrink-0 text-ink-400" />
            <span className="min-w-0 truncate" title={row.categoryName}>
              {row.categoryName || '—'}
            </span>
          </p>
          <p className="flex min-w-0 items-center gap-1 text-ink-500">
            <Icon name="tag" size={12} className="shrink-0 text-ink-400" />
            <span className="min-w-0 truncate" title={row.brandName}>
              {row.brandName || '—'}
            </span>
          </p>
        </div>
      ),
    },
    {
      key: 'price',
      title: '价格区间',
      width: 148,
      render: (row) => (
        <span className="text-xs leading-5 font-semibold text-ink-900 tabular-nums">
          {formatPriceRange(row.priceMin, row.priceMax)}
        </span>
      ),
    },
    {
      key: 'stock',
      title: '总库存',
      width: 92,
      align: 'right',
      render: (row) => {
        const low = row.stockTotal <= LOW_STOCK_THRESHOLD;
        return (
          <div className="flex flex-col items-end gap-1">
            <span
              className={
                low
                  ? 'text-sm font-semibold text-danger-600 tabular-nums'
                  : 'text-sm font-medium text-ink-900 tabular-nums'
              }
            >
              {formatCount(row.stockTotal)}
            </span>
            {low ? (
              <Tag tone="danger" variant="soft" size="sm">
                {row.stockTotal <= 0 ? '售罄' : '低库存'}
              </Tag>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'sales',
      title: '销量',
      width: 72,
      align: 'right',
      render: (row) => (
        <span className="text-sm text-ink-700 tabular-nums">{formatCount(row.salesCount)}</span>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={PRODUCT_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'tags',
      title: '标签',
      width: 96,
      render: (row) => {
        const tags: Array<{ label: string; tone: 'brand' | 'danger' | 'info' }> = [];
        if (row.isNew) tags.push({ label: '新品', tone: 'brand' });
        if (row.isHot) tags.push({ label: '热销', tone: 'danger' });
        if (row.isRecommend) tags.push({ label: '推荐', tone: 'info' });
        if (tags.length === 0) return <span className="text-ink-400">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {tags.map((tag) => (
              <Tag key={tag.label} tone={tag.tone} size="sm">
                {tag.label}
              </Tag>
            ))}
          </div>
        );
      },
    },
    {
      key: 'actions',
      title: '操作',
      width: 196,
      render: (row) => {
        if (!canEdit && !canPublish && !canDelete) {
          return <span className="text-ink-400">—</span>;
        }
        const rowBusy = copyingId === row.id || publishingId === row.id;
        const published = row.status === 1;
        return (
          <div className="flex flex-wrap items-center gap-0.5">
            {canEdit ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                leftIcon={<Icon name="edit" size={13} />}
                disabled={rowBusy}
                onClick={() => navigate(`/products/edit/${row.id}`)}
              >
                编辑
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                leftIcon={<Icon name="copy" size={13} />}
                loading={copyingId === row.id}
                disabled={rowBusy && copyingId !== row.id}
                onClick={() => void handleCopy(row)}
              >
                复制
              </Button>
            ) : null}
            {canPublish ? (
              <Button
                variant="ghost"
                size="sm"
                className={
                  published
                    ? 'h-7 px-2 text-xs text-warning-700 hover:bg-warning-50 hover:text-warning-700'
                    : 'h-7 px-2 text-xs text-success-700 hover:bg-success-50 hover:text-success-700'
                }
                leftIcon={<Icon name={published ? 'eye-off' : 'eye'} size={13} />}
                loading={publishingId === row.id}
                disabled={rowBusy && publishingId !== row.id}
                onClick={() => {
                  if (published) {
                    setPublishError(null);
                    setPublishTarget(row);
                  } else {
                    void handlePublishNow(row);
                  }
                }}
              >
                {published ? '下架' : '上架'}
              </Button>
            ) : null}
            {canDelete ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                leftIcon={<Icon name="trash" size={13} />}
                disabled={rowBusy}
                onClick={() => {
                  setDeleteError(null);
                  setDeleteTarget(row);
                }}
              >
                删除
              </Button>
            ) : null}
          </div>
        );
      },
    },
  );

  const emptyState = (
    <Empty
      size="sm"
      icon="package"
      title={filterActive ? '未找到匹配的商品' : '暂无商品'}
      description={
        filterActive
          ? '换个筛选条件或清空筛选后再试'
          : canCreate
            ? '点击「新增商品」创建第一个商品，或通过批量导入快速录入'
            : '暂无符合条件的商品记录'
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
        ) : canCreate ? (
          <Button
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() => navigate('/products/edit')}
          >
            新增商品
          </Button>
        ) : undefined
      }
    />
  );

  const toolbarActions = canBatch ? (
    <div className="flex flex-wrap items-center gap-2">
      <Checkbox
        checked={allSelected}
        indeterminate={someSelected}
        disabled={rows.length === 0 || productQuery.isLoading}
        onChange={toggleAll}
        label="全选本页"
        className="mr-1"
      />
      {selectedOnPage.length > 0 ? (
        <>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="eye" size={14} />}
            onClick={() => openBulk(true)}
          >
            批量上架 ({selectedOnPage.length})
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="eye-off" size={14} />}
            onClick={() => openBulk(false)}
          >
            批量下架 ({selectedOnPage.length})
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
            取消选择
          </Button>
        </>
      ) : null}
    </div>
  ) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="商品列表"
        description={
          data
            ? `共 ${formatCount(total)} 个商品 · 支持关键词、类目、品牌、状态与库存区间筛选`
            : '管理商品信息、价格库存与上下架状态'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={productQuery.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            <Button
              variant="outline"
              leftIcon={<Icon name="download" size={15} />}
              loading={exporting}
              onClick={() => void handleExport()}
            >
              导出 CSV
            </Button>
            {canImport ? (
              <Button
                variant="outline"
                leftIcon={<Icon name="upload" size={15} />}
                onClick={() => setImportOpen(true)}
              >
                批量导入
              </Button>
            ) : null}
            {canCreate ? (
              <Button leftIcon={<Icon name="plus" size={15} />} onClick={() => navigate('/products/edit')}>
                新增商品
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={productQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="product-filter-keyword">
          <SearchInput
            id="product-filter-keyword"
            value={draft.keyword}
            placeholder="名称 / 副标题 / 编号"
            maxLength={50}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            onSearch={handleSearch}
          />
        </FormField>
        <FormField label="类目" htmlFor="product-filter-category">
          <Select
            id="product-filter-category"
            value={draft.categoryId}
            options={categoryOptions}
            onChange={(event) => setDraft((prev) => ({ ...prev, categoryId: event.target.value }))}
          />
        </FormField>
        <FormField label="品牌" htmlFor="product-filter-brand">
          <Select
            id="product-filter-brand"
            value={draft.brandId}
            options={brandOptions}
            onChange={(event) => setDraft((prev) => ({ ...prev, brandId: event.target.value }))}
          />
        </FormField>
        <FormField label="状态" htmlFor="product-filter-status">
          <Select
            id="product-filter-status"
            value={draft.status}
            options={[
              { value: '', label: '全部状态' },
              { value: '1', label: '上架' },
              { value: '0', label: '下架' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
        <FormField label="最低库存" htmlFor="product-filter-min-stock">
          <Input
            id="product-filter-min-stock"
            value={draft.minStock}
            inputMode="numeric"
            placeholder="如 0"
            onChange={(event) => setDraft((prev) => ({ ...prev, minStock: event.target.value }))}
          />
        </FormField>
        <FormField label="最高库存" htmlFor="product-filter-max-stock">
          <Input
            id="product-filter-max-stock"
            value={draft.maxStock}
            inputMode="numeric"
            placeholder="如 100"
            onChange={(event) => setDraft((prev) => ({ ...prev, maxStock: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {productQuery.isError && !data ? (
        <QueryErrorCard
          title="商品列表加载失败"
          message={getErrorMessage(productQuery.error, '无法获取商品列表，请稍后重试')}
          code={getApiErrorCode(productQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={productQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {productQuery.isError ? (
            <InlineErrorBanner
              message={`刷新失败：${getErrorMessage(productQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={productQuery.isFetching}
            />
          ) : null}

          <DataTable
            columns={columns}
            data={rows}
            loading={productQuery.isLoading}
            rowKey="id"
            minWidth={canBatch ? 1112 : 1060}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-products-list-columns"
            title={
              selectedOnPage.length > 0
                ? `已选 ${selectedOnPage.length} 项`
                : data
                  ? `共 ${formatCount(total)} 个商品`
                  : '商品列表'
            }
            toolbarActions={toolbarActions}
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

      {importOpen ? (
        <ProductImportModal onImported={handleImported} onClose={() => setImportOpen(false)} />
      ) : null}

      <ConfirmDialog
        open={publishTarget !== null}
        onClose={() => {
          setPublishTarget(null);
          setPublishError(null);
        }}
        tone="warning"
        title="确认下架商品？"
        description={
          publishTarget
            ? `「${publishTarget.name}」下架后将不再在前台商城展示，可随时重新上架。`
            : undefined
        }
        confirmText="确认下架"
        onConfirm={handlePublishConfirm}
      >
        {publishError ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
          >
            <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
            <span className="break-words">{publishError}</span>
          </p>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        tone="danger"
        title="确认删除商品？"
        description={
          deleteTarget
            ? `「${deleteTarget.name}」删除后不可恢复；已有订单关联的商品只能下架不能删除。`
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

      <ConfirmDialog
        open={bulkTarget !== null}
        onClose={() => {
          setBulkTarget(null);
          setBulkError(null);
        }}
        tone={bulkTarget?.publish ? 'default' : 'warning'}
        title={bulkTarget?.publish ? '确认批量上架商品？' : '确认批量下架商品？'}
        description={
          bulkTarget
            ? `将${bulkTarget.publish ? '上架' : '下架'}已选的 ${selectedOnPage.length} 个商品，请确认商品信息与库存无误。`
            : undefined
        }
        confirmText={bulkTarget?.publish ? '确认上架' : '确认下架'}
        onConfirm={handleBulkConfirm}
      >
        {bulkError ? (
          <p
            role="alert"
            className="mb-2 flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
          >
            <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
            <span className="break-words">{bulkError}</span>
          </p>
        ) : null}
        {selectedOnPage.length > 0 ? (
          <div className="rounded-lg bg-ink-50 px-3 py-2 text-xs leading-5 text-ink-600">
            <p className="font-medium text-ink-700">已选商品：</p>
            <p className="mt-1">
              {rows
                .filter((row) => selectedIds.has(row.id))
                .slice(0, 6)
                .map((row) => row.name)
                .join('、')}
              {selectedOnPage.length > 6 ? ` 等 ${selectedOnPage.length} 个商品` : ''}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>

      {bulkResult ? (
        <Modal
          open
          onClose={() => setBulkResult(null)}
          title="批量操作结果"
          description={`成功 ${bulkResult.successCount} 个，失败 ${bulkResult.failCount} 个`}
          size="md"
          footer={
            <Button size="md" onClick={() => setBulkResult(null)}>
              知道了
            </Button>
          }
        >
          {bulkResult.errors.length === 0 ? (
            <p className="text-sm text-ink-600">全部商品操作成功。</p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {bulkResult.errors.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-danger-200 bg-danger-50 px-3 py-2 text-sm"
                >
                  <p className="font-medium text-danger-700">商品 #{item.id}</p>
                  <p className="mt-0.5 text-xs break-words text-danger-700/90">{item.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      ) : null}
    </div>
  );
}
