import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Icon,
  Input,
  SearchInput,
  Skeleton,
  Tag,
  cn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';

type AdminProductItemDto = components['schemas']['AdminProductItemDto'];
type AdminProductDetailDto = components['schemas']['AdminProductDetailDto'];
type AdminSkuDto = components['schemas']['AdminSkuDto'];
type PageAdminProductItemDto = components['schemas']['PageAdminProductItemDto'];

export interface ActivityItemDraft {
  key: string;
  productId: number;
  productName: string;
  skuId: number;
  skuName: string;
  skuCode: string;
  originalPrice: string;
  activityPrice: string;
  activityStock: string;
  limitPerUser: string;
  sort: string;
  soldCount: number;
  lockedCount: number;
}

export interface ActivityItemFieldErrors {
  activityPrice?: string;
  activityStock?: string;
  limitPerUser?: string;
  sort?: string;
}

export type ActivityItemErrorsMap = Record<string, ActivityItemFieldErrors>;

export interface ActivityItemsEditorProps {
  items: ActivityItemDraft[];
  onChange: (items: ActivityItemDraft[]) => void;
  errors: ActivityItemErrorsMap;
  /** 商品项级别的错误（如未添加任何商品） */
  error?: string;
}

let itemKeySequence = 0;
function nextItemKey(): string {
  itemKeySequence += 1;
  return `activity-item-${Date.now()}-${itemKeySequence}`;
}

/**
 * 活动商品项编辑器：
 * 搜索商品（GET /admin/products）→ 展开 SKU（GET /admin/products/{id}）→ 添加到活动商品表，
 * 逐行编辑活动价 / 活动库存 / 每人限购 / 排序。
 */
