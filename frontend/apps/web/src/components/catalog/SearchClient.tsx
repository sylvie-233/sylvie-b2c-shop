'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { cn } from '@sylvie/shared';
import {
  Button,
  Card,
  ConfirmDialog,
  Empty,
  Icon,
  Pagination,
  SearchInput,
  Skeleton,
  Spinner,
  Tag,
  useToast,
} from '@sylvie/ui';
import { ProductWaterfall } from '@/components/home/ProductWaterfall';
import { getErrorMessage, portalClient } from '@/lib/api';
import type { ProductCardDto } from '@/lib/api-types';
import { queryKeys } from '@/lib/query-keys';
import { CatalogErrorState, InlineLoadError, ProductGrid, ProductGridSkeleton } from './CatalogUi';
import { PriceFilter, formatPriceRangeLabel, parsePriceRangeParams } from './PriceFilter';
import { SortPills, parseProductSort, type ProductSort } from './SortPills';
import { useDebouncedValue } from './use-debounced-value';

const SEARCH_HISTORY_KEY = 'sylvie-search-history';
const MAX_SEARCH_HISTORY = 10;
const MAX_KEYWORD_LENGTH = 50;

const SEARCH_PAGE_SIZES = [12, 24, 36] as const;
const DEFAULT_SEARCH_SIZE = 12;
const SEARCH_PAGE_SIZE_OPTIONS: number[] = [...SEARCH_PAGE_SIZES];
const SEARCH_GRID_CLASS = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

interface SearchQueryState {
  keyword: string;
  sort: ProductSort;
  minPrice: string | null;
  maxPrice: string | null;
  page: number;
  size: number;
}

const DEFAULT_SEARCH_STATE: SearchQueryState = {
  keyword: '',
  sort: 'default',
  minPrice: null,
  maxPrice: null,
  page: 1,
  size: DEFAULT_SEARCH_SIZE,
};

function parseSearchState(params: URLSearchParams): SearchQueryState {
  const keyword = (params.get('keyword') ?? '').trim().slice(0, MAX_KEYWORD_LENGTH);
  const sort = parseProductSort(params.get('sort'));
  const { minPrice, maxPrice } = parsePriceRangeParams(
    params.get('minPrice'),
    params.get('maxPrice'),
  );
  const pageRaw = Number(params.get('page'));
  const page = Number.isSafeInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const sizeRaw = Number(params.get('size'));
  const size = (SEARCH_PAGE_SIZES as readonly number[]).includes(sizeRaw)
    ? sizeRaw
    : DEFAULT_SEARCH_SIZE;
  return { keyword, sort, minPrice, maxPrice, page, size };
}

function buildSearchUrl(next: SearchQueryState): string {
  const params = new URLSearchParams();
  if (next.keyword) params.set('keyword', next.keyword);
  if (next.sort !== 'default') params.set('sort', next.sort);
  if (next.minPrice) params.set('minPrice', next.minPrice);
  if (next.maxPrice) params.set('maxPrice', next.maxPrice);
  if (next.page > 1) params.set('page', String(next.page));
  if (next.size !== DEFAULT_SEARCH_SIZE) params.set('size', String(next.size));
  const qs = params.toString();
  return qs ? `/search?${qs}` : '/search';
}

function readSearchHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const term = item.trim().slice(0, MAX_KEYWORD_LENGTH);
      if (term && !result.includes(term)) result.push(term);
      if (result.length >= MAX_SEARCH_HISTORY) break;
    }
    return result;
  } catch {
    return [];
  }
}

function writeSearchHistory(items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // 本地存储不可用（隐私模式 / 配额）时忽略，搜索功能不受影响
  }
}

function highlightSuggestion(text: string, keyword: string): ReactNode {
  const lowerText = text.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  const index = lowerKeyword ? lowerText.indexOf(lowerKeyword) : -1;
  if (index < 0 || !keyword) return text;
  const before = text.slice(0, index);
  const matched = text.slice(index, index + keyword.length);
  const after = text.slice(index + keyword.length);
  return (
    <>
      {before}
      <mark className="bg-transparent font-semibold text-brand-600">{matched}</mark>
      {after}
    </>
  );
}

