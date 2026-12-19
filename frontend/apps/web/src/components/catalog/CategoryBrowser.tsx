'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { cn } from '@sylvie/shared';
import { Button, Card, Empty, Icon, Pagination, Skeleton, Spinner, Tag } from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { CatalogErrorState, ProductGrid, ProductGridSkeleton } from './CatalogUi';
import { FilterControls } from './FilterControls';
import { formatPriceRangeLabel, parsePriceRangeParams } from './PriceFilter';
import { SortPills, parseProductSort, type ProductSort } from './SortPills';
import type { CategoryNode } from './types';

const PAGE_SIZES = [12, 24, 36] as const;
const DEFAULT_PAGE_SIZE = 12;
const PAGE_SIZE_OPTIONS: number[] = [...PAGE_SIZES];

const GRID_CLASS = 'grid-cols-2 md:grid-cols-3 min-[992px]:grid-cols-2 xl:grid-cols-3';

interface CategoryListQuery {
  brandId: number | null;
  minPrice: string | null;
  maxPrice: string | null;
  sort: ProductSort;
  page: number;
  size: number;
  attrs: Record<number, string[]>;
}

function parseCategoryId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parseAttrsParam(raw: string | null): Record<number, string[]> {
  const result: Record<number, string[]> = {};
  if (!raw) return result;
  for (const segment of raw.split(',')) {
    const part = segment.trim();
    if (!part) continue;
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const attrId = Number(part.slice(0, idx).trim());
    const value = part.slice(idx + 1).trim();
    if (!Number.isSafeInteger(attrId) || attrId <= 0 || !value) continue;
    const list = result[attrId] ?? [];
    if (!list.includes(value)) list.push(value);
    result[attrId] = list;
  }
  return result;
}

function serializeAttrsParam(attrs: Record<number, string[]>): string | null {
  const parts: string[] = [];
  for (const attrId of Object.keys(attrs)
    .map(Number)
    .sort((a, b) => a - b)) {
    for (const value of attrs[attrId] ?? []) {
      if (value.trim()) parts.push(`${attrId}:${value}`);
    }
  }
  return parts.length > 0 ? parts.join(',') : null;
}

function parseCategoryListQuery(params: URLSearchParams): CategoryListQuery {
  const brandRaw = Number(params.get('brand'));
  const brandId = Number.isSafeInteger(brandRaw) && brandRaw > 0 ? brandRaw : null;
  const { minPrice, maxPrice } = parsePriceRangeParams(
    params.get('minPrice'),
    params.get('maxPrice'),
  );
  const sort = parseProductSort(params.get('sort'));
  const pageRaw = Number(params.get('page'));
  const page = Number.isSafeInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const sizeRaw = Number(params.get('size'));
  const size = (PAGE_SIZES as readonly number[]).includes(sizeRaw) ? sizeRaw : DEFAULT_PAGE_SIZE;
  const attrs = parseAttrsParam(params.get('attrs'));
  return { brandId, minPrice, maxPrice, sort, page, size, attrs };
}

function findCategoryPath(nodes: CategoryNode[], id: number): CategoryNode[] | null {
  for (const node of nodes) {
    if (node.id === id) return [node];
    if (node.children?.length) {
      const childPath = findCategoryPath(node.children, id);
      if (childPath) return [node, ...childPath];
    }
  }
  return null;
}

function flattenDescendants(node: CategoryNode): CategoryNode[] {
  const result: CategoryNode[] = [];
  for (const child of node.children ?? []) {
    result.push(child);
    result.push(...flattenDescendants(child));
  }
  return result;
}

function countActiveFilters(query: CategoryListQuery): number {
  let count = query.brandId !== null ? 1 : 0;
  for (const values of Object.values(query.attrs)) {
    count += values.length;
  }
  if (query.minPrice || query.maxPrice) count += 1;
  return count;
}

