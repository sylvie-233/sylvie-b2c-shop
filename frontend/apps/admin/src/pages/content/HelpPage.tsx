import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  SearchInput,
  Select,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { HelpCategoryFormModal } from './components/HelpCategoryFormModal';
import { HelpArticleFormModal } from './components/HelpArticleFormModal';
import {
  FormErrorAlert,
  PUBLISH_STATUS,
  PUBLISH_STATUS_FILTER_OPTIONS,
  QueryErrorCard,
  RefreshErrorBanner,
  RowActionButton,
} from './components/shared';

type ArticleCategoryDto = components['schemas']['ArticleCategoryDto'];
type ArticleAdminDto = components['schemas']['ArticleAdminDto'];
type PageArticleAdminDto = components['schemas']['PageArticleAdminDto'];

const EMPTY_CATEGORIES: ArticleCategoryDto[] = [];

interface ArticleListQuery {
  categoryId?: number;
  keyword: string;
  status?: number;
  page: number;
  size: number;
}

async function fetchHelpArticles(params: ArticleListQuery): Promise<PageArticleAdminDto> {
  return apiCall<PageArticleAdminDto>(
    adminClient.GET('/api/admin/help/articles', {
      params: {
        query: {
          categoryId: params.categoryId,
          keyword: params.keyword || undefined,
          status: params.status,
          page: params.page,
          size: params.size,
        },
      },
    }),
  );
}

