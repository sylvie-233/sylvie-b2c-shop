import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Empty,
  Icon,
  Skeleton,
  StatusBadge,
  Tag,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import {
  CATEGORY_LEVEL_LABEL,
  PRODUCT_ERROR_CODES,
  flattenCategoryTree,
  type AdminCategoryNodeDto,
} from './components/catalog';
import { CategoryFormModal, type CategoryModalState } from './components/CategoryFormModal';
import { InlineErrorBanner, QueryErrorCard } from './components/QueryFeedback';

const EMPTY_TREE: AdminCategoryNodeDto[] = [];

interface VisibleRow {
  node: AdminCategoryNodeDto;
  siblings: AdminCategoryNodeDto[];
  index: number;
}

function findNodeSiblings(nodes: AdminCategoryNodeDto[], targetId: number): AdminCategoryNodeDto[] | null {
  for (const node of nodes) {
    if (node.id === targetId) return nodes;
    if (node.children.length > 0) {
      const found = findNodeSiblings(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

function maxSort(nodes: AdminCategoryNodeDto[]): number {
  return nodes.reduce((max, node) => Math.max(max, node.sort), 0);
}

function levelTone(level: number): 'brand' | 'info' | 'neutral' {
  if (level === 1) return 'brand';
  if (level === 2) return 'info';
  return 'neutral';
}

function TreeSkeleton() {
  return (
    <Card>
      <CardHeader>
        <div className="space-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-64" />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {Array.from({ length: 7 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3"
            style={{ paddingLeft: `${(index % 2) * 24}px` }}
          >
            <Skeleton className="h-6 w-6" radius="lg" />
            <Skeleton className="h-7 w-7" radius="lg" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-14" radius="lg" />
            <Skeleton className="ml-auto h-7 w-48" radius="lg" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** 类目管理：多级类目树展开/收起、新增（一级/子级）、编辑、同级上移/下移与删除。 */
export default function CategoriesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('category:manage');

  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(() => new Set());
  const [modalState, setModalState] = useState<CategoryModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryNodeDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<{ id: number; direction: 'up' | 'down' } | null>(null);

  const treeQuery = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/categories/tree')),
    retry: 1,
  });

  const tree = treeQuery.data ?? EMPTY_TREE;
  const flat = useMemo(() => flattenCategoryTree(tree), [tree]);

  const visibleRows = useMemo<VisibleRow[]>(() => {
    const result: VisibleRow[] = [];
    const walk = (nodes: AdminCategoryNodeDto[]) => {
      nodes.forEach((node, index) => {
        result.push({ node, siblings: nodes, index });
        if (node.children.length > 0 && !collapsedIds.has(node.id)) {
          walk(node.children);
        }
      });
    };
    walk(tree);
    return result;
  }, [tree, collapsedIds]);

  const parentIds = useMemo(
    () => flat.filter((item) => item.hasChildren).map((item) => item.id),
    [flat],
  );
  const collapsedParentCount = parentIds.filter((id) => collapsedIds.has(id)).length;
  const allCollapsed = parentIds.length > 0 && collapsedParentCount === parentIds.length;

  const toggleNode = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRefresh = async () => {
    const result = await treeQuery.refetch();
    if (result.isSuccess) toast.success('类目树已刷新');
  };

  const openCreate = (parent?: AdminCategoryNodeDto) => {
    if (parent) {
      const siblings = findNodeSiblings(tree, parent.id) ?? [];
      setModalState({
        mode: 'create',
        parentId: parent.id,
        parentName: parent.name,
        level: parent.level + 1,
        defaultSort: maxSort(siblings) + 1,
      });
    } else {
      setModalState({
        mode: 'create',
        parentId: 0,
        parentName: '顶级',
        level: 1,
        defaultSort: maxSort(tree) + 1,
      });
    }
  };

  const openEdit = (node: AdminCategoryNodeDto) => {
    const parent = node.parentId === 0 ? undefined : flat.find((item) => item.id === node.parentId);
    setModalState({
      mode: 'edit',
      node,
      parentName: parent ? parent.name : node.parentId === 0 ? '顶级' : `#${node.parentId}`,
    });
  };

  const handleSaved = (_saved: AdminCategoryNodeDto, ctx: CategoryModalState) => {
    if (ctx.mode === 'create' && ctx.parentId !== 0) {
      setCollapsedIds((prev) => {
        if (!prev.has(ctx.parentId)) return prev;
        const next = new Set(prev);
        next.delete(ctx.parentId);
        return next;
      });
    }
    setModalState(null);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
  };

  const handleMove = async (
    node: AdminCategoryNodeDto,
    siblings: AdminCategoryNodeDto[],
    index: number,
    delta: -1 | 1,
  ) => {
    if (sorting) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;
    const reordered = [...siblings];
    const current = reordered[index];
    const target = reordered[targetIndex];
    if (!current || !target) return;
    reordered[index] = target;
    reordered[targetIndex] = current;
    const items = reordered.map((item, idx) => ({ id: item.id, sort: idx + 1 }));

    setSorting({ id: node.id, direction: delta < 0 ? 'up' : 'down' });
    try {
      await apiCall(
        adminClient.PUT('/api/admin/categories/sort', {
          body: { items },
        }),
      );
      toast.success(`类目「${node.name}」已${delta < 0 ? '上移' : '下移'}`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '调整类目顺序失败，请稍后重试'));
    } finally {
      setSorting(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/categories/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`类目「${deleteTarget.name}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    } catch (error) {
      const code = getApiErrorCode(error);
      const message =
        code === PRODUCT_ERROR_CODES.CATEGORY_HAS_CHILDREN
          ? '该类目下存在子类目，请先删除子类目后再试'
          : code === PRODUCT_ERROR_CODES.CATEGORY_HAS_PRODUCTS
            ? '该类目下存在关联商品，无法删除'
            : getErrorMessage(error, '删除类目失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const addButton = canManage ? (
    <Button leftIcon={<Icon name="plus" size={15} />} onClick={() => openCreate()}>
      新增一级类目
    </Button>
  ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="类目管理"
        description={
          treeQuery.data
            ? `共 ${flat.length} 个类目 · 最多支持三级，同级按排序值升序展示`
            : '维护多级商品类目与展示排序'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={treeQuery.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {addButton}
          </>
        }
      />

      {treeQuery.isLoading ? (
        <TreeSkeleton />
      ) : treeQuery.isError && !treeQuery.data ? (
        <QueryErrorCard
          title="类目树加载失败"
          message={getErrorMessage(treeQuery.error, '无法获取类目树，请稍后重试')}
          code={getApiErrorCode(treeQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={treeQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {treeQuery.isError ? (
            <InlineErrorBanner
              message={`刷新失败：${getErrorMessage(treeQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={treeQuery.isFetching}
            />
          ) : null}

          <Card>
            <CardHeader className="flex-wrap">
              <div className="min-w-0">
                <CardTitle>类目树</CardTitle>
                <CardDescription className="mt-1">
                  点击箭头展开或收起子类目；同级类目可通过上移/下移调整展示顺序
                </CardDescription>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="chevron-down" size={14} />}
                  disabled={parentIds.length === 0 || collapsedParentCount === 0}
                  onClick={() => setCollapsedIds(new Set())}
                >
                  展开全部
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="chevron-up" size={14} />}
                  disabled={parentIds.length === 0 || allCollapsed}
                  onClick={() => setCollapsedIds(new Set(parentIds))}
                >
                  收起全部
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {tree.length === 0 ? (
                <Empty
                  icon="folder"
                  title="暂无类目"
                  description={
                    canManage
                      ? '创建一级类目开始搭建商品分类体系，最多支持三级'
                      : '尚未配置任何商品类目'
                  }
                  action={
                    canManage ? (
                      <Button
                        size="sm"
                        leftIcon={<Icon name="plus" size={14} />}
                        onClick={() => openCreate()}
                      >
                        新增一级类目
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <div className="min-w-[880px] divide-y divide-ink-100">
                    {visibleRows.map(({ node, siblings, index }) => {
                      const hasChildren = node.children.length > 0;
                      const expanded = hasChildren && !collapsedIds.has(node.id);
                      const isSorting = sorting?.id === node.id;
                      const canMove = canManage && siblings.length > 1;
                      return (
                        <div
                          key={node.id}
                          className="flex items-center gap-2 py-2.5 pr-4 transition-colors hover:bg-ink-50/70"
                          style={{ paddingLeft: 16 + (node.level - 1) * 24 }}
                        >
                          {hasChildren ? (
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-label={expanded ? `收起 ${node.name}` : `展开 ${node.name}`}
                              onClick={() => toggleNode(node.id)}
                              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                            >
                              <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={15} />
                            </button>
                          ) : (
                            <span className="h-6 w-6 shrink-0" aria-hidden="true" />
                          )}

                          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink-100 bg-ink-50">
                            {node.iconUrl ? (
                              <img
                                src={node.iconUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Icon name="folder" size={15} className="text-ink-400" />
                            )}
                          </span>

                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className="truncate text-sm font-medium text-ink-900"
                              title={node.name}
                            >
                              {node.name}
                            </span>
                            <Tag tone={levelTone(node.level)} size="sm">
                              {CATEGORY_LEVEL_LABEL[node.level] ?? `${node.level} 级`}
                            </Tag>
                            <StatusBadge
                              size="sm"
                              label={node.isShow ? '前台展示' : '前台隐藏'}
                              tone={node.isShow ? 'success' : 'neutral'}
                            />
                            <span className="font-mono text-[11px] text-ink-400">#{node.id}</span>
                            <span className="text-xs text-ink-500">排序 {node.sort}</span>
                            {hasChildren ? (
                              <span className="text-xs text-ink-500">
                                · {node.children.length} 个子类目
                              </span>
                            ) : null}
                          </div>

                          {canManage ? (
                            <div className="ml-auto flex shrink-0 items-center gap-0.5">
                              {node.level < 3 ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  leftIcon={<Icon name="plus" size={13} />}
                                  onClick={() => openCreate(node)}
                                >
                                  子类目
                                </Button>
                              ) : null}
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                leftIcon={<Icon name="edit" size={13} />}
                                onClick={() => openEdit(node)}
                              >
                                编辑
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                leftIcon={<Icon name="chevron-up" size={13} />}
                                loading={isSorting && sorting?.direction === 'up'}
                                disabled={!canMove || sorting !== null || index === 0}
                                onClick={() => void handleMove(node, siblings, index, -1)}
                              >
                                上移
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                leftIcon={<Icon name="chevron-down" size={13} />}
                                loading={isSorting && sorting?.direction === 'down'}
                                disabled={
                                  !canMove || sorting !== null || index === siblings.length - 1
                                }
                                onClick={() => void handleMove(node, siblings, index, 1)}
                              >
                                下移
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                                leftIcon={<Icon name="trash" size={13} />}
                                disabled={sorting !== null}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(node);
                                }}
                              >
                                删除
                              </Button>
                            </div>
                          ) : (
                            <span className="ml-auto shrink-0 text-xs text-ink-400">只读</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {modalState ? (
        <CategoryFormModal
          state={modalState}
          onClose={() => setModalState(null)}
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
        title="确认删除类目？"
        description={
          deleteTarget
            ? `「${deleteTarget.name}」删除后不可恢复；存在子类目或关联商品时无法删除。`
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
