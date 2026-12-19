'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime } from '@sylvie/shared';
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Icon,
  Pagination,
  Skeleton,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { ProductCard } from '@/components/product/ProductCard';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ProductCardDto } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { MemberPageHeader, MemberQueryError } from './ui';

const PAGE_SIZE = 12;

async function removeFavoriteRequest(productId: number): Promise<void> {
  await apiCall(
    portalClient.DELETE('/api/portal/member/favorites/{productId}', {
      params: { path: { productId } },
    }),
  );
}

function FavoritesSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-9 w-32" radius="xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="space-y-2.5">
            <div className="rounded-2xl border border-ink-200/70 bg-surface p-3">
              <Skeleton className="aspect-square w-full" radius="xl" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-3 w-2/3" />
              <Skeleton className="mt-3 h-5 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FavoritesView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const parsedPage = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const setPage = useCallback(
    (nextPage: number) => {
      const params = new URLSearchParams();
      if (nextPage > 1) params.set('page', String(nextPage));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router],
  );

  const favoritesQuery = useQuery({
    queryKey: queryKeys.memberFavorites({ page, size: PAGE_SIZE }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/member/favorites', {
          params: { query: { page, size: PAGE_SIZE } },
        }),
      ),
  });

  const favoriteList = favoritesQuery.data?.list ?? [];
  const productIds = useMemo(
    () => favoriteList.map((item) => item.productId),
    [favoriteList],
  );
  const idsParam = productIds.join(',');

  const productsQuery = useQuery({
    queryKey: queryKeys.products({ scope: 'batch', ids: idsParam }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/batch', {
          params: { query: { ids: idsParam } },
        }),
      ),
    enabled: idsParam.length > 0,
  });

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);
  const [batchRemoving, setBatchRemoving] = useState(false);

  // 列表变化时清理已不存在的勾选项
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(favoriteList.map((item) => item.productId));
      const next = new Set<number>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
      }
      if (next.size === prev.size) return prev;
      return next;
    });
  }, [favoriteList]);

  // 当前页超出范围时自动回落
  useEffect(() => {
    if (!favoritesQuery.data) return;
    const total = favoritesQuery.data.total;
    const size = favoritesQuery.data.size || PAGE_SIZE;
    if (total === 0 && page > 1) {
      setPage(1);
      return;
    }
    const lastPage = Math.max(1, Math.ceil(total / size));
    if (page > lastPage) setPage(lastPage);
  }, [favoritesQuery.data, page, setPage]);

  const productMap = useMemo(() => {
    const map = new Map<number, ProductCardDto>();
    for (const product of productsQuery.data ?? []) {
      map.set(product.id, product);
    }
    return map;
  }, [productsQuery.data]);

  const refreshFavorites = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['member', 'favorites'] });
  }, [queryClient]);

  const handleRemoveOne = async (productId: number) => {
    if (removingIds.has(productId) || batchRemoving) return;
    setRemovingIds((prev) => new Set(prev).add(productId));
    try {
      await removeFavoriteRequest(productId);
      setSelectedIds((prev) => {
        if (!prev.has(productId)) return prev;
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
      await refreshFavorites();
      toast.success('已取消收藏');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
    }
  };

  const handleBatchRemove = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || batchRemoving) return;
    setBatchRemoving(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => removeFavoriteRequest(id)));
      const failedIds: number[] = [];
      let successCount = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') successCount += 1;
        else failedIds.push(ids[index]);
      });

      setSelectedIds(new Set(failedIds));
      await refreshFavorites();

      if (successCount > 0) {
        toast.success(`已取消收藏 ${successCount} 件商品`);
      }
      if (failedIds.length > 0) {
        toast.error(`${failedIds.length} 件商品取消失败，请稍后重试`);
        if (successCount === 0) {
          throw new Error('批量取消收藏失败');
        }
      }
    } finally {
      setBatchRemoving(false);
    }
  };

  if (favoritesQuery.isLoading && !favoritesQuery.data) {
    return <FavoritesSkeleton />;
  }

  if (favoritesQuery.isError && !favoritesQuery.data) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="我的收藏" description="收藏心仪好物，随时回来看" />
        <MemberQueryError
          title="收藏列表加载失败"
          message={getErrorMessage(favoritesQuery.error)}
          onRetry={() => void favoritesQuery.refetch()}
          retrying={favoritesQuery.isFetching}
        />
      </div>
    );
  }

  const total = favoritesQuery.data?.total ?? 0;
  const productsLoading = productIds.length > 0 && productsQuery.isLoading && !productsQuery.data;
  const productsError = productIds.length > 0 && productsQuery.isError;

  const allSelected =
    favoriteList.length > 0 && favoriteList.every((item) => selectedIds.has(item.productId));
  const someSelected =
    favoriteList.some((item) => selectedIds.has(item.productId)) && !allSelected;

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(favoriteList.map((item) => item.productId)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const toggleSelect = (productId: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(productId);
      else next.delete(productId);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="我的收藏"
        description="收藏心仪好物，随时回来查看与购买"
        action={
          <Link
            href="/search"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-ink-200 bg-surface px-4 text-sm font-medium text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
          >
            <Icon name="search" size={15} />
            继续逛逛
          </Link>
        }
      />

      {favoritesQuery.isError ? (
        <MemberQueryError
          title="收藏列表刷新失败"
          message={getErrorMessage(favoritesQuery.error)}
          onRetry={() => void favoritesQuery.refetch()}
          retrying={favoritesQuery.isFetching}
        />
      ) : favoriteList.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="heart"
            title="还没有收藏的商品"
            description="看到喜欢的商品点击收藏，方便随时回来看；收藏的商品也会保存在这里。"
            actionLabel="去逛逛"
            actionHref="/search"
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-xs text-ink-500 sm:text-sm">
                共 <strong className="font-semibold text-ink-900">{total}</strong> 件收藏
              </span>
              <Checkbox
                checked={allSelected}
                indeterminate={someSelected}
                disabled={batchRemoving}
                onChange={(event) => toggleSelectAll(event.target.checked)}
                label="全选本页"
                className="text-xs text-ink-600"
              />
              {selectedIds.size > 0 ? (
                <span className="text-xs text-brand-700">
                  已选 <strong className="font-semibold">{selectedIds.size}</strong> 件
                </span>
              ) : null}
            </div>
            {selectedIds.size > 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="text-danger-600 hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700"
                disabled={batchRemoving}
                onClick={() => setBatchConfirmOpen(true)}
                leftIcon={<Icon name="trash" size={13} />}
              >
                取消收藏所选（{selectedIds.size}）
              </Button>
            ) : null}
          </div>

          {productsError ? (
            <MemberQueryError
              title="商品信息加载失败"
              message={getErrorMessage(productsQuery.error)}
              onRetry={() => void productsQuery.refetch()}
              retrying={productsQuery.isFetching}
            />
          ) : productsLoading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {Array.from({ length: Math.min(8, favoriteList.length || 4) }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-ink-200/70 bg-surface p-3"
                >
                  <Skeleton className="aspect-square w-full" radius="xl" />
                  <Skeleton className="mt-3 h-4 w-full" />
                  <Skeleton className="mt-2 h-3 w-2/3" />
                  <Skeleton className="mt-3 h-5 w-24" />
                </div>
              ))}
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
              {favoriteList.map((favorite) => {
                const product = productMap.get(favorite.productId);
                const selected = selectedIds.has(favorite.productId);
                const removing = removingIds.has(favorite.productId);
                return (
                  <li
                    key={favorite.id}
                    className={cn(
                      'flex min-w-0 flex-col rounded-2xl transition-shadow',
                      selected && 'ring-2 ring-brand-500/50',
                    )}
                  >
                    {product ? (
                      <ProductCard product={product} size="sm" className="flex-1" />
                    ) : (
                      <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-ink-300 bg-ink-50 p-4 text-center">
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-ink-300 shadow-xs">
                          <Icon name="package" size={24} strokeWidth={1.5} />
                        </span>
                        <p className="mt-3 text-xs font-medium text-ink-600">商品已下架或不存在</p>
                        <p className="mt-1 text-[11px] text-ink-400">
                          商品 ID：{favorite.productId}
                        </p>
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-1.5 rounded-xl border border-ink-200/70 bg-surface px-2.5 py-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <Checkbox
                          checked={selected}
                          disabled={batchRemoving}
                          onChange={(event) =>
                            toggleSelect(favorite.productId, event.target.checked)
                          }
                          aria-label={`选择收藏商品 ${favorite.productId}`}
                        />
                        <span className="hidden truncate text-[11px] text-ink-400 lg:inline">
                          {formatDateTime(favorite.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={removing || batchRemoving}
                        onClick={() => void handleRemoveOne(favorite.productId)}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-500 transition-colors hover:bg-danger-50 hover:text-danger-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        {removing ? (
                          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        ) : (
                          <Icon name="heart" size={14} className="text-danger-500" />
                        )}
                        取消收藏
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {total > 0 ? (
            <div className="rounded-2xl border border-ink-200/70 bg-surface px-4 py-3.5 shadow-xs">
              <Pagination
                page={favoritesQuery.data?.page ?? page}
                pageSize={favoritesQuery.data?.size || PAGE_SIZE}
                total={total}
                onChange={(nextPage) => {
                  if (nextPage === page) return;
                  setPage(nextPage);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                disabled={favoritesQuery.isFetching}
              />
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={batchConfirmOpen}
        onClose={() => setBatchConfirmOpen(false)}
        onConfirm={handleBatchRemove}
        title={`确认取消收藏选中的 ${selectedIds.size} 件商品？`}
        description="取消后商品将从收藏列表中移除，可随时在商品详情页重新收藏。"
        confirmText="确认取消收藏"
        tone="danger"
        loading={batchRemoving}
      />
    </div>
  );
}

export default FavoritesView;