export function ActivityItemsEditor({ items, onChange, errors, error }: ActivityItemsEditorProps) {
  const [searchInput, setSearchInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  const productsQuery = useQuery({
    queryKey: ['admin', 'activities', 'product-options', keyword],
    queryFn: () =>
      apiCall<PageAdminProductItemDto>(
        adminClient.GET('/api/admin/products', {
          params: {
            query: {
              keyword: keyword || undefined,
              page: 1,
              size: 8,
            },
          },
        }),
      ),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'activities', 'product-detail', selectedProductId],
    queryFn: () =>
      apiCall<AdminProductDetailDto>(
        adminClient.GET('/api/admin/products/{id}', {
          params: { path: { id: selectedProductId as number } },
        }),
      ),
    enabled: selectedProductId !== null,
    staleTime: 30_000,
  });

  const addedSkuIds = useMemo(() => new Set(items.map((item) => item.skuId)), [items]);

  const handleSearch = () => {
    const next = searchInput.trim();
    if (next === keyword) {
      void productsQuery.refetch();
    } else {
      setKeyword(next);
      setSelectedProductId(null);
    }
  };

  const handleAddSku = (product: AdminProductItemDto, sku: AdminSkuDto) => {
    if (addedSkuIds.has(sku.id)) return;
    const draft: ActivityItemDraft = {
      key: nextItemKey(),
      productId: product.id,
      productName: product.name,
      skuId: sku.id,
      skuName: sku.name,
      skuCode: sku.skuCode,
      originalPrice: sku.price,
      activityPrice: '',
      activityStock: '0',
      limitPerUser: '0',
      sort: String(items.length + 1),
      soldCount: 0,
      lockedCount: 0,
    };
    onChange([...items, draft]);
  };

  const updateItem = (key: string, patch: Partial<ActivityItemDraft>) => {
    onChange(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeItem = (key: string) => {
    onChange(items.filter((item) => item.key !== key));
  };

  return (
    <div className="space-y-4">
      {/* 商品搜索与选择 */}
      <div className="rounded-xl border border-ink-200 bg-surface">
        <div className="space-y-2.5 border-b border-ink-100 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={searchInput}
              onChange={setSearchInput}
              onSearch={handleSearch}
              onClear={() => {
                setSearchInput('');
                if (keyword) {
                  setKeyword('');
                  setSelectedProductId(null);
                }
              }}
              placeholder="输入商品名称或编号搜索，留空展示最近商品"
              aria-label="搜索活动商品"
              containerClassName="min-w-[220px] flex-1"
            />
            <Button
              variant="outline"
              leftIcon={<Icon name="search" size={14} />}
              loading={productsQuery.isFetching}
              onClick={handleSearch}
            >
              搜索商品
            </Button>
          </div>
          <p className="text-xs leading-4 text-ink-500">
            点击「选择 SKU」展开商品规格，将需要参与活动的 SKU 添加到下方；活动价必须大于 0 且低于商品原价。
          </p>
        </div>

        <div
          className={cn(
            'p-2.5',
            productsQuery.isFetching && productsQuery.data ? 'opacity-70' : undefined,
          )}
        >
          {productsQuery.isLoading ? (
            <div className="space-y-3 p-1">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10" radius="lg" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                  <Skeleton className="h-8 w-24" radius="lg" />
                </div>
              ))}
            </div>
          ) : productsQuery.isError ? (
            <div className="flex flex-col items-start gap-2 rounded-lg border border-danger-200 bg-danger-50 p-3">
              <p className="text-xs leading-5 text-danger-700">
                {getErrorMessage(productsQuery.error, '无法加载商品列表，请稍后重试')}
              </p>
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
            <p className="px-2 py-6 text-center text-xs text-ink-500">
              未找到匹配的商品，换个关键词试试
            </p>
          ) : (
            <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
              {productsQuery.data?.list.map((product) => {
                const selected = selectedProductId === product.id;
                return (
                  <li
                    key={product.id}
                    className={cn(
                      'overflow-hidden rounded-lg border',
                      selected ? 'border-brand-300 bg-brand-50/30' : 'border-ink-200/80 bg-surface',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-3 p-2">
                      <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-ink-100 bg-ink-50">
                        {product.mainImage ? (
                          <img
                            src={product.mainImage}
                            alt={product.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-ink-400">
                            <Icon name="package" size={17} />
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink-900" title={product.name}>
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-500">
                          {product.productNo} · {formatMoney(product.priceMin)}
                          {product.priceMax !== product.priceMin
                            ? ` ~ ${formatMoney(product.priceMax)}`
                            : ''}
                        </p>
                      </div>
                      <Tag
                        tone={product.status === 1 ? 'success' : 'neutral'}
                        variant="soft"
                        size="sm"
                      >
                        {product.status === 1 ? '在售' : '已下架'}
                      </Tag>
                      <Button
                        size="sm"
                        variant={selected ? 'secondary' : 'outline'}
                        rightIcon={
                          <Icon name={selected ? 'chevron-up' : 'chevron-down'} size={13} />
                        }
                        onClick={() =>
                          setSelectedProductId((prev) => (prev === product.id ? null : product.id))
                        }
                      >
                        {selected ? '收起 SKU' : '选择 SKU'}
                      </Button>
                    </div>

                    {selected ? (
                      <div className="border-t border-ink-200/70 bg-surface-muted/40 p-2.5">
                        {product.status !== 1 ? (
                          <p className="mb-2 rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-1.5 text-xs text-warning-700">
                            该商品当前已下架，其 SKU 无法加入活动。
                          </p>
                        ) : null}

                        {detailQuery.isLoading ? (
                          <div className="space-y-2">
                            {Array.from({ length: 2 }).map((_, index) => (
                              <Skeleton key={index} className="h-10 w-full" radius="lg" />
                            ))}
                          </div>
                        ) : detailQuery.isError ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger-200 bg-danger-50 px-2.5 py-2">
                            <span className="text-xs text-danger-700">
                              {getErrorMessage(detailQuery.error, '加载商品 SKU 失败')}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              loading={detailQuery.isFetching}
                              onClick={() => void detailQuery.refetch()}
                            >
                              重试
                            </Button>
                          </div>
                        ) : (detailQuery.data?.skus.length ?? 0) === 0 ? (
                          <p className="px-1 py-2 text-xs text-ink-500">该商品暂无可售 SKU</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detailQuery.data?.skus.map((sku) => {
                              const added = addedSkuIds.has(sku.id);
                              const onSale = product.status === 1 && sku.status === 1;
                              return (
                                <li
                                  key={sku.id}
                                  className="flex flex-wrap items-center gap-2.5 rounded-lg border border-ink-200/70 bg-surface px-2.5 py-2"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-ink-900">
                                      {sku.name || sku.skuCode}
                                    </p>
                                    <p className="mt-0.5 truncate text-xs text-ink-500">
                                      {sku.skuCode} · 售价 {formatMoney(sku.price)} · 可用库存{' '}
                                      {sku.stockAvailable}
                                    </p>
                                  </div>
                                  {!onSale ? (
                                    <Tag tone="neutral" variant="soft" size="sm">
                                      {sku.status !== 1 ? 'SKU 已禁用' : '商品已下架'}
                                    </Tag>
                                  ) : null}
                                  <Button
                                    size="sm"
                                    variant={added ? 'ghost' : 'secondary'}
                                    disabled={added || !onSale}
                                    leftIcon={<Icon name={added ? 'check' : 'plus'} size={13} />}
                                    onClick={() => handleAddSku(product, sku)}
                                  >
                                    {added ? '已添加' : '添加'}
                                  </Button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* 已选活动商品 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-ink-800">
            活动商品（{items.length}）
            <span className="ml-1.5 font-normal text-ink-400">
              活动库存 / 限购为 0 表示不限
            </span>
          </h4>
          {items.some((item) => item.soldCount + item.lockedCount > 0) ? (
            <span className="text-[11px] text-ink-400">已有销售或锁定记录的商品不可移除</span>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="text-xs leading-4 text-danger-600">
            {error}
          </p>
        ) : null}

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-300 bg-ink-50/40 px-4 py-8 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-100 text-ink-400">
              <Icon name="shopping-cart" size={20} />
            </span>
            <p className="mt-2.5 text-sm font-medium text-ink-700">还没有活动商品</p>
            <p className="mt-1 text-xs text-ink-500">
              请在上方搜索商品并选择 SKU 添加，单品活动至少需要 1 个活动商品
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-200 bg-surface">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead className="bg-ink-50 text-xs font-medium text-ink-500">
                <tr>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5">
                    商品 / SKU
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5 text-right">
                    原价
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5">
                    活动价 <span className="text-danger-500">*</span>
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5">
                    活动库存
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5">
                    每人限购
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5">
                    排序
                  </th>
                  <th scope="col" className="border-b border-ink-200 px-3 py-2.5 text-right">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const itemErrors = errors[item.key] ?? {};
                  const lockedTotal = item.soldCount + item.lockedCount;
                  return (
                    <tr key={item.key} className="border-b border-ink-100 last:border-0">
                      <td className="px-3 py-3 align-top">
                        <p
                          className="max-w-[220px] truncate text-sm font-medium text-ink-900"
                          title={`${item.productName} · ${item.skuName}`}
                        >
                          {item.productName}
                          {item.skuName ? ` · ${item.skuName}` : ''}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-ink-400">
                          {item.skuCode}
                        </p>
                        {lockedTotal > 0 ? (
                          <p className="mt-1 text-[11px] text-warning-600">
                            已售 {item.soldCount} · 锁定 {item.lockedCount}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right align-top text-sm whitespace-nowrap text-ink-700">
                        {formatMoney(item.originalPrice)}
                      </td>
                      <td className="w-[124px] px-3 py-3 align-top">
                        <Input
                          size="sm"
                          value={item.activityPrice}
                          inputMode="decimal"
                          invalid={Boolean(itemErrors.activityPrice)}
                          placeholder={`低于 ${item.originalPrice}`}
                          aria-label={`${item.productName} ${item.skuName} 活动价`}
                          onChange={(event) =>
                            updateItem(item.key, { activityPrice: event.target.value })
                          }
                        />
                        {itemErrors.activityPrice ? (
                          <p className="mt-1 text-[11px] leading-4 text-danger-600">
                            {itemErrors.activityPrice}
                          </p>
                        ) : null}
                      </td>
                      <td className="w-[108px] px-3 py-3 align-top">
                        <Input
                          size="sm"
                          value={item.activityStock}
                          inputMode="numeric"
                          invalid={Boolean(itemErrors.activityStock)}
                          aria-label={`${item.productName} ${item.skuName} 活动库存`}
                          onChange={(event) =>
                            updateItem(item.key, { activityStock: event.target.value })
                          }
                        />
                        {itemErrors.activityStock ? (
                          <p className="mt-1 text-[11px] leading-4 text-danger-600">
                            {itemErrors.activityStock}
                          </p>
                        ) : null}
                      </td>
                      <td className="w-[100px] px-3 py-3 align-top">
                        <Input
                          size="sm"
                          value={item.limitPerUser}
                          inputMode="numeric"
                          invalid={Boolean(itemErrors.limitPerUser)}
                          aria-label={`${item.productName} ${item.skuName} 每人限购`}
                          onChange={(event) =>
                            updateItem(item.key, { limitPerUser: event.target.value })
                          }
                        />
                        {itemErrors.limitPerUser ? (
                          <p className="mt-1 text-[11px] leading-4 text-danger-600">
                            {itemErrors.limitPerUser}
                          </p>
                        ) : null}
                      </td>
                      <td className="w-[88px] px-3 py-3 align-top">
                        <Input
                          size="sm"
                          value={item.sort}
                          inputMode="numeric"
                          invalid={Boolean(itemErrors.sort)}
                          aria-label={`${item.productName} ${item.skuName} 排序`}
                          onChange={(event) => updateItem(item.key, { sort: event.target.value })}
                        />
                        {itemErrors.sort ? (
                          <p className="mt-1 text-[11px] leading-4 text-danger-600">
                            {itemErrors.sort}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right align-top">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger-600 hover:bg-danger-50"
                          disabled={lockedTotal > 0}
                          title={
                            lockedTotal > 0
                              ? '该商品已有销售或锁定记录，无法移除'
                              : '移除活动商品'
                          }
                          leftIcon={<Icon name="trash" size={13} />}
                          onClick={() => removeItem(item.key)}
                        >
                          移除
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ActivityItemsEditor;
