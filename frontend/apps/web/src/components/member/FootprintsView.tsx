'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { formatDate, formatDateTime } from '@sylvie/shared';
import {
  ConfirmDialog,
  Icon,
  IconButton,
  Pagination,
  Skeleton,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { ProductCard } from '@/components/product/ProductCard';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas, ProductCardDto } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { MemberPageHeader, MemberQueryError } from './ui';

const PAGE_SIZE = 20;

type FootprintItem = ApiSchemas['FootprintDto'];

function dayLabel(dateKey: string): string {
  const today = formatDate(Date.now());
  const yesterday = formatDate(Date.now() - 24 * 60 * 60 * 1000);
  if (dateKey === today) return `今天 · ${dateKey}`;
  if (dateKey === yesterday) return `昨天 · ${dateKey}`;
  return dateKey;
}

function FootprintsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="space-y-2 border-b border-ink-200/70 pb-4">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      {[0, 1].map((group) => (
        <div key={group} className="space-y-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8" radius="lg" />
            <Skeleton className="h-5 w-36" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="rounded-2xl border border-ink-200/70 bg-surface p-3">
                <Skeleton className="aspect-square w-full" radius="xl" />
                <Skeleton className="mt-3 h-4 w-full" />
                <Skeleton className="mt-2 h-3 w-2/3" />
                <Skeleton className="mt-3 h-5 w-20" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FootprintsView() {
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

  const footprintsQuery = useQuery({
    queryKey: queryKeys.memberFootprints({ page, size: PAGE_SIZE }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/member/footprints', {
          params: { query: { page, size: PAGE_SIZE } },
        }),
      ),
  });

  const footprintList = footprintsQuery.data?.list ?? [];
  const productIds = useMemo(
    () => footprintList.map((item) => item.productId),
    [footprintList],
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

  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  // 当前页超出范围时自动回落
  useEffect(() => {
    if (!footprintsQuery.data) return;
    const total = footprintsQuery.data.total;
    const size = footprintsQuery.data.size || PAGE_SIZE;
    if (total === 0 && page > 1) {
      setPage(1);
      return;
    }
    const lastPage = Math.max(1, Math.ceil(total / size));
    if (page > lastPage) setPage(lastPage);
  }, [footprintsQuery.data, page, setPage]);

  const productMap = useMemo(() => {
    const map = new Map<number, ProductCardDto>();
    for (const product of productsQuery.data ?? []) {
      map.set(product.id, product);
    }
    return map;
  }, [productsQuery.data]);

  const grouped = useMemo(() => {
    const groups = new Map<string, FootprintItem[]>();
    for (const item of footprintList) {
      const key = formatDate(item.viewedAt) || '更早';
      const existing = groups.get(key);
      if (existing) existing.push(item);
      else groups.set(key, [item]);
    }
    return Array.from(groups.entries());
  }, [footprintList]);

  const refreshFootprints = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['member', 'footprints'] });
  }, [queryClient]);

  const handleRemoveOne = async (productId: number) => {
    if (removingIds.has(productId) || clearing) return;
    setRemovingIds((prev) => new Set(prev).add(productId));
    try {
      await apiCall(
        portalClient.DELETE('/api/portal/member/footprints/{productId}', {
          params: { path: { productId } },
        }),
      );
      await refreshFootprints();
      toast.success('已删除该浏览记录');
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

  const handleClearAll = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await apiCall(portalClient.DELETE('/api/portal/member/footprints'));
      await refreshFootprints();
      toast.success('浏览足迹已清空');
    } catch (error) {
      toast.error(getErrorMessage(error));
      throw error;
    } finally {
      setClearing(false);
    }
  };

  if (footprintsQuery.isLoading && !footprintsQuery.data) {
    return <FootprintsSkeleton />;
  }

  if (footprintsQuery.isError && !footprintsQuery.data) {
    return (
      <div className="space-y-5">
        <MemberPageHeader title="我的足迹" description="按日期回看最近浏览过的商品" />
        <MemberQueryError
          title="浏览足迹加载失败"
          message={getErrorMessage(footprintsQuery.error)}
          onRetry={() => void footprintsQuery.refetch()}
          retrying={footprintsQuery.isFetching}
        />
      </div>
    );
  }

  const total = footprintsQuery.data?.total ?? 0;
  const productsLoading =
    productIds.length > 0 && productsQuery.isLoading && !productsQuery.data;
  const productsError = productIds.length > 0 && productsQuery.isError;

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="我的足迹"
        description="按日期归档最近浏览过的商品，方便快速找回心仪好物"
        action={
          total > 0 ? (
            <button
              type="button"
              disabled={clearing || footprintsQuery.isFetching}
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-danger-200 bg-surface px-4 text-sm font-medium text-danger-600 transition-colors hover:bg-danger-50 focus-visible:ring-2 focus-visible:ring-danger-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Icon name="trash" size={15} />
              清空足迹
            </button>
          ) : undefined
        }
      />

      {footprintsQuery.isError ? (
        <MemberQueryError
          title="浏览足迹刷新失败"
          message={getErrorMessage(footprintsQuery.error)}
          onRetry={() => void footprintsQuery.refetch()}
          retrying={footprintsQuery.isFetching}
        />
      ) : footprintList.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="history"
            title="还没有浏览足迹"
            description="浏览过的商品会自动记录在这里，下次可以直接从这里找回。"
            actionLabel="去逛逛"
            actionHref="/search"
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
            <span>
              共 <strong className="font-semibold text-ink-800">{total}</strong> 条浏览记录
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" size={13} />
              按浏览时间倒序排列
            </span>
          </div>

          {productsError ? (
            <MemberQueryError
              title="商品信息加载失败"
              message={getErrorMessage(productsQuery.error)}
              onRetry={() => void productsQuery.refetch()}
              retrying={productsQuery.isFetching}
            />
          ) : productsLoading ? (
            <div className="space-y-5">
              {grouped.map(([dateKey, items]) => (
                <div key={dateKey} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <Icon name="history" size={16} />
                    </span>
                    <h2 className="text-sm font-semibold text-ink-900">{dayLabel(dateKey)}</h2>
                    <span className="text-xs text-ink-400">共 {items.length} 件</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {items.map((item) => (
                      <div
                        key={item.productId}
                        className="rounded-2xl border border-ink-200/70 bg-surface p-3"
                      >
                        <Skeleton className="aspect-square w-full" radius="xl" />
                        <Skeleton className="mt-3 h-4 w-full" />
                        <Skeleton className="mt-2 h-3 w-2/3" />
                        <Skeleton className="mt-3 h-5 w-20" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-6">
              {grouped.map(([dateKey, items]) => (
                <section key={dateKey} aria-label={`${dateKey} 浏览记录`} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                      <Icon name="history" size={16} />
                    </span>
                    <h2 className="text-sm font-semibold text-ink-900">{dayLabel(dateKey)}</h2>
                    <span className="text-xs text-ink-400">共 {items.length} 件</span>
                  </div>

                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {items.map((item) => {
                      const product = productMap.get(item.productId);
                      const removing = removingIds.has(item.productId);
                      return (
                        <li key={item.productId} className="flex min-w-0 flex-col">
                          {product ? (
                            <ProductCard product={product} size="sm" className="flex-1" />
                          ) : (
                            <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-ink-300 bg-ink-50 p-4 text-center">
                              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-ink-300 shadow-xs">
                                <Icon name="package" size={24} strokeWidth={1.5} />
                              </span>
                              <p className="mt-3 text-xs font-medium text-ink-600">
                                商品已下架或不存在
                              </p>
                              <p className="mt-1 text-[11px] text-ink-400">
                                商品 ID：{item.productId}
                              </p>
                            </div>
                          )}

                          <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] text-ink-400">
                              <Icon name="clock" size={12} className="shrink-0" />
                              {formatDateTime(item.viewedAt).slice(11) || '—'}
                            </span>
                            <IconButton
                              icon="trash"
                              label={
                                product
                                  ? `删除 ${product.name} 的浏览记录`
                                  : `删除商品 ${item.productId} 的浏览记录`
                              }
                              variant="ghost"
                              size="sm"
                              loading={removing}
                              disabled={clearing}
                              onClick={() => void handleRemoveOne(item.productId)}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {total > 0 ? (
            <div className="rounded-2xl border border-ink-200/70 bg-surface px-4 py-3.5 shadow-xs">
              <Pagination
                page={footprintsQuery.data?.page ?? page}
                pageSize={footprintsQuery.data?.size || PAGE_SIZE}
                total={total}
                onChange={(nextPage) => {
                  if (nextPage === page) return;
                  setPage(nextPage);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                disabled={footprintsQuery.isFetching}
              />
            </div>
          ) : null}

          <p className="text-center text-[11px] text-ink-400">
            想发现更多好物？
            <Link href="/search" className="ml-1 font-medium text-brand-600 hover:text-brand-700">
              去逛逛全部商品
            </Link>
          </p>
        </>
      )}

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearAll}
        title="确认清空全部浏览足迹？"
        description="清空后将删除所有浏览记录且不可恢复，但不会影响您的收藏与订单。"
        confirmText="确认清空"
        tone="danger"
        loading={clearing}
      >
        <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-xs leading-5 text-ink-600">
          当前共有 <strong className="font-semibold text-ink-900">{total}</strong> 条浏览记录，清空后
          将无法找回。
        </div>
      </ConfirmDialog>
    </div>
  );
}

export default FootprintsView;