function HotWordsInline({
  terms,
  loading,
  error,
  retrying,
  onRetry,
  onSelect,
}: {
  terms: string[];
  loading: boolean;
  error: string | null;
  retrying: boolean;
  onRetry: () => void;
  onSelect: (term: string) => void;
}) {
  if (loading) {
    return (
      <div className="flex flex-wrap gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} radius="full" className="h-8 w-20" />
        ))}
      </div>
    );
  }
  if (error) {
    return <InlineLoadError message={error} onRetry={onRetry} retrying={retrying} />;
  }
  if (terms.length === 0) {
    return <p className="text-xs text-ink-400">暂无热搜词</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {terms.map((term, index) => (
        <button
          key={term}
          type="button"
          onClick={() => onSelect(term)}
          className={cn(
            'inline-flex h-8 items-center rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
            index < 3
              ? 'border-brand-200 bg-brand-50 font-medium text-brand-700 hover:border-brand-400'
              : 'border-ink-200 bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-600',
          )}
        >
          {term}
        </button>
      ))}
    </div>
  );
}

function RecommendBlock({
  loading,
  error,
  retrying,
  onRetry,
  products,
}: {
  loading: boolean;
  error: string | null;
  retrying: boolean;
  onRetry: () => void;
  products: ProductCardDto[];
}) {
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
          <h2 className="text-lg font-bold tracking-tight text-ink-900 sm:text-2xl">热门推荐</h2>
        </div>
        <ProductGridSkeleton count={4} className={SEARCH_GRID_CLASS} />
      </div>
    );
  }
  if (error) {
    return (
      <CatalogErrorState
        title="推荐商品加载失败"
        message={error}
        onRetry={onRetry}
        retrying={retrying}
      />
    );
  }
  if (products.length === 0) return null;
  return (
    <ProductWaterfall
      title="热门推荐"
      subtitle="大家正在关注的热销好物"
      products={products}
      moreHref={null}
    />
  );
}

export function SearchPageSkeleton() {
  return (
    <div
      className="shop-container py-5 md:py-8"
      role="status"
      aria-live="polite"
      aria-label="正在加载搜索页"
    >
      <Skeleton className="h-48 w-full sm:h-56" radius="xl" />
      <div className="mt-5 grid gap-4 min-[992px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Skeleton className="h-44 w-full" radius="xl" />
        <Skeleton className="h-44 w-full" radius="xl" />
      </div>
      <div className="mt-8">
        <ProductGridSkeleton count={8} className={SEARCH_GRID_CLASS} />
      </div>
    </div>
  );
}

/**
 * 搜索页：
 * - 顶部搜索框 + 输入 ≥2 字符防抖联想（支持键盘上下选择）+ 热搜榜 + 本地搜索历史（最多 10 条）；
 * - 结果区：排序、价格筛选、分页同步 URL；空结果展示热搜词与热销推荐；
 * - 全部请求走 portalClient + TanStack Query，具备加载/空/错误重试态。
 */
