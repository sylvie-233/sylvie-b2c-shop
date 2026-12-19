'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDate } from '@sylvie/shared';
import {
  Button,
  Icon,
  Pagination,
  SearchInput,
  Skeleton,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ApiSchemas } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { contentKeys } from './keys';
import { ContentQueryError } from './ui';

const PAGE_SIZE = 10;

type ArticleCategory = ApiSchemas['ArticleCategoryDto'];
type ArticleListItem = ApiSchemas['ArticleListDto'];

interface CategoryNavProps {
  variant: 'sidebar' | 'chips';
  categories: ArticleCategory[];
  loading: boolean;
  error: boolean;
  retrying: boolean;
  totalAll: number;
  activeCategoryId: number | undefined;
  onSelect: (categoryId: number | null) => void;
  onRetry: () => void;
}

function CategoryNav({
  variant,
  categories,
  loading,
  error,
  retrying,
  totalAll,
  activeCategoryId,
  onSelect,
  onRetry,
}: CategoryNavProps) {
  if (variant === 'chips') {
    if (loading) {
      return (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:hidden">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-9 w-24 shrink-0" radius="full" />
          ))}
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-danger-200/70 bg-danger-50/60 px-3 py-2 text-xs text-danger-700 lg:hidden">
          <span>分类加载失败</span>
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="rounded-md bg-surface px-2 py-0.5 font-medium text-danger-700 shadow-xs disabled:opacity-60"
          >
            {retrying ? '重试中…' : '重试'}
          </button>
        </div>
      );
    }
    return (
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
        <button
          type="button"
          onClick={() => onSelect(null)}
          aria-pressed={activeCategoryId === undefined}
          className={cn(
            'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
            activeCategoryId === undefined
              ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
              : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300 hover:text-ink-900',
          )}
        >
          全部
          <span className="text-[11px] opacity-75">{totalAll}</span>
        </button>
        {categories.map((category) => {
          const active = activeCategoryId === category.id;
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => onSelect(category.id)}
              aria-pressed={active}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                active
                  ? 'border-brand-500 bg-brand-500 text-white shadow-sm'
                  : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300 hover:text-ink-900',
              )}
            >
              {category.name}
              <span className="text-[11px] opacity-75">{category.articleCount}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside className="hidden lg:block">
      <div className="sticky top-24 rounded-2xl border border-ink-200/70 bg-surface p-2 shadow-xs">
        <p className="flex items-center gap-1.5 px-3 pt-2 pb-2 text-xs font-semibold text-ink-400">
          <Icon name="folder" size={13} />
          文章分类
        </p>

        {loading ? (
          <div className="space-y-1.5 px-1 py-1">
            {[0, 1, 2, 3].map((item) => (
              <Skeleton key={item} className="h-10 w-full" radius="xl" />
            ))}
          </div>
        ) : error ? (
          <div className="mx-1 rounded-xl border border-danger-200/70 bg-danger-50/60 px-3 py-3 text-xs text-danger-700">
            <p>分类加载失败</p>
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="mt-2 inline-flex items-center gap-1 rounded-lg bg-surface px-2.5 py-1 font-medium shadow-xs disabled:opacity-60"
            >
              <Icon name="refresh" size={12} />
              {retrying ? '重试中…' : '重新加载'}
            </button>
          </div>
        ) : (
          <ul className="space-y-0.5">
            <li>
              <button
                type="button"
                onClick={() => onSelect(null)}
                aria-pressed={activeCategoryId === undefined}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                  activeCategoryId === undefined
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                )}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon name="book-open" size={15} />
                  全部文章
                </span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    activeCategoryId === undefined
                      ? 'bg-brand-500 text-white'
                      : 'bg-ink-100 text-ink-500',
                  )}
                >
                  {totalAll}
                </span>
              </button>
            </li>
            {categories.map((category) => {
              const active = activeCategoryId === category.id;
              return (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(category.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                      active
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                    )}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 shrink-0 rounded-full',
                          active ? 'bg-brand-500' : 'bg-ink-300',
                        )}
                      />
                      <span className="truncate">{category.name}</span>
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                        active ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-500',
                      )}
                    >
                      {category.articleCount}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-2 rounded-xl bg-gradient-to-br from-ink-50 to-brand-50/60 px-3 py-3 text-xs">
          <p className="font-semibold text-ink-800">没找到答案？</p>
          <p className="mt-1 leading-5 text-ink-500">
            可尝试更换关键词搜索，或查看商城公告了解最新活动与服务安排。
          </p>
        </div>
      </div>
    </aside>
  );
}

function ArticleListSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2, 3, 4].map((item) => (
        <div
          key={item}
          className="flex gap-4 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5"
        >
          <Skeleton className="hidden h-20 w-28 shrink-0 sm:block" radius="xl" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex gap-2">
              <Skeleton className="h-5 w-16" radius="full" />
              <Skeleton className="h-5 w-20" radius="full" />
            </div>
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ArticleCard({ article }: { article: ArticleListItem }) {
  return (
    <Link
      href={`/help/${article.id}`}
      className="group flex gap-4 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-subtle focus-visible:outline-none sm:p-5"
    >
      {article.coverUrl ? (
        <div className="hidden h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50 sm:block">
          <img
            src={article.coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
      ) : (
        <span className="hidden h-20 w-28 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-500 sm:flex">
          <Icon name="book-open" size={26} strokeWidth={1.6} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-400">
          <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700">
            <Icon name="folder" size={11} />
            {article.categoryName || '未分类'}
          </span>
          {article.publishedAt ? (
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" size={12} />
              {formatDate(article.publishedAt)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <Icon name="eye" size={12} />
            {article.viewCount.toLocaleString('zh-CN')} 次浏览
          </span>
        </div>

        <h2 className="mt-1.5 line-clamp-2 text-sm leading-snug font-bold text-ink-900 transition-colors group-hover:text-brand-700 sm:text-base">
          {article.title}
        </h2>
        {article.summary ? (
          <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-ink-500 sm:text-sm">
            {article.summary}
          </p>
        ) : null}

        <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-brand-600">
          阅读全文
          <Icon
            name="arrow-right"
            size={13}
            className="transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </span>
      </div>
    </Link>
  );
}

/**
 * 帮助中心：
 * - 分类筛选（桌面侧栏 / 移动横向 chips）+ 关键词搜索；
 * - 文章列表、分页与空态；筛选/搜索/分页均同步到 URL，刷新后保留。
 */
export function HelpCenterView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawCategory = searchParams.get('categoryId');
  const parsedCategory = rawCategory && /^\d+$/.test(rawCategory) ? Number(rawCategory) : NaN;
  const categoryId =
    Number.isSafeInteger(parsedCategory) && parsedCategory > 0 ? parsedCategory : undefined;
  const keyword = (searchParams.get('keyword') ?? '').trim();
  const parsedPage = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const [searchText, setSearchText] = useState(keyword);

  useEffect(() => {
    setSearchText(keyword);
  }, [keyword]);

  const applyQuery = useCallback(
    (overrides: {
      categoryId?: number | null;
      keyword?: string | null;
      page?: number;
    }) => {
      const nextCategoryId =
        overrides.categoryId !== undefined ? overrides.categoryId : categoryId;
      const nextKeyword = overrides.keyword !== undefined ? overrides.keyword : keyword;
      const nextPage = overrides.page ?? 1;
      const params = new URLSearchParams();
      if (nextCategoryId !== null && nextCategoryId !== undefined) {
        params.set('categoryId', String(nextCategoryId));
      }
      const trimmedKeyword = (nextKeyword ?? '').trim();
      if (trimmedKeyword) params.set('keyword', trimmedKeyword);
      if (nextPage > 1) params.set('page', String(nextPage));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [categoryId, keyword, pathname, router],
  );

  const categoriesQuery = useQuery({
    queryKey: contentKeys.helpCategories,
    queryFn: () => apiCall(portalClient.GET('/api/portal/help/categories')),
  });

  const articlesQuery = useQuery({
    queryKey: queryKeys.helpArticles({
      categoryId: categoryId ?? null,
      keyword,
      page,
      size: PAGE_SIZE,
    }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/help/articles', {
          params: {
            query: {
              page,
              size: PAGE_SIZE,
              ...(categoryId !== undefined ? { categoryId } : {}),
              ...(keyword ? { keyword } : {}),
            },
          },
        }),
      ),
  });

  const categories = categoriesQuery.data ?? [];
  const totalAll = categories.reduce((sum, category) => sum + (category.articleCount ?? 0), 0);
  const activeCategory = categories.find((category) => category.id === categoryId);

  // 当前页超出范围时自动回落
  useEffect(() => {
    if (!articlesQuery.data) return;
    const data = articlesQuery.data;
    const size = data.size || PAGE_SIZE;
    if (data.total === 0 && page > 1) {
      applyQuery({ page: 1 });
      return;
    }
    const lastPage = Math.max(1, Math.ceil(data.total / size));
    if (page > lastPage) applyQuery({ page: lastPage });
  }, [articlesQuery.data, page, applyQuery]);

  const hasFilter = categoryId !== undefined || Boolean(keyword);
  const articleTotal = articlesQuery.data?.total ?? 0;
  const articles = articlesQuery.data?.list ?? [];

  const submitSearch = (rawValue?: string) => {
    const value = (rawValue ?? searchText).trim();
    applyQuery({ keyword: value || null, page: 1 });
  };

  const clearFilters = () => {
    setSearchText('');
    applyQuery({ categoryId: null, keyword: null, page: 1 });
  };

  const activeCategoryLabel = activeCategory?.name ?? (categoryId ? `分类 #${categoryId}` : '');

  return (
    <div className="shop-container space-y-5 py-5 pb-24 sm:space-y-6 sm:py-6 md:py-8 md:pb-12">
      {/* 页头 */}
      <header className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-surface to-info-50 p-5 shadow-xs sm:rounded-3xl sm:p-7">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-brand-200/35 blur-3xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-brand-600 shadow-xs ring-1 ring-brand-100">
              <Icon name="book-open" size={13} />
              HELP CENTER
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              帮助中心
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-6 text-ink-500 sm:text-sm">
              购物指南、配送方式、支付方式与售后服务常见问题解答，输入关键词快速找到答案。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-500">
            {categoriesQuery.isSuccess ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-3 py-2 shadow-xs ring-1 ring-ink-200/70">
                  <Icon name="folder" size={14} className="text-brand-500" />
                  {categories.length} 个分类
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-3 py-2 shadow-xs ring-1 ring-ink-200/70">
                  <Icon name="book-open" size={14} className="text-brand-500" />
                  {totalAll} 篇文章
                </span>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6">
        <CategoryNav
          variant="sidebar"
          categories={categories}
          loading={categoriesQuery.isLoading}
          error={categoriesQuery.isError}
          retrying={categoriesQuery.isFetching}
          totalAll={totalAll}
          activeCategoryId={categoryId}
          onSelect={(nextCategoryId) =>
            applyQuery({ categoryId: nextCategoryId, page: 1 })
          }
          onRetry={() => void categoriesQuery.refetch()}
        />

        <div className="min-w-0 space-y-4">
          <CategoryNav
            variant="chips"
            categories={categories}
            loading={categoriesQuery.isLoading}
            error={categoriesQuery.isError}
            retrying={categoriesQuery.isFetching}
            totalAll={totalAll}
            activeCategoryId={categoryId}
            onSelect={(nextCategoryId) =>
              applyQuery({ categoryId: nextCategoryId, page: 1 })
            }
            onRetry={() => void categoriesQuery.refetch()}
          />

          {/* 搜索栏 */}
          <div className="rounded-2xl border border-ink-200/70 bg-surface p-3.5 shadow-xs sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SearchInput
                value={searchText}
                onChange={setSearchText}
                onSearch={(value) => submitSearch(value)}
                onClear={() => {
                  setSearchText('');
                  applyQuery({ keyword: null, page: 1 });
                }}
                size="lg"
                placeholder="搜索文章标题，如：运费、退货、支付"
                containerClassName="min-w-0 flex-1"
              />
              <Button
                size="lg"
                className="shrink-0"
                onClick={() => submitSearch()}
                leftIcon={<Icon name="search" size={16} />}
              >
                搜索
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-400">
              <span>热门搜索：</span>
              {['运费', '退货', '支付', '注册'].map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => {
                    setSearchText(word);
                    applyQuery({ keyword: word, page: 1 });
                  }}
                  className="rounded-md bg-ink-50 px-2 py-0.5 text-ink-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                >
                  {word}
                </button>
              ))}
            </div>
          </div>

          {/* 结果摘要 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 text-xs text-ink-500 sm:text-sm">
              {keyword ? (
                <span>
                  {activeCategoryLabel ? `「${activeCategoryLabel}」中` : ''}搜索「
                  <strong className="font-semibold text-ink-900">{keyword}</strong>」
                </span>
              ) : activeCategoryLabel ? (
                <span>
                  当前分类：<strong className="font-semibold text-ink-900">{activeCategoryLabel}</strong>
                </span>
              ) : (
                <span>全部帮助文章</span>
              )}
              {articlesQuery.data ? (
                <span className="ml-2 text-ink-400">共 {articleTotal} 篇</span>
              ) : null}
            </div>
            {hasFilter ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
              >
                <Icon name="x" size={13} />
                清空筛选
              </button>
            ) : null}
          </div>

          {/* 文章列表 */}
          {articlesQuery.isLoading && !articlesQuery.data ? (
            <ArticleListSkeleton />
          ) : articlesQuery.isError && !articlesQuery.data ? (
            <ContentQueryError
              title="帮助文章加载失败"
              message={getErrorMessage(articlesQuery.error)}
              onRetry={() => void articlesQuery.refetch()}
              retrying={articlesQuery.isFetching}
            />
          ) : (
            <>
              {articlesQuery.isError ? (
                <ContentQueryError
                  title="帮助文章刷新失败"
                  message={getErrorMessage(articlesQuery.error)}
                  onRetry={() => void articlesQuery.refetch()}
                  retrying={articlesQuery.isFetching}
                  className="py-6"
                />
              ) : articles.length === 0 ? (
                <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
                  <EmptyBlock
                    icon="book-open"
                    title={hasFilter ? '没有找到相关文章' : '暂无帮助文章'}
                    description={
                      hasFilter
                        ? '试试更换关键词、选择其他分类，或清空筛选查看全部帮助文章。'
                        : '帮助内容正在整理中，如需协助可先查看商城公告或稍后再来。'
                    }
                    action={
                      hasFilter ? (
                        <Button variant="outline" onClick={clearFilters}>
                          清空筛选条件
                        </Button>
                      ) : (
                        <Link
                          href="/"
                          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          返回首页
                        </Link>
                      )
                    }
                  />
                </div>
              ) : (
                <div
                  className={cn(
                    'space-y-3',
                    articlesQuery.isFetching && 'opacity-85',
                  )}
                >
                  {articles.map((article) => (
                    <ArticleCard key={article.id} article={article} />
                  ))}
                </div>
              )}

              {articleTotal > 0 && !articlesQuery.isError ? (
                <div className="rounded-2xl border border-ink-200/70 bg-surface px-4 py-3.5 shadow-xs">
                  <Pagination
                    page={articlesQuery.data?.page ?? page}
                    pageSize={articlesQuery.data?.size || PAGE_SIZE}
                    total={articleTotal}
                    onChange={(nextPage) => {
                      if (nextPage === page) return;
                      applyQuery({ page: nextPage });
                      if (typeof window !== 'undefined') {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    disabled={articlesQuery.isFetching}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default HelpCenterView;