function TopCategoryNav({
  categories,
  activeTopId,
}: {
  categories: CategoryNode[];
  activeTopId: number | null;
}) {
  if (categories.length === 0) return null;
  return (
    <nav aria-label="一级类目" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {categories.map((category) => {
        const active = category.id === activeTopId;
        return (
          <Link
            key={category.id}
            href={`/category/${category.id}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none',
              active
                ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-700',
            )}
          >
            {category.iconUrl ? (
              <img
                src={category.iconUrl}
                alt=""
                loading="lazy"
                className={cn('h-4 w-4 shrink-0 object-contain', active && 'brightness-0 invert')}
              />
            ) : (
              <Icon name="grid" size={15} />
            )}
            {category.name}
          </Link>
        );
      })}
    </nav>
  );
}

function CategorySubnav({ top, path }: { top: CategoryNode; path: CategoryNode[] }) {
  if (!top.children?.length) return null;
  const pathIds = new Set(path.map((item) => item.id));
  const currentId = path[path.length - 1]?.id;
  const linkBase =
    'flex items-center rounded-lg px-2 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40';

  return (
    <nav aria-label="子类目导航" className="mb-4 border-b border-ink-100 pb-4">
      <h2 className="mb-2 text-sm font-semibold text-ink-900">{top.name}</h2>
      <ul className="space-y-0.5">
        <li>
          <Link
            href={`/category/${top.id}`}
            aria-current={currentId === top.id ? 'page' : undefined}
            className={cn(
              linkBase,
              currentId === top.id
                ? 'bg-brand-50 font-medium text-brand-700'
                : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
            )}
          >
            全部{top.name}
          </Link>
        </li>
        {top.children.map((child) => {
          const childActive = currentId === child.id;
          const childInPath = pathIds.has(child.id);
          return (
            <li key={child.id}>
              <Link
                href={`/category/${child.id}`}
                aria-current={childActive ? 'page' : undefined}
                className={cn(
                  linkBase,
                  childActive
                    ? 'bg-brand-50 font-medium text-brand-700'
                    : childInPath
                      ? 'bg-brand-50/60 text-brand-700'
                      : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                )}
              >
                {child.name}
              </Link>
              {child.children?.length ? (
                <ul className="mt-0.5 ml-3 space-y-0.5 border-l border-ink-100 pl-2.5">
                  {child.children.map((grand) => {
                    const grandActive = currentId === grand.id;
                    return (
                      <li key={grand.id}>
                        <Link
                          href={`/category/${grand.id}`}
                          aria-current={grandActive ? 'page' : undefined}
                          className={cn(
                            'block rounded-md px-2 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                            grandActive
                              ? 'bg-brand-50 font-medium text-brand-700'
                              : 'text-ink-500 hover:bg-ink-50 hover:text-ink-900',
                          )}
                        >
                          {grand.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export interface CategoryBrowserProps {
  categoryId: string;
}

export function CategoryBrowserSkeleton() {
  return (
    <div
      className="shop-container py-5 md:py-8"
      role="status"
      aria-live="polite"
      aria-label="正在加载分类"
    >
      <div className="flex items-center gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-3 w-3" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="mt-4 space-y-3">
        <Skeleton className="h-8 w-40" />
        <div className="flex gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} radius="full" className="h-10 w-24 shrink-0" />
          ))}
        </div>
      </div>
      <div className="mt-5 grid gap-5 min-[992px]:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]">
        <div className="hidden space-y-3 rounded-2xl border border-ink-200/70 bg-surface p-5 shadow-xs min-[992px]:block">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-full" />
        </div>
        <div className="min-w-0 space-y-4">
          <Skeleton className="h-14 w-full" radius="xl" />
          <ProductGridSkeleton count={8} className={GRID_CLASS} />
        </div>
      </div>
    </div>
  );
}

/**
 * 类目商品浏览页：
 * - 一级类目横向导航 + 侧边子类目树 + 面包屑；
 * - 品牌、价格区间、属性筛选（同属性 OR、不同属性 AND）与排序、分页全部同步 URL；
 * - 移动端筛选面板可折叠；商品网格复用 foundation ProductCard。
 */
export function CategoryBrowser({ categoryId }: CategoryBrowserProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const urlQuery = useMemo(
    () => parseCategoryListQuery(new URLSearchParams(searchKey)),
    [searchKey],
  );

  const [listQuery, setListQuery] = useState<CategoryListQuery>(() => urlQuery);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const gridTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setListQuery(urlQuery);
  }, [urlQuery]);

  const numericCategoryId = parseCategoryId(categoryId);

  const treeQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => apiCall(portalClient.GET('/api/portal/categories/tree')),
    staleTime: 5 * 60_000,
  });

  const categoryPath = useMemo(() => {
    if (numericCategoryId === null || !treeQuery.data) return null;
    return findCategoryPath(treeQuery.data, numericCategoryId);
  }, [numericCategoryId, treeQuery.data]);

  const brandsQuery = useQuery({
    queryKey: ['brands'],
    queryFn: () => apiCall(portalClient.GET('/api/portal/brands')),
    staleTime: 5 * 60_000,
  });

  const attributesQuery = useQuery({
    queryKey: ['category-attributes', numericCategoryId],
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/categories/{id}/attributes', {
          params: { path: { id: numericCategoryId as number } },
        }),
      ),
    enabled: numericCategoryId !== null && Boolean(categoryPath),
    staleTime: 5 * 60_000,
  });

  const attrsParam = useMemo(() => serializeAttrsParam(listQuery.attrs), [listQuery.attrs]);

  const productQueryParams = useMemo(
    () => ({
      categoryId: numericCategoryId as number,
      brandId: listQuery.brandId ?? undefined,
      minPrice: listQuery.minPrice ?? undefined,
      maxPrice: listQuery.maxPrice ?? undefined,
      attrs: attrsParam ?? undefined,
      sort: listQuery.sort,
      page: listQuery.page,
      size: listQuery.size,
    }),
    [numericCategoryId, listQuery, attrsParam],
  );

  const productsQuery = useQuery({
    queryKey: queryKeys.products({ ...productQueryParams, scope: 'category' }),
    queryFn: () =>
      apiCall(portalClient.GET('/api/portal/products', { params: { query: productQueryParams } })),
    enabled: Boolean(categoryPath) && numericCategoryId !== null,
    placeholderData: keepPreviousData,
  });

  const buildCategoryUrl = useCallback(
    (next: CategoryListQuery) => {
      const params = new URLSearchParams();
      if (next.brandId !== null) params.set('brand', String(next.brandId));
      if (next.minPrice) params.set('minPrice', next.minPrice);
      if (next.maxPrice) params.set('maxPrice', next.maxPrice);
      const serializedAttrs = serializeAttrsParam(next.attrs);
      if (serializedAttrs) params.set('attrs', serializedAttrs);
      if (next.sort !== 'default') params.set('sort', next.sort);
      if (next.page > 1) params.set('page', String(next.page));
      if (next.size !== DEFAULT_PAGE_SIZE) params.set('size', String(next.size));
      const qs = params.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [pathname],
  );

  const applyQuery = useCallback(
    (next: CategoryListQuery, options?: { scrollToGrid?: boolean }) => {
      setListQuery(next);
      router.replace(buildCategoryUrl(next), { scroll: false });
      if (options?.scrollToGrid) {
        window.requestAnimationFrame(() => {
          gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    [buildCategoryUrl, router],
  );

  // 页码越界（如筛选后总页数减少）自动回落到最后一页
  useEffect(() => {
    if (!productsQuery.data || productsQuery.isPlaceholderData) return;
    const maxPage = Math.max(1, Math.ceil(productsQuery.data.total / listQuery.size));
    if (listQuery.page > maxPage) {
      applyQuery({ ...listQuery, page: maxPage });
    }
  }, [productsQuery.data, productsQuery.isPlaceholderData, listQuery, applyQuery]);

  const handleBrandChange = useCallback(
    (brandId: number | null) => {
      applyQuery({ ...listQuery, brandId, page: 1 });
    },
    [applyQuery, listQuery],
  );

  const handleToggleAttr = useCallback(
    (attrId: number, value: string) => {
      const current = listQuery.attrs[attrId] ?? [];
      const nextValues = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      const nextAttrs: Record<number, string[]> = { ...listQuery.attrs };
      if (nextValues.length > 0) nextAttrs[attrId] = nextValues;
      else delete nextAttrs[attrId];
      applyQuery({ ...listQuery, attrs: nextAttrs, page: 1 });
    },
    [applyQuery, listQuery],
  );

  const handleClearAttr = useCallback(
    (attrId: number) => {
      const nextAttrs: Record<number, string[]> = { ...listQuery.attrs };
      delete nextAttrs[attrId];
      applyQuery({ ...listQuery, attrs: nextAttrs, page: 1 });
    },
    [applyQuery, listQuery],
  );

  const handlePriceChange = useCallback(
    (minPrice: string | null, maxPrice: string | null) => {
      applyQuery({ ...listQuery, minPrice, maxPrice, page: 1 });
    },
    [applyQuery, listQuery],
  );

  const handleSortChange = useCallback(
    (sort: ProductSort) => {
      applyQuery({ ...listQuery, sort, page: 1 });
    },
    [applyQuery, listQuery],
  );

  const handleResetFilters = useCallback(() => {
    applyQuery({ ...listQuery, brandId: null, minPrice: null, maxPrice: null, attrs: {}, page: 1 });
  }, [applyQuery, listQuery]);

  const handlePageChange = useCallback(
    (nextPage: number, nextSize?: number) => {
      const size =
        nextSize !== undefined && (PAGE_SIZES as readonly number[]).includes(nextSize)
          ? nextSize
          : listQuery.size;
      const page = size !== listQuery.size ? 1 : nextPage;
      applyQuery({ ...listQuery, page, size }, { scrollToGrid: true });
    },
    [applyQuery, listQuery],
  );

  if (treeQuery.isPending) {
    return <CategoryBrowserSkeleton />;
  }

  if (treeQuery.isError) {
    return (
      <div className="shop-container py-8 md:py-12">
        <CatalogErrorState
          title="分类加载失败"
          message={getErrorMessage(treeQuery.error)}
          onRetry={() => void treeQuery.refetch()}
          retrying={treeQuery.isFetching}
        />
      </div>
    );
  }

  const categories = treeQuery.data ?? [];

  if (!numericCategoryId || !categoryPath) {
    return (
      <div className="shop-container py-5 pb-12 md:py-8 md:pb-16">
        <nav aria-label="面包屑" className="mb-4">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500 sm:text-sm">
            <li>
              <Link href="/" className="transition-colors hover:text-brand-600">
                首页
              </Link>
            </li>
            <li aria-hidden="true" className="text-ink-300">
              /
            </li>
            <li aria-current="page" className="font-medium text-ink-800">
              商品分类
            </li>
          </ol>
        </nav>

        <div className="space-y-3">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">商品分类</h1>
          <TopCategoryNav categories={categories} activeTopId={null} />
        </div>

        <div className="mt-5 rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <Empty
            icon="grid"
            title="类目不存在或已下架"
            description="该分类可能已调整，去看看其他分类或浏览全部商品吧"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Link
                  href="/"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  <Icon name="home" size={16} />
                  返回首页
                </Link>
                <Link
                  href="/search"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-300 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  <Icon name="search" size={16} />
                  逛逛全部商品
                </Link>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  const node = categoryPath[categoryPath.length - 1]!;
  const topCategory = categoryPath[0]!;
  const rawBrands = brandsQuery.data ?? [];
  const rawAttributes = attributesQuery.data ?? [];
  const activeFilterCount = countActiveFilters(listQuery);
  const products = productsQuery.data?.list ?? [];
  const total = productsQuery.data?.total ?? 0;

  const mobileNavItems = flattenDescendants(topCategory);

  const activeChips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (listQuery.brandId !== null) {
    const brandName =
      rawBrands.find((brand) => brand.id === listQuery.brandId)?.name ??
      `品牌 #${listQuery.brandId}`;
    activeChips.push({
      key: 'brand',
      label: `品牌：${brandName}`,
      onRemove: () => handleBrandChange(null),
    });
  }
  for (const attrId of Object.keys(listQuery.attrs)
    .map(Number)
    .sort((a, b) => a - b)) {
    const attrName = rawAttributes.find((attr) => attr.id === attrId)?.name ?? `属性 ${attrId}`;
    for (const value of listQuery.attrs[attrId] ?? []) {
      activeChips.push({
        key: `attr-${attrId}-${value}`,
        label: `${attrName}：${value}`,
        onRemove: () => handleToggleAttr(attrId, value),
      });
    }
  }
  if (listQuery.minPrice || listQuery.maxPrice) {
    activeChips.push({
      key: 'price',
      label: `价格：${formatPriceRangeLabel(listQuery.minPrice, listQuery.maxPrice)}`,
      onRemove: () => handlePriceChange(null, null),
    });
  }

  const filterControls = (
    <FilterControls
      brands={rawBrands}
      brandsLoading={brandsQuery.isPending}
      brandsError={brandsQuery.isError ? getErrorMessage(brandsQuery.error) : null}
      onRetryBrands={() => void brandsQuery.refetch()}
      brandsFetching={brandsQuery.isFetching}
      attributes={rawAttributes}
      attrsLoading={attributesQuery.isPending}
      attrsError={attributesQuery.isError ? getErrorMessage(attributesQuery.error) : null}
      onRetryAttrs={() => void attributesQuery.refetch()}
      attrsFetching={attributesQuery.isFetching}
      selectedBrandId={listQuery.brandId}
      onBrandChange={handleBrandChange}
      selectedAttrs={listQuery.attrs}
      onToggleAttr={handleToggleAttr}
      onClearAttr={handleClearAttr}
      minPrice={listQuery.minPrice}
      maxPrice={listQuery.maxPrice}
      onPriceChange={handlePriceChange}
      hasActiveFilters={activeFilterCount > 0}
      onResetAll={handleResetFilters}
    />
  );

  return (
    <div className="shop-container py-5 pb-12 md:py-8 md:pb-16">
      {/* 面包屑：首页 / 一级 / (二级) / 当前 */}
      <nav aria-label="面包屑" className="mb-4">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500 sm:text-sm">
          <li>
            <Link href="/" className="transition-colors hover:text-brand-600">
              首页
            </Link>
          </li>
          {categoryPath.map((item, index) => {
            const isLast = index === categoryPath.length - 1;
            return (
              <li key={item.id} className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden="true" className="text-ink-300">
                  /
                </span>
                {isLast ? (
                  <span aria-current="page" className="truncate font-medium text-ink-800">
                    {item.name}
                  </span>
                ) : (
                  <Link
                    href={`/category/${item.id}`}
                    className="transition-colors hover:text-brand-600"
                  >
                    {item.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <header className="space-y-3">
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            {node.name}
          </h1>
          {productsQuery.data && !productsQuery.isPlaceholderData ? (
            <span className="pb-0.5 text-sm text-ink-500">
              共{' '}
              <span className="font-semibold text-ink-900 tabular-nums">
                {total.toLocaleString('zh-CN')}
              </span>{' '}
              件商品
            </span>
          ) : null}
        </div>

        <TopCategoryNav categories={categories} activeTopId={topCategory.id} />

        {mobileNavItems.length > 0 ? (
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 min-[992px]:hidden">
            <Link
              href={`/category/${topCategory.id}`}
              aria-current={node.id === topCategory.id ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs transition-colors',
                node.id === topCategory.id
                  ? 'border-brand-500 bg-brand-50 font-medium text-brand-700'
                  : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-600',
              )}
            >
              全部
            </Link>
            {mobileNavItems.map((item) => {
              const parent =
                item.parentId !== topCategory.id
                  ? topCategory.children?.find((child) => child.id === item.parentId)
                  : null;
              return (
                <Link
                  key={item.id}
                  href={`/category/${item.id}`}
                  aria-current={node.id === item.id ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs transition-colors',
                    node.id === item.id
                      ? 'border-brand-500 bg-brand-50 font-medium text-brand-700'
                      : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-600',
                  )}
                >
                  {parent ? (
                    <span className="mr-1 text-[10px] text-ink-400">{parent.name} ·</span>
                  ) : null}
                  {item.name}
                </Link>
              );
            })}
          </div>
        ) : null}
      </header>

      <div className="mt-5 grid gap-5 min-[992px]:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]">
        {/* 侧边栏：子类目 + 筛选（桌面端） */}
        <aside className="hidden min-[992px]:block">
          <Card
            padding="md"
            className="no-scrollbar sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto"
          >
            <CategorySubnav top={topCategory} path={categoryPath} />
            {filterControls}
          </Card>
        </aside>

        <div className="min-w-0 space-y-4">
          {/* 移动端筛选开关 + 排序 */}
          <div className="flex items-center gap-2 rounded-2xl border border-ink-200/70 bg-surface p-2 shadow-xs min-[992px]:hidden">
            <Button
              variant={mobileFilterOpen || activeFilterCount > 0 ? 'secondary' : 'outline'}
              size="md"
              className="shrink-0"
              leftIcon={<Icon name="filter" size={15} />}
              rightIcon={<Icon name={mobileFilterOpen ? 'chevron-up' : 'chevron-down'} size={15} />}
              aria-expanded={mobileFilterOpen}
              aria-controls="category-mobile-filter"
              onClick={() => setMobileFilterOpen((prev) => !prev)}
            >
              筛选
              {activeFilterCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              ) : null}
            </Button>
            <div className="min-w-0 flex-1 overflow-x-auto no-scrollbar">
              <SortPills sort={listQuery.sort} onChange={handleSortChange} />
            </div>
          </div>

          {mobileFilterOpen ? (
            <Card
              id="category-mobile-filter"
              padding="md"
              className="animate-fade-in min-[992px]:hidden"
            >
              {filterControls}
            </Card>
          ) : null}

          {/* 桌面端排序条 */}
          <div className="hidden items-center justify-between gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-2.5 shadow-xs min-[992px]:flex">
            <div className="flex items-center gap-2 text-xs text-ink-500">
              <Icon name="list" size={15} className="text-ink-400" />
              {productsQuery.data && !productsQuery.isPlaceholderData ? (
                <span>
                  共{' '}
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {total.toLocaleString('zh-CN')}
                  </span>{' '}
                  件商品
                </span>
              ) : (
                <span>加载中…</span>
              )}
              {productsQuery.isFetching && productsQuery.data ? (
                <Spinner size="xs" className="text-brand-500" />
              ) : null}
            </div>
            <SortPills sort={listQuery.sort} onChange={handleSortChange} />
          </div>

          {/* 已选筛选条件 */}
          {activeChips.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-500">已选条件：</span>
              {activeChips.map((chip) => (
                <Tag key={chip.key} tone="brand" variant="soft" closable onClose={chip.onRemove}>
                  {chip.label}
                </Tag>
              ))}
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-lg px-2 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                清除全部
              </button>
            </div>
          ) : null}

          {/* 商品列表 */}
          <div ref={gridTopRef} className="scroll-mt-24">
            {productsQuery.isPending ? (
              <ProductGridSkeleton count={8} className={GRID_CLASS} />
            ) : productsQuery.isError ? (
              <CatalogErrorState
                title="商品加载失败"
                message={getErrorMessage(productsQuery.error)}
                onRetry={() => void productsQuery.refetch()}
                retrying={productsQuery.isFetching}
              />
            ) : products.length === 0 ? (
              <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
                <Empty
                  icon="search"
                  title="没有找到符合条件的商品"
                  description={
                    activeFilterCount > 0
                      ? '试试调整或清除筛选条件，看看更多商品'
                      : '该分类下暂时还没有商品，去其他分类逛逛吧'
                  }
                  action={
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {activeFilterCount > 0 ? (
                        <Button
                          variant="primary"
                          size="md"
                          leftIcon={<Icon name="rotate-ccw" size={15} />}
                          onClick={handleResetFilters}
                        >
                          清除筛选
                        </Button>
                      ) : null}
                      <Link
                        href="/search"
                        className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-300 bg-surface px-4 text-sm font-medium text-ink-700 transition-colors hover:border-ink-400 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        <Icon name="grid" size={16} />
                        逛逛全部商品
                      </Link>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className={cn('transition-opacity', productsQuery.isFetching && 'opacity-60')}>
                <ProductGrid products={products} priorityCount={4} className={GRID_CLASS} />
              </div>
            )}
          </div>

          {/* 分页 */}
          {productsQuery.data && !productsQuery.isPlaceholderData && total > 0 ? (
            <div className="pt-1">
              <Pagination
                page={listQuery.page}
                pageSize={listQuery.size}
                total={total}
                showSizeChanger
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                onChange={handlePageChange}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default CategoryBrowser;