export function SearchClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const searchKey = searchParams.toString();
  const urlQuery = useMemo(() => parseSearchState(new URLSearchParams(searchKey)), [searchKey]);

  const [state, setState] = useState<SearchQueryState>(() => urlQuery);
  const [inputValue, setInputValue] = useState(urlQuery.keyword);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [priceOpen, setPriceOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setState(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setInputValue(state.keyword);
  }, [state.keyword]);

  useEffect(() => {
    setHistory(readSearchHistory());
  }, []);

  const addHistory = useCallback((raw: string) => {
    const term = raw.trim().slice(0, MAX_KEYWORD_LENGTH);
    if (!term) return;
    setHistory((prev) => {
      const next = [term, ...prev.filter((item) => item !== term)].slice(0, MAX_SEARCH_HISTORY);
      writeSearchHistory(next);
      return next;
    });
  }, []);

  const removeHistory = useCallback((term: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item !== term);
      writeSearchHistory(next);
      return next;
    });
  }, []);

  const trimmedInput = inputValue.trim();
  const debouncedInput = useDebouncedValue(trimmedInput, 250);

  const hotQuery = useQuery({
    queryKey: ['search-hot'],
    queryFn: () => apiCall(portalClient.GET('/api/portal/search/hot')),
    staleTime: 5 * 60_000,
  });

  const suggestQuery = useQuery({
    queryKey: ['search-suggest', debouncedInput],
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/search/suggest', {
          params: { query: { keyword: debouncedInput } },
        }),
      ),
    enabled: open && debouncedInput.length >= 2,
    staleTime: 60_000,
    retry: 0,
  });

  const recommendQuery = useQuery({
    queryKey: queryKeys.recommendations('hot', 4),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/recommend', {
          params: { query: { type: 'hot', limit: 4 } },
        }),
      ),
    staleTime: 60_000,
  });

  const productQueryParams = useMemo(
    () => ({
      keyword: state.keyword,
      sort: state.sort,
      minPrice: state.minPrice ?? undefined,
      maxPrice: state.maxPrice ?? undefined,
      page: state.page,
      size: state.size,
    }),
    [state],
  );

  const productsQuery = useQuery({
    queryKey: queryKeys.products({ ...productQueryParams, scope: 'search' }),
    queryFn: () =>
      apiCall(portalClient.GET('/api/portal/products', { params: { query: productQueryParams } })),
    enabled: state.keyword.length > 0,
    placeholderData: keepPreviousData,
  });

  const replaceState = useCallback(
    (next: SearchQueryState) => {
      setState(next);
      router.replace(buildSearchUrl(next), { scroll: false });
    },
    [router],
  );

  const submitSearch = useCallback(
    (raw: string) => {
      const keyword = raw.trim().slice(0, MAX_KEYWORD_LENGTH);
      setOpen(false);
      setActiveIndex(-1);
      if (!keyword) {
        setInputValue('');
        if (state.keyword || state.page > 1) {
          replaceState({ ...state, keyword: '', page: 1 });
        }
        return;
      }
      setInputValue(keyword);
      addHistory(keyword);
      const next: SearchQueryState = { ...state, keyword, page: 1 };
      const unchanged = next.keyword === state.keyword && state.page === 1;
      setState(next);
      if (unchanged) {
        void productsQuery.refetch();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        router.push(buildSearchUrl(next));
      }
    },
    [addHistory, productsQuery, replaceState, router, state],
  );

  const handleClearInput = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
    setPriceOpen(false);
    if (
      state.keyword ||
      state.sort !== 'default' ||
      state.minPrice ||
      state.maxPrice ||
      state.page > 1 ||
      state.size !== DEFAULT_SEARCH_SIZE
    ) {
      setState({ ...DEFAULT_SEARCH_STATE });
      router.replace('/search', { scroll: false });
    }
  }, [router, state]);

  const handleSortChange = useCallback(
    (sort: ProductSort) => {
      replaceState({ ...state, sort, page: 1 });
    },
    [replaceState, state],
  );

  const handlePriceChange = useCallback(
    (minPrice: string | null, maxPrice: string | null) => {
      replaceState({ ...state, minPrice, maxPrice, page: 1 });
    },
    [replaceState, state],
  );

  const clearPrice = useCallback(() => {
    replaceState({ ...state, minPrice: null, maxPrice: null, page: 1 });
  }, [replaceState, state]);

  const handlePageChange = useCallback(
    (nextPage: number, nextSize?: number) => {
      const size =
        nextSize !== undefined && (SEARCH_PAGE_SIZES as readonly number[]).includes(nextSize)
          ? nextSize
          : state.size;
      const sizeChanged = size !== state.size;
      replaceState({ ...state, page: sizeChanged ? 1 : nextPage, size });
      if (!sizeChanged) {
        window.requestAnimationFrame(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
    },
    [replaceState, state],
  );

  // 页码越界（如筛选后总页数减少）自动回落到最后一页
  useEffect(() => {
    if (!productsQuery.data || productsQuery.isPlaceholderData || !state.keyword) return;
    const maxPage = Math.max(1, Math.ceil(productsQuery.data.total / state.size));
    if (state.page > maxPage) {
      replaceState({ ...state, page: maxPage });
    }
  }, [productsQuery.data, productsQuery.isPlaceholderData, state, replaceState]);

  const suggestions = suggestQuery.data ?? [];
  const showSuggest = open && trimmedInput.length >= 2;
  const suggestPending = debouncedInput !== trimmedInput || suggestQuery.isPending;

  useEffect(() => {
    setActiveIndex(-1);
  }, [debouncedInput, suggestQuery.data]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggest) return;
    if (event.key === 'ArrowDown') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    } else if (event.key === 'Enter') {
      if (
        !event.nativeEvent.isComposing &&
        activeIndex >= 0 &&
        activeIndex < suggestions.length &&
        !suggestPending
      ) {
        event.preventDefault();
        submitSearch(suggestions[activeIndex]!);
      }
    }
  };

  const hot = hotQuery.data ?? [];
  const recommendations = recommendQuery.data ?? [];
  const list = productsQuery.data?.list ?? [];
  const total = productsQuery.data?.total ?? 0;
  const activePrice = Boolean(state.minPrice || state.maxPrice);
  const showDiscovery = state.keyword.length === 0;

  return (
    <div className="shop-container py-5 pb-12 md:py-8 md:pb-16">
      {/* 搜索 Hero */}
      <section className="relative rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-surface to-ink-50 px-4 py-6 shadow-xs sm:px-8 sm:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"
        >
          <div className="absolute -top-16 -right-12 h-48 w-48 rounded-full bg-brand-200/40 blur-3xl" />
          <div className="absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-warning-200/30 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-surface/80 px-3 py-1 text-xs font-medium text-brand-700 shadow-xs">
            <Icon name="sparkles" size={13} />
            发现好物
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
            搜一搜，找到心仪好物
          </h1>
          <p className="mt-2 text-sm leading-6 text-ink-500">
            搜索商品名称、品牌或类目，如「手机」「耳机」「笔记本」
          </p>

          <div className="relative z-30 mx-auto mt-5 max-w-2xl">
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                submitSearch(inputValue);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative min-w-0 flex-1">
                <SearchInput
                  size="lg"
                  value={inputValue}
                  onChange={(value) => {
                    setInputValue(value);
                    setOpen(true);
                    setActiveIndex(-1);
                  }}
                  onSearch={submitSearch}
                  onClear={handleClearInput}
                  onFocus={() => setOpen(true)}
                  onBlur={() => {
                    setOpen(false);
                    setActiveIndex(-1);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="搜索商品名称、品牌或类目"
                  aria-label="搜索商品"
                  autoComplete="off"
                  maxLength={MAX_KEYWORD_LENGTH}
                />

                {showSuggest ? (
                  <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-ink-200/80 bg-surface shadow-popover">
                    {suggestPending ? (
                      <div className="flex items-center gap-2 px-4 py-3 text-xs text-ink-500">
                        <Spinner size="xs" className="text-brand-500" />
                        正在联想搜索…
                      </div>
                    ) : suggestQuery.isError ? (
                      <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-ink-500">
                        <span>联想词加载失败</span>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void suggestQuery.refetch()}
                          className="rounded text-brand-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                        >
                          重试
                        </button>
                      </div>
                    ) : suggestions.length === 0 ? (
                      <button
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => submitSearch(trimmedInput)}
                        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-ink-700 transition-colors hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:outline-none"
                      >
                        <Icon name="search" size={15} className="text-ink-400" />
                        <span className="min-w-0 truncate">按回车搜索「{trimmedInput}」</span>
                      </button>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1.5 text-[11px] font-medium text-ink-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Icon name="trending-up" size={13} />
                            搜索建议
                          </span>
                          {suggestQuery.isFetching ? (
                            <Spinner size="xs" className="text-brand-500" />
                          ) : null}
                        </div>
                        <ul
                          className="max-h-72 overflow-y-auto p-1.5 pt-0"
                          role="listbox"
                          aria-label="搜索建议"
                        >
                          {suggestions.map((item, index) => (
                            <li key={item} role="presentation">
                              <button
                                type="button"
                                role="option"
                                aria-selected={index === activeIndex}
                                tabIndex={-1}
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => submitSearch(item)}
                                className={cn(
                                  'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline-none',
                                  index === activeIndex
                                    ? 'bg-brand-50 text-brand-700'
                                    : 'text-ink-700 hover:bg-ink-50',
                                )}
                              >
                                <Icon name="search" size={14} className="shrink-0 text-ink-400" />
                                <span className="min-w-0 flex-1 truncate">
                                  {highlightSuggestion(item, trimmedInput)}
                                </span>
                                <Icon
                                  name="arrow-right"
                                  size={13}
                                  className="shrink-0 text-ink-300"
                                />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              <Button
                type="submit"
                size="lg"
                className="shrink-0 px-5 sm:px-7"
                leftIcon={<Icon name="search" size={18} />}
              >
                搜索
              </Button>
            </form>
          </div>
        </div>
      </section>

      {showDiscovery ? (
        /* 无关键词：热搜榜 + 本地搜索历史 + 热门推荐 */
        <div className="mt-5 space-y-6 sm:mt-6 sm:space-y-8">
          <div className="grid gap-4 min-[992px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card padding="md" className="shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-base font-bold text-ink-900">
                  <Icon name="trending-up" size={18} className="text-brand-500" />
                  热搜榜单
                </h2>
                {hotQuery.isFetching ? <Spinner size="xs" className="text-brand-500" /> : null}
              </div>

              {hotQuery.isPending ? (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, index) => (
                    <Skeleton key={index} radius="xl" className="h-10 w-full" />
                  ))}
                </div>
              ) : hotQuery.isError ? (
                <InlineLoadError
                  className="mt-3"
                  message={getErrorMessage(hotQuery.error)}
                  onRetry={() => void hotQuery.refetch()}
                  retrying={hotQuery.isFetching}
                />
              ) : hot.length === 0 ? (
                <p className="mt-3 text-sm text-ink-400">暂无热搜词</p>
              ) : (
                <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {hot.slice(0, 10).map((term, index) => (
                    <li key={term}>
                      <button
                        type="button"
                        onClick={() => submitSearch(term)}
                        className="group flex w-full items-center gap-2.5 rounded-xl border border-ink-200/70 bg-surface px-3 py-2 text-left text-sm text-ink-700 transition-colors hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        <span
                          className={cn(
                            'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums',
                            index < 3 ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-500',
                          )}
                        >
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{term}</span>
                        <Icon
                          name="arrow-right"
                          size={13}
                          className="shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500"
                        />
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </Card>

            <Card padding="md" className="shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-base font-bold text-ink-900">
                  <Icon name="history" size={18} className="text-ink-400" />
                  搜索历史
                </h2>
                {history.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setClearHistoryOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-ink-500 transition-colors hover:bg-danger-50 hover:text-danger-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    <Icon name="trash" size={13} />
                    清空
                  </button>
                ) : null}
              </div>

              {history.length === 0 ? (
                <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-ink-200 px-4 py-8 text-center">
                  <Icon name="history" size={24} className="text-ink-300" />
                  <p className="mt-2 text-xs leading-5 text-ink-400">
                    暂无搜索历史，搜索过的关键词会保存在这里（最多 10 条）
                  </p>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {history.map((term) => (
                    <span
                      key={term}
                      className="inline-flex items-center gap-0.5 rounded-full border border-ink-200 bg-surface py-1 pr-1 pl-3 text-xs text-ink-700 shadow-xs transition-colors hover:border-brand-300 hover:text-brand-700"
                    >
                      <button
                        type="button"
                        title={term}
                        onClick={() => submitSearch(term)}
                        className="max-w-[10.5rem] truncate text-left focus-visible:outline-none"
                      >
                        {term}
                      </button>
                      <button
                        type="button"
                        aria-label={`删除搜索历史：${term}`}
                        onClick={() => removeHistory(term)}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        <Icon name="x" size={11} strokeWidth={2.2} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <section aria-label="热门推荐">
            <RecommendBlock
              loading={recommendQuery.isPending}
              error={recommendQuery.isError ? getErrorMessage(recommendQuery.error) : null}
              retrying={recommendQuery.isFetching}
              onRetry={() => void recommendQuery.refetch()}
              products={recommendations}
            />
          </section>
        </div>
      ) : (
        /* 有搜索关键词：结果列表 */
        <section ref={resultsRef} className="mt-5 scroll-mt-24 space-y-4 sm:mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="min-w-0 text-lg font-bold tracking-tight text-ink-900 sm:text-xl">
              搜索 <span className="break-all text-brand-600">{state.keyword}</span>{' '}
              {productsQuery.data && !productsQuery.isPlaceholderData ? (
                <span className="font-normal text-ink-500">
                  共{' '}
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {total.toLocaleString('zh-CN')}
                  </span>{' '}
                  件
                </span>
              ) : productsQuery.isError ? (
                <span className="font-normal text-ink-500">加载失败</span>
              ) : (
                <span className="text-sm font-normal text-ink-400">正在搜索…</span>
              )}
            </h2>

            <Button
              variant={priceOpen || activePrice ? 'secondary' : 'outline'}
              size="sm"
              leftIcon={<Icon name="sliders" size={14} />}
              rightIcon={<Icon name={priceOpen ? 'chevron-up' : 'chevron-down'} size={14} />}
              aria-expanded={priceOpen}
              aria-controls="search-price-panel"
              onClick={() => setPriceOpen((prev) => !prev)}
            >
              价格筛选{activePrice ? ' · 已选' : ''}
            </Button>
          </div>

          <div className="rounded-2xl border border-ink-200/70 bg-surface p-2.5 shadow-xs sm:p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                <span className="hidden shrink-0 pl-1 text-xs text-ink-400 sm:inline">排序</span>
                <SortPills sort={state.sort} onChange={handleSortChange} />
              </div>
              {productsQuery.isFetching && productsQuery.data ? (
                <Spinner size="xs" className="shrink-0 text-brand-500" />
              ) : null}
            </div>
            {priceOpen ? (
              <div
                id="search-price-panel"
                className="mt-3 animate-fade-in border-t border-ink-100 pt-3"
              >
                <PriceFilter
                  minPrice={state.minPrice}
                  maxPrice={state.maxPrice}
                  onChange={handlePriceChange}
                />
              </div>
            ) : null}
          </div>

          {activePrice ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-500">已选条件：</span>
              <Tag tone="brand" variant="soft" closable onClose={clearPrice}>
                价格：{formatPriceRangeLabel(state.minPrice, state.maxPrice)}
              </Tag>
              <button
                type="button"
                onClick={clearPrice}
                className="rounded-lg px-2 py-1 text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                清除筛选
              </button>
            </div>
          ) : null}

          {productsQuery.isPending ? (
            <ProductGridSkeleton count={8} className={SEARCH_GRID_CLASS} />
          ) : productsQuery.isError ? (
            <CatalogErrorState
              title="搜索失败"
              message={getErrorMessage(productsQuery.error)}
              onRetry={() => void productsQuery.refetch()}
              retrying={productsQuery.isFetching}
            />
          ) : list.length === 0 ? (
            <div className="space-y-6 sm:space-y-8">
              <div className="rounded-2xl border border-ink-200/70 bg-surface px-4 pb-5 shadow-xs sm:px-6">
                <Empty
                  icon="search"
                  title={`没有找到与「${state.keyword}」相关的商品`}
                  description="换个关键词试试，或者看看大家都在搜什么"
                  action={
                    activePrice ? (
                      <Button variant="outline" size="md" onClick={clearPrice}>
                        清除价格筛选
                      </Button>
                    ) : undefined
                  }
                />
                <div className="border-t border-ink-100 pt-4">
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                    <Icon name="trending-up" size={15} className="text-brand-500" />
                    大家都在搜
                  </h3>
                  <HotWordsInline
                    terms={hot}
                    loading={hotQuery.isPending}
                    error={hotQuery.isError ? getErrorMessage(hotQuery.error) : null}
                    retrying={hotQuery.isFetching}
                    onRetry={() => void hotQuery.refetch()}
                    onSelect={submitSearch}
                  />
                </div>
              </div>

              <RecommendBlock
                loading={recommendQuery.isPending}
                error={recommendQuery.isError ? getErrorMessage(recommendQuery.error) : null}
                retrying={recommendQuery.isFetching}
                onRetry={() => void recommendQuery.refetch()}
                products={recommendations}
              />
            </div>
          ) : (
            <div className={cn('transition-opacity', productsQuery.isFetching && 'opacity-60')}>
              <ProductGrid products={list} priorityCount={4} className={SEARCH_GRID_CLASS} />
            </div>
          )}

          {productsQuery.data && !productsQuery.isPlaceholderData && total > 0 ? (
            <div className="pt-1">
              <Pagination
                page={state.page}
                pageSize={state.size}
                total={total}
                showSizeChanger
                pageSizeOptions={SEARCH_PAGE_SIZE_OPTIONS}
                onChange={handlePageChange}
              />
            </div>
          ) : null}
        </section>
      )}

      <ConfirmDialog
        open={clearHistoryOpen}
        onClose={() => setClearHistoryOpen(false)}
        tone="warning"
        title="清空搜索历史？"
        description="清空后将删除本地保存的全部搜索记录，且无法恢复。"
        confirmText="清空"
        onConfirm={() => {
          setHistory([]);
          writeSearchHistory([]);
          toast.success('搜索历史已清空');
        }}
      />
    </div>
  );
}

export default SearchClient;