function htmlToExcerpt(html: string, maxLength = 48): string {
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

/** 帮助中心：左侧分类管理（筛选文章），右侧文章列表筛选、新增/编辑（HTML+预览）与删除。 */
export default function HelpPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('content:help');

  /* ------------------------------ 分类 ------------------------------ */
  const categoriesQuery = useQuery({
    queryKey: ['admin', 'help', 'categories'],
    queryFn: () =>
      apiCall<ArticleCategoryDto[]>(adminClient.GET('/api/admin/help/categories')),
    staleTime: 30_000,
  });

  const categories = categoriesQuery.data ?? EMPTY_CATEGORIES;
  const totalArticles = useMemo(
    () => categories.reduce((sum, category) => sum + category.articleCount, 0),
    [categories],
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId],
  );

  /* ------------------------------ 文章 ------------------------------ */
  const [articleDraft, setArticleDraft] = useState({ keyword: '', status: '' });
  const [articleQuery, setArticleQuery] = useState<ArticleListQuery>({
    categoryId: undefined,
    keyword: '',
    status: undefined,
    page: 1,
    size: 10,
  });

  const articlesQuery = useQuery({
    queryKey: ['admin', 'help', 'articles', articleQuery],
    queryFn: () => fetchHelpArticles(articleQuery),
    placeholderData: keepPreviousData,
  });

  const articlesData = articlesQuery.data;

  useEffect(() => {
    if (!articlesData) return;
    const totalPages = Math.max(1, Math.ceil(articlesData.total / articleQuery.size));
    if (articleQuery.page > totalPages) {
      setArticleQuery((prev) => ({ ...prev, page: totalPages }));
    }
  }, [articlesData, articleQuery.page, articleQuery.size]);

  // 分类列表刷新后，如当前选中的分类已不存在则自动回到全部文章
  useEffect(() => {
    if (selectedCategoryId === null || !categoriesQuery.data) return;
    if (!categoriesQuery.data.some((category) => category.id === selectedCategoryId)) {
      setSelectedCategoryId(null);
      setArticleQuery((prev) => ({ ...prev, categoryId: undefined, page: 1 }));
    }
  }, [categoriesQuery.data, selectedCategoryId]);

  const selectCategory = (id: number | null) => {
    setSelectedCategoryId(id);
    setArticleQuery((prev) => ({ ...prev, categoryId: id ?? undefined, page: 1 }));
  };

  const handleArticleSearch = () => {
    const keyword = articleDraft.keyword.trim();
    const status = articleDraft.status === '' ? undefined : Number(articleDraft.status);
    if (
      keyword === articleQuery.keyword &&
      status === articleQuery.status &&
      articleQuery.page === 1
    ) {
      void articlesQuery.refetch();
      return;
    }
    setArticleQuery((prev) => ({ ...prev, keyword, status, page: 1 }));
  };

  const handleArticleReset = () => {
    setArticleDraft({ keyword: '', status: '' });
    if (
      articleQuery.keyword === '' &&
      articleQuery.status === undefined &&
      articleQuery.page === 1
    ) {
      void articlesQuery.refetch();
      return;
    }
    setArticleQuery((prev) => ({ ...prev, keyword: '', status: undefined, page: 1 }));
  };

  /* ------------------------------ 弹窗与删除 ------------------------------ */
  const [categoryFormTarget, setCategoryFormTarget] = useState<{
    category: ArticleCategoryDto | null;
  } | null>(null);
  const [categoryDeleteTarget, setCategoryDeleteTarget] = useState<ArticleCategoryDto | null>(
    null,
  );
  const [categoryDeleteError, setCategoryDeleteError] = useState<string | null>(null);

  const [articleFormTarget, setArticleFormTarget] = useState<{
    article: ArticleAdminDto | null;
  } | null>(null);
  const [articleDeleteTarget, setArticleDeleteTarget] = useState<ArticleAdminDto | null>(null);
  const [articleDeleteError, setArticleDeleteError] = useState<string | null>(null);

  const handleCategoryDeleteConfirm = async () => {
    if (!categoryDeleteTarget) return;
    setCategoryDeleteError(null);
    const target = categoryDeleteTarget;
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/help/categories/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`分类「${target.name}」已删除`);
      if (selectedCategoryId === target.id) {
        selectCategory(null);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'categories'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'articles'] }),
      ]);
    } catch (error) {
      const message = getErrorMessage(error, '删除分类失败，请稍后重试');
      setCategoryDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleArticleDeleteConfirm = async () => {
    if (!articleDeleteTarget) return;
    setArticleDeleteError(null);
    const target = articleDeleteTarget;
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/help/articles/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`文章「${target.title}」已删除`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'articles'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'help', 'categories'] }),
      ]);
    } catch (error) {
      const message = getErrorMessage(error, '删除文章失败，请稍后重试');
      setArticleDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleRefreshAll = async () => {
    const [categoriesResult, articlesResult] = await Promise.all([
      categoriesQuery.refetch(),
      articlesQuery.refetch(),
    ]);
    if (categoriesResult.isSuccess && articlesResult.isSuccess) {
      toast.success('帮助中心数据已刷新');
    }
  };

  const hasActiveArticleFilter =
    articleQuery.categoryId !== undefined ||
    articleQuery.keyword !== '' ||
    articleQuery.status !== undefined;

  const articleColumns: DataTableColumn<ArticleAdminDto>[] = [
    {
      key: 'title',
      title: '标题',
      width: 200,
      render: (row) => {
        const excerpt = htmlToExcerpt(row.content);
        return (
          <p
            className="max-w-[180px] truncate font-medium text-ink-900"
            title={excerpt ? `${row.title} — ${excerpt}` : row.title}
          >
            {row.title}
          </p>
        );
      },
    },
    {
      key: 'categoryName',
      title: '分类',
      width: 92,
      render: (row) =>
        row.categoryName ? (
          <Tag tone="neutral" variant="soft" size="sm" className="max-w-[80px]">
            <span className="truncate">{row.categoryName}</span>
          </Tag>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 48,
      align: 'center',
      render: (row) => <span className="text-ink-700">{row.sort}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={PUBLISH_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'viewCount',
      title: '浏览量',
      width: 64,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => row.viewCount.toLocaleString('zh-CN'),
    },
    {
      key: 'publishedAt',
      title: '发布时间',
      width: 88,
      render: (row) => {
        if (!row.publishedAt) {
          return <span className="text-xs text-ink-400">未发布</span>;
        }
        const full = formatDateTime(row.publishedAt);
        const [datePart, timePart] = full.split(' ');
        return (
          <span
            className="flex flex-col text-xs leading-5 whitespace-nowrap text-ink-600"
            title={full}
          >
            <span>{datePart}</span>
            <span className="text-ink-400">{timePart}</span>
          </span>
        );
      },
    },
    {
      key: 'actions',
      title: '操作',
      width: 126,
      render: (row) =>
        canManage ? (
          <div className="flex flex-wrap items-center gap-1">
            <RowActionButton
              icon="edit"
              onClick={() => setArticleFormTarget({ article: row })}
            >
              编辑
            </RowActionButton>
            <RowActionButton
              icon="trash"
              danger
              onClick={() => {
                setArticleDeleteError(null);
                setArticleDeleteTarget(row);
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
        title="帮助中心"
        description="管理帮助分类与文章（支持 HTML 正文预览、发布状态与浏览量展示）"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={categoriesQuery.isFetching || articlesQuery.isFetching}
            onClick={() => void handleRefreshAll()}
          >
            刷新
          </Button>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        {/* 左侧：分类列表 */}
        <Card className="min-w-0">
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>帮助分类</CardTitle>
              <CardDescription className="mt-1">
                共 {categories.length} 个分类 · {totalArticles} 篇文章
              </CardDescription>
            </div>
            {canManage ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Icon name="plus" size={14} />}
                onClick={() => setCategoryFormTarget({ category: null })}
              >
                新增
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="p-3">
            {categoriesQuery.isLoading ? (
              <div className="space-y-2 p-1">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-9 w-full" radius="lg" />
                ))}
              </div>
            ) : categoriesQuery.isError && !categoriesQuery.data ? (
              <div className="space-y-2 rounded-xl border border-danger-200 bg-danger-50 p-3">
                <div className="flex items-start gap-2 text-xs leading-5 text-danger-700">
                  <Icon name="alert-circle" size={15} className="mt-0.5 shrink-0" />
                  <span className="break-words">
                    {getErrorMessage(categoriesQuery.error, '无法加载帮助分类')}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  loading={categoriesQuery.isFetching}
                  leftIcon={<Icon name="refresh" size={13} />}
                  onClick={() => void categoriesQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                {categoriesQuery.isError ? (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-warning-200 bg-warning-50 px-2.5 py-2 text-xs text-warning-700">
                    <span>刷新失败，显示缓存数据</span>
                    <button
                      type="button"
                      className="font-medium underline underline-offset-2"
                      onClick={() => void categoriesQuery.refetch()}
                    >
                      重试
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => selectCategory(null)}
                  aria-pressed={selectedCategoryId === null}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                    selectedCategoryId === null
                      ? 'bg-brand-50 font-medium text-brand-700'
                      : 'text-ink-700 hover:bg-ink-50',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon
                      name="list"
                      size={15}
                      className={selectedCategoryId === null ? 'text-brand-600' : 'text-ink-400'}
                    />
                    全部文章
                  </span>
                  <span
                    className={cn(
                      'rounded-md px-1.5 py-0.5 text-[11px] tabular-nums',
                      selectedCategoryId === null
                        ? 'bg-brand-100 text-brand-700'
                        : 'bg-ink-100 text-ink-500',
                    )}
                  >
                    {totalArticles}
                  </span>
                </button>

                {categories.map((category) => {
                  const active = selectedCategoryId === category.id;
                  return (
                    <div
                      key={category.id}
                      className={cn(
                        'flex items-center gap-0.5 rounded-xl pr-1 transition-colors',
                        active ? 'bg-brand-50' : 'hover:bg-ink-50',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => selectCategory(category.id)}
                        aria-pressed={active}
                        className={cn(
                          'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none',
                          active ? 'font-medium text-brand-700' : 'text-ink-700',
                        )}
                      >
                        <Icon
                          name="folder"
                          size={15}
                          className={active ? 'shrink-0 text-brand-600' : 'shrink-0 text-ink-400'}
                        />
                        <span className="min-w-0 flex-1 truncate" title={category.name}>
                          {category.name}
                        </span>
                        {category.status === 0 ? (
                          <Tag tone="neutral" variant="soft" size="sm">
                            停用
                          </Tag>
                        ) : null}
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.5 text-[11px] tabular-nums',
                            active
                              ? 'bg-brand-100 text-brand-700'
                              : 'bg-ink-100 text-ink-500',
                          )}
                          title={`${category.articleCount} 篇文章`}
                        >
                          {category.articleCount}
                        </span>
                      </button>
                      {canManage ? (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            title="编辑分类"
                            aria-label={`编辑分类 ${category.name}`}
                            onClick={() => setCategoryFormTarget({ category })}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                          >
                            <Icon name="edit" size={13} />
                          </button>
                          <button
                            type="button"
                            title="删除分类"
                            aria-label={`删除分类 ${category.name}`}
                            onClick={() => {
                              setCategoryDeleteError(null);
                              setCategoryDeleteTarget(category);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-danger-50 hover:text-danger-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                          >
                            <Icon name="trash" size={13} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                {categories.length === 0 ? (
                  <Empty
                    size="sm"
                    icon="folder"
                    title="暂无帮助分类"
                    description="创建分类后即可按分类组织帮助文章"
                    action={
                      canManage ? (
                        <Button
                          size="sm"
                          leftIcon={<Icon name="plus" size={14} />}
                          onClick={() => setCategoryFormTarget({ category: null })}
                        >
                          新增分类
                        </Button>
                      ) : undefined
                    }
                  />
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 右侧：文章筛选与列表 */}
        <div className="min-w-0 space-y-4">
          <FilterBar
            onSearch={handleArticleSearch}
            onReset={handleArticleReset}
            loading={articlesQuery.isFetching}
          >
            <FormField label="关键词" htmlFor="help-article-keyword">
              <SearchInput
                id="help-article-keyword"
                value={articleDraft.keyword}
                onChange={(value) => setArticleDraft((prev) => ({ ...prev, keyword: value }))}
                placeholder="文章标题关键词"
              />
            </FormField>
            <FormField label="状态" htmlFor="help-article-status-filter">
              <Select
                id="help-article-status-filter"
                options={PUBLISH_STATUS_FILTER_OPTIONS}
                value={articleDraft.status}
                onChange={(event) =>
                  setArticleDraft((prev) => ({ ...prev, status: event.target.value }))
                }
              />
            </FormField>
          </FilterBar>

          {articlesQuery.isError && !articlesData ? (
            <QueryErrorCard
              title="文章列表加载失败"
              message={getErrorMessage(articlesQuery.error, '无法获取帮助文章，请稍后重试')}
              onRetry={() => void articlesQuery.refetch()}
              retrying={articlesQuery.isFetching}
            />
          ) : (
            <>
              {articlesQuery.isError && articlesData ? (
                <RefreshErrorBanner
                  message={getErrorMessage(articlesQuery.error)}
                  onRetry={() => void articlesQuery.refetch()}
                  retrying={articlesQuery.isFetching}
                />
              ) : null}

              <Card className="min-w-0 p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base leading-6 font-semibold text-ink-900">
                      帮助文章
                      {articlesData ? (
                        <span className="ml-1.5 text-sm font-normal text-ink-500">
                          共 {articlesData.total} 篇
                        </span>
                      ) : null}
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-500">
                      {selectedCategory
                        ? `当前分类：${selectedCategory.name}`
                        : '当前展示全部帮助文章'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCategory ? (
                      <Tag
                        tone="brand"
                        variant="soft"
                        size="sm"
                        closable
                        onClose={() => selectCategory(null)}
                      >
                        分类：{selectedCategory.name}
                      </Tag>
                    ) : null}
                    {canManage ? (
                      <Button
                        leftIcon={<Icon name="plus" size={15} />}
                        disabled={categories.length === 0}
                        title={categories.length === 0 ? '请先创建帮助分类' : undefined}
                        onClick={() => setArticleFormTarget({ article: null })}
                      >
                        新增文章
                      </Button>
                    ) : null}
                  </div>
                </div>

                <DataTable
                  columns={articleColumns}
                  data={articlesData?.list ?? []}
                  rowKey="id"
                  loading={articlesQuery.isLoading}
                  minWidth={700}
                  tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
                  skeletonRows={6}
                  showColumnSettings
                  columnStorageKey="admin-help-articles-columns"
                  pagination={{
                    page: articleQuery.page,
                    size: articleQuery.size,
                    total: articlesData?.total ?? 0,
                    onChange: (nextPage, nextSize) =>
                      setArticleQuery((prev) => ({
                        ...prev,
                        page: nextSize && nextSize !== prev.size ? 1 : nextPage,
                        size: nextSize ?? prev.size,
                      })),
                    pageSizeOptions: [10, 20, 50],
                  }}
                  empty={
                    <Empty
                      icon="book-open"
                      title={
                        hasActiveArticleFilter ? '没有符合条件的文章' : '还没有帮助文章'
                      }
                      description={
                        hasActiveArticleFilter
                          ? '试试调整关键词、状态或切换左侧分类，或重置查询条件'
                          : categories.length === 0
                            ? '请先创建帮助分类，再新增文章'
                            : canManage
                              ? '新增文章并发布后，将在前台帮助中心展示'
                              : '暂无文章数据，请稍后再试'
                      }
                      action={
                        canManage && categories.length > 0 && !hasActiveArticleFilter ? (
                          <Button
                            leftIcon={<Icon name="plus" size={15} />}
                            onClick={() => setArticleFormTarget({ article: null })}
                          >
                            新增文章
                          </Button>
                        ) : undefined
                      }
                    />
                  }
                />
              </Card>
            </>
          )}
        </div>
      </div>

      {categoryFormTarget ? (
        <HelpCategoryFormModal
          key={categoryFormTarget.category ? categoryFormTarget.category.id : 'create'}
          category={categoryFormTarget.category}
          onClose={() => setCategoryFormTarget(null)}
        />
      ) : null}

      {articleFormTarget ? (
        <HelpArticleFormModal
          key={articleFormTarget.article ? articleFormTarget.article.id : `create-${selectedCategoryId ?? 'all'}`}
          article={articleFormTarget.article}
          categories={categories}
          defaultCategoryId={selectedCategoryId}
          onClose={() => setArticleFormTarget(null)}
        />
      ) : null}

      <ConfirmDialog
        open={categoryDeleteTarget !== null}
        onClose={() => {
          setCategoryDeleteTarget(null);
          setCategoryDeleteError(null);
        }}
        title="确认删除帮助分类？"
        description={
          categoryDeleteTarget
            ? categoryDeleteTarget.articleCount > 0
              ? `分类「${categoryDeleteTarget.name}」下仍有 ${categoryDeleteTarget.articleCount} 篇文章，需先移走或删除文章后才能删除分类。`
              : `删除分类「${categoryDeleteTarget.name}」后不可恢复，前台帮助中心将不再展示该分类。`
            : undefined
        }
        tone="danger"
        confirmText="确认删除"
        onConfirm={handleCategoryDeleteConfirm}
      >
        {categoryDeleteError ? <FormErrorAlert message={categoryDeleteError} /> : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={articleDeleteTarget !== null}
        onClose={() => {
          setArticleDeleteTarget(null);
          setArticleDeleteError(null);
        }}
        title="确认删除文章？"
        description={
          articleDeleteTarget
            ? `删除文章「${articleDeleteTarget.title}」后，前台帮助中心将不再展示，且不可恢复。`
            : undefined
        }
        tone="danger"
        confirmText="确认删除"
        onConfirm={handleArticleDeleteConfirm}
      >
        {articleDeleteError ? <FormErrorAlert message={articleDeleteError} /> : null}
      </ConfirmDialog>
    </div>
  );
}
