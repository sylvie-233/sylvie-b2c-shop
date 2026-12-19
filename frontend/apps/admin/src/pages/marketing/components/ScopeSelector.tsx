import { useEffect, useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Checkbox,
  Empty,
  Icon,
  SearchInput,
  Skeleton,
  Tag,
  cn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorAlert } from './shared';

type AdminCategoryNodeDto = components['schemas']['AdminCategoryNodeDto'];
type AdminProductDetailDto = components['schemas']['AdminProductDetailDto'];
type PageAdminProductItemDto = components['schemas']['PageAdminProductItemDto'];

export interface ScopeSelectorProps {
  scopeType: 0 | 1 | 2;
  value: number[];
  onChange: (ids: number[]) => void;
  error?: string;
}

function flattenCategories(
  nodes: AdminCategoryNodeDto[],
  map: Map<number, AdminCategoryNodeDto> = new Map(),
): Map<number, AdminCategoryNodeDto> {
  for (const node of nodes) {
    map.set(node.id, node);
    flattenCategories(node.children, map);
  }
  return map;
}

function CategoryTreeNodes({
  nodes,
  selected,
  onToggle,
}: {
  nodes: AdminCategoryNodeDto[];
  selected: Set<number>;
  onToggle: (id: number) => void;
}) {
  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => (
        <li key={node.id}>
          <Checkbox
            checked={selected.has(node.id)}
            onChange={() => onToggle(node.id)}
            className="w-full rounded-lg px-2 py-1.5 hover:bg-ink-50"
            label={
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm text-ink-800">{node.name}</span>
                <span className="rounded bg-ink-100 px-1 font-mono text-[11px] text-ink-500">
                  #{node.id}
                </span>
                {node.level < 3 ? (
                  <span className="text-[11px] text-ink-400">{node.level} 级类目</span>
                ) : null}
              </span>
            }
          />
          {node.children.length > 0 ? (
            <div className="ml-4 border-l border-ink-200 pl-2">
              <CategoryTreeNodes nodes={node.children} selected={selected} onToggle={onToggle} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * 优惠券适用范围选择器：
 * - scopeType=1：类目树多选（GET /api/admin/categories/tree）
 * - scopeType=2：商品搜索多选（GET /api/admin/products + 详情补全已选名称）
 */
export function ScopeSelector({ scopeType, value, onChange, error }: ScopeSelectorProps) {
  const selectedSet = useMemo(() => new Set(value), [value]);

  const toggleId = (id: number) => {
    if (selectedSet.has(id)) {
      onChange(value.filter((item) => item !== id));
    } else {
      onChange([...value, id]);
    }
  };

  /* ------------------------------ 类目树多选 ------------------------------ */
  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'tree', 'coupon-scope'],
    queryFn: () =>
      apiCall<AdminCategoryNodeDto[]>(adminClient.GET('/api/admin/categories/tree')),
    enabled: scopeType === 1,
    staleTime: 60_000,
  });

  const categoryMap = useMemo(
    () => flattenCategories(categoriesQuery.data ?? []),
    [categoriesQuery.data],
  );

  /* ------------------------------ 商品搜索多选 ------------------------------ */
  const [searchInput, setSearchInput] = useState('');
  const [searchKeyword, setSearchKeyword] = useState('');

  const productsQuery = useQuery({
    queryKey: ['admin', 'coupons', 'product-options', searchKeyword],
    queryFn: () =>
      apiCall<PageAdminProductItemDto>(
        adminClient.GET('/api/admin/products', {
          params: {
            query: {
              keyword: searchKeyword || undefined,
              page: 1,
              size: 10,
            },
          },
        }),
      ),
    enabled: scopeType === 2,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const [knownProducts, setKnownProducts] = useState<
    Record<number, { name: string; image: string }>
  >({});
  const [resolvedNames, setResolvedNames] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!productsQuery.data) return;
    setKnownProducts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const product of productsQuery.data.list) {
        const existing = next[product.id];
        if (!existing || existing.name !== product.name) {
          next[product.id] = { name: product.name, image: product.mainImage };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [productsQuery.data]);

  const unknownIds = useMemo(() => {
    if (scopeType !== 2) return [];
    return value
      .filter((id) => !knownProducts[id] && !resolvedNames[id])
      .sort((a, b) => a - b);
  }, [scopeType, value, knownProducts, resolvedNames]);

  const resolveQuery = useQuery({
    queryKey: ['admin', 'coupons', 'product-names', unknownIds.join(',')],
    queryFn: async (): Promise<Record<number, string>> => {
      const entries = await Promise.all(
        unknownIds.map(async (id) => {
          try {
            const product = await apiCall<AdminProductDetailDto>(
              adminClient.GET('/api/admin/products/{id}', { params: { path: { id } } }),
            );
            return [id, product.name] as const;
          } catch {
            return [id, `商品 #${id}`] as const;
          }
        }),
      );
      return Object.fromEntries(entries) as Record<number, string>;
    },
    enabled: scopeType === 2 && unknownIds.length > 0,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!resolveQuery.data) return;
    setResolvedNames((prev) => ({ ...prev, ...resolveQuery.data }));
  }, [resolveQuery.data]);

  const handleProductSearch = () => {
    const next = searchInput.trim();
    if (next === searchKeyword) {
      void productsQuery.refetch();
    } else {
      setSearchKeyword(next);
    }
  };

  const labelFor = (id: number): string => {
    if (scopeType === 1) return categoryMap.get(id)?.name ?? `类目 #${id}`;
    return knownProducts[id]?.name ?? resolvedNames[id] ?? `商品 #${id}`;
  };

  return (
    <div className="space-y-3">
      {scopeType === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-ink-300 bg-surface px-3.5 py-3 text-sm text-ink-500">
          <Icon name="info" size={16} className="shrink-0 text-ink-400" />
          全场通用，不限制类目与商品。
        </div>
      ) : null}

      {scopeType === 1 ? (
        <div className="space-y-2">
          {categoriesQuery.isLoading ? (
            <div className="space-y-2.5 rounded-xl border border-ink-200 bg-surface p-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton
                  key={index}
                  className={cn('h-5', index % 2 === 0 ? 'w-2/5' : 'ml-5 w-1/3')}
                />
              ))}
            </div>
          ) : categoriesQuery.isError ? (
            <div className="space-y-2 rounded-xl border border-danger-200 bg-danger-50 p-3">
              <FormErrorAlert
                message={getErrorMessage(categoriesQuery.error, '无法加载类目树，请稍后重试')}
              />
              <Button
                variant="outline"
                size="sm"
                loading={categoriesQuery.isFetching}
                leftIcon={<Icon name="refresh" size={13} />}
                onClick={() => void categoriesQuery.refetch()}
              >
                重新加载类目
              </Button>
            </div>
          ) : categoryMap.size === 0 ? (
            <div className="rounded-xl border border-dashed border-ink-300 bg-surface">
              <Empty
                size="sm"
                icon="folder"
                title="暂无类目数据"
                description="请先在商品管理中创建类目后再设置指定类目范围"
              />
            </div>
          ) : (
            <>
              <div className="max-h-64 overflow-y-auto rounded-xl border border-ink-200 bg-surface p-2">
                <CategoryTreeNodes
                  nodes={categoriesQuery.data ?? []}
                  selected={selectedSet}
                  onToggle={toggleId}
                />
              </div>
              <p className="text-xs leading-4 text-ink-500">
                优惠仅对订单行所属类目命中已选 ID 时生效，建议勾选末级（3 级）类目；勾选父类目不会自动包含子类目。
              </p>
            </>
          )}
        </div>
      ) : null}

      {scopeType === 2 ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={searchInput}
              onChange={setSearchInput}
              onSearch={handleProductSearch}
              onClear={() => {
                setSearchInput('');
                if (searchKeyword) setSearchKeyword('');
              }}
              placeholder="输入商品名称或编号搜索"
              aria-label="搜索商品"
              containerClassName="min-w-[200px] flex-1"
            />
            <Button
              variant="outline"
              leftIcon={<Icon name="search" size={14} />}
              loading={productsQuery.isFetching}
              onClick={handleProductSearch}
            >
              搜索
            </Button>
          </div>

          <div
            className={cn(
              'rounded-xl border border-ink-200 bg-surface',
              productsQuery.isFetching && productsQuery.data ? 'opacity-70' : undefined,
            )}
          >
            {productsQuery.isLoading ? (
              <div className="space-y-3 p-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9" radius="lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : productsQuery.isError ? (
              <div className="space-y-2 p-3">
                <FormErrorAlert
                  message={getErrorMessage(productsQuery.error, '无法加载商品列表，请稍后重试')}
                />
                <Button
                  variant="outline"
                  size="sm"
                  loading={productsQuery.isFetching}
                  leftIcon={<Icon name="refresh" size={13} />}
                  onClick={() => void productsQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : (productsQuery.data?.list.length ?? 0) === 0 ? (
              <Empty
                size="sm"
                icon="package"
                title="未找到商品"
                description="换个关键词试试，或确认商品已创建"
              />
            ) : (
              <ul className="max-h-60 divide-y divide-ink-100 overflow-y-auto p-1">
                {productsQuery.data?.list.map((product) => {
                  const checked = selectedSet.has(product.id);
                  const image = knownProducts[product.id]?.image || product.mainImage;
                  return (
                    <li key={product.id}>
                      <Checkbox
                        checked={checked}
                        onChange={() => toggleId(product.id)}
                        className="w-full rounded-lg px-2 py-2 hover:bg-ink-50"
                        label={
                          <span className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-ink-100 bg-ink-50">
                              {image ? (
                                <img
                                  src={image}
                                  alt={product.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="flex h-full w-full items-center justify-center text-ink-400">
                                  <Icon name="package" size={16} />
                                </span>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-ink-900">
                                {product.name}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-ink-500">
                                {product.productNo} · {formatMoney(product.priceMin)}
                                {product.priceMax !== product.priceMin
                                  ? ` ~ ${formatMoney(product.priceMax)}`
                                  : ''}
                              </span>
                            </span>
                            <Tag
                              tone={product.status === 1 ? 'success' : 'neutral'}
                              variant="soft"
                              size="sm"
                            >
                              {product.status === 1 ? '在售' : '已下架'}
                            </Tag>
                          </span>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="text-xs leading-4 text-ink-500">
            默认展示最近商品；可输入名称/编号搜索后勾选，已选商品跨搜索保留。
          </p>
        </div>
      ) : null}

      {scopeType !== 0 && value.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-ink-50/70 px-3 py-2">
          <span className="text-xs font-medium text-ink-600">
            已选 {value.length} 项：
          </span>
          {value.map((id) => (
            <Tag
              key={id}
              tone={scopeType === 1 ? 'brand' : 'info'}
              variant="soft"
              size="sm"
              closable
              onClose={() => toggleId(id)}
            >
              {labelFor(id)}
            </Tag>
          ))}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default ScopeSelector;
