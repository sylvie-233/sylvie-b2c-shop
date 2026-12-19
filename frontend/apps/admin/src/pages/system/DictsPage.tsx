import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  Icon,
  IconButton,
  SearchInput,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { DictTypeModal } from './components/DictTypeModal';
import { DictItemModal } from './components/DictItemModal';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import { ENABLE_STATUS_MAP, STICKY_ACTIONS_COLUMN, truncateText } from './components/systemMeta';

type DictTypeDto = components['schemas']['DictTypeDto'];
type DictItemDto = components['schemas']['DictItemDto'];

type TypeModalState = { mode: 'create' } | { mode: 'edit'; dictType: DictTypeDto } | null;
type ItemModalState = { mode: 'create' } | { mode: 'edit'; item: DictItemDto } | null;

const TYPE_QUERY_KEY = ['system', 'dict-types'] as const;
const itemQueryKey = (typeId: number) => ['system', 'dict-items', typeId] as const;

function TypeListSkeleton() {
  return (
    <div className="space-y-2 p-2" aria-busy="true" aria-label="正在加载字典类型">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="rounded-xl border border-ink-100 p-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-5 w-12" radius="md" />
          </div>
          <Skeleton className="mt-2 h-3 w-36" />
        </div>
      ))}
    </div>
  );
}

export default function DictsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('system:dict');

  const [typeKeyword, setTypeKeyword] = useState('');
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const [itemPage, setItemPage] = useState(1);
  const [itemSize, setItemSize] = useState(10);
  const [typeModal, setTypeModal] = useState<TypeModalState>(null);
  const [itemModal, setItemModal] = useState<ItemModalState>(null);
  const [deleteTypeTarget, setDeleteTypeTarget] = useState<DictTypeDto | null>(null);
  const [deleteItemTarget, setDeleteItemTarget] = useState<DictItemDto | null>(null);

  const typesQuery = useQuery({
    queryKey: TYPE_QUERY_KEY,
    queryFn: () => apiCall<DictTypeDto[]>(adminClient.GET('/api/admin/dicts')),
  });

  const allTypes = typesQuery.data ?? [];

  useEffect(() => {
    if (!typesQuery.data) return;
    setSelectedTypeId((prev) => {
      if (prev !== null && typesQuery.data.some((type) => type.id === prev)) return prev;
      return typesQuery.data[0]?.id ?? null;
    });
  }, [typesQuery.data]);

  const activeTypeId = useMemo(() => {
    if (selectedTypeId !== null && allTypes.some((type) => type.id === selectedTypeId)) {
      return selectedTypeId;
    }
    return allTypes[0]?.id ?? null;
  }, [allTypes, selectedTypeId]);

  const selectedType = useMemo(
    () => allTypes.find((type) => type.id === activeTypeId) ?? null,
    [allTypes, activeTypeId],
  );

  useEffect(() => {
    setItemPage(1);
  }, [activeTypeId]);

  const itemsQuery = useQuery({
    queryKey: ['system', 'dict-items', activeTypeId],
    queryFn: () =>
      apiCall<DictItemDto[]>(
        adminClient.GET('/api/admin/dicts/{id}/items', {
          params: { path: { id: activeTypeId as number } },
        }),
      ),
    enabled: activeTypeId !== null,
  });

  const filteredTypes = useMemo(() => {
    const kw = typeKeyword.trim().toLowerCase();
    if (!kw) return allTypes;
    return allTypes.filter(
      (type) =>
        type.name.toLowerCase().includes(kw) ||
        type.code.toLowerCase().includes(kw) ||
        type.remark.toLowerCase().includes(kw),
    );
  }, [allTypes, typeKeyword]);

  const invalidateTypes = () => {
    void queryClient.invalidateQueries({ queryKey: TYPE_QUERY_KEY });
  };

  const invalidateItems = () => {
    if (activeTypeId !== null) {
      void queryClient.invalidateQueries({ queryKey: itemQueryKey(activeTypeId) });
    }
    invalidateTypes();
  };

  const handleItemSaved = () => {
    if (itemModal?.mode === 'create') setItemPage(1);
    invalidateItems();
  };

  const handleRefresh = async () => {
    const typesResult = await typesQuery.refetch();
    const itemsResult =
      activeTypeId !== null ? await itemsQuery.refetch() : null;
    if (typesResult.isSuccess && (!itemsResult || itemsResult.isSuccess)) {
      toast.success('字典数据已刷新');
    } else {
      const error = typesResult.error ?? itemsResult?.error ?? null;
      toast.error(getErrorMessage(error, '刷新失败，请稍后重试'));
    }
  };

  const handleTypeSaved = (saved: DictTypeDto) => {
    const isCreate = typeModal?.mode === 'create';
    queryClient.setQueryData<DictTypeDto[]>(TYPE_QUERY_KEY, (prev) => {
      if (!prev) return prev;
      return isCreate
        ? [...prev, saved]
        : prev.map((type) => (type.id === saved.id ? saved : type));
    });
    if (isCreate) setSelectedTypeId(saved.id);
    invalidateTypes();
  };

  const handleDeleteType = async () => {
    if (!deleteTypeTarget) return;
    const target = deleteTypeTarget;
    try {
      await apiCall<unknown>(
        adminClient.DELETE('/api/admin/dicts/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`已删除字典类型「${target.name}」`);
      queryClient.removeQueries({ queryKey: itemQueryKey(target.id) });
      queryClient.setQueryData<DictTypeDto[]>(TYPE_QUERY_KEY, (prev) =>
        prev ? prev.filter((type) => type.id !== target.id) : prev,
      );
      if (selectedTypeId === target.id) setSelectedTypeId(null);
      invalidateTypes();
    } catch (error) {
      toast.error(getErrorMessage(error, '删除字典类型失败，请稍后重试'));
      throw error;
    }
  };

  const handleDeleteItem = async () => {
    if (!deleteItemTarget) return;
    const target = deleteItemTarget;
    try {
      await apiCall<unknown>(
        adminClient.DELETE('/api/admin/dict-items/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`已删除字典项「${target.label}」`);
      invalidateItems();
    } catch (error) {
      toast.error(getErrorMessage(error, '删除字典项失败，请稍后重试'));
      throw error;
    }
  };

  const itemColumns: DataTableColumn<DictItemDto>[] = [
    {
      key: 'label',
      title: '展示文案',
      render: (row) => <span className="font-medium text-ink-900">{row.label}</span>,
    },
    {
      key: 'value',
      title: '字典值',
      render: (row) => (
        <code className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-xs text-ink-700">
          {row.value}
        </code>
      ),
    },
    {
      key: 'sort',
      title: '排序',
      align: 'center',
      width: 80,
      render: (row) => <span className="text-sm text-ink-600 tabular-nums">{row.sort}</span>,
    },
    {
      key: 'status',
      title: '状态',
      render: (row) => <StatusBadge map={ENABLE_STATUS_MAP} value={row.status} size="sm" />,
    },
    {
      key: 'remark',
      title: '备注',
      render: (row) =>
        row.remark ? (
          <span className="block max-w-[260px] text-xs leading-5 text-ink-500" title={row.remark}>
            {truncateText(row.remark, 36)}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 112,
      ...STICKY_ACTIONS_COLUMN,
      render: (row) =>
        canManage ? (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setItemModal({ mode: 'edit', item: row })}
            >
              编辑
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setDeleteItemTarget(row)}
            >
              <span className="text-danger-600">删除</span>
            </Button>
          </div>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        ),
    },
  ];

  const items = itemsQuery.data ?? [];
  const itemTotal = items.length;
  const itemTotalPages = Math.max(1, Math.ceil(itemTotal / itemSize));
  const safeItemPage = Math.min(Math.max(1, itemPage), itemTotalPages);
  const pagedItems = useMemo(
    () => items.slice((safeItemPage - 1) * itemSize, safeItemPage * itemSize),
    [items, safeItemPage, itemSize],
  );
  const isSearchingTypes = typeKeyword.trim().length > 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="字典管理"
        description="维护系统枚举与业务字典：左侧选择字典类型，右侧管理其字典项；同类型下字典值唯一。"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={typesQuery.isFetching && !typesQuery.isLoading}
            onClick={() => void handleRefresh()}
          >
            刷新
          </Button>
        }
      />

      {typesQuery.isError && typesQuery.data ? (
        <StaleErrorBanner
          message={getErrorMessage(typesQuery.error)}
          onRetry={() => {
            void typesQuery.refetch();
            if (activeTypeId !== null) void itemsQuery.refetch();
          }}
          retrying={typesQuery.isFetching || itemsQuery.isFetching}
        />
      ) : null}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* 左侧：字典类型 */}
        <Card className="flex min-h-[520px] flex-col overflow-hidden">
          <CardHeader className="flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <CardTitle>字典类型</CardTitle>
              <CardDescription className="mt-0.5">
                {typesQuery.data
                  ? isSearchingTypes
                    ? `筛选 ${filteredTypes.length} / 共 ${allTypes.length} 个`
                    : `共 ${allTypes.length} 个类型`
                  : '加载中…'}
              </CardDescription>
            </div>
            {canManage ? (
              <Button
                size="sm"
                leftIcon={<Icon name="plus" size={14} />}
                onClick={() => setTypeModal({ mode: 'create' })}
              >
                新增类型
              </Button>
            ) : null}
          </CardHeader>

          <div className="border-b border-ink-100 px-4 py-3">
            <SearchInput
              value={typeKeyword}
              onChange={setTypeKeyword}
              placeholder="搜索类型名称 / 编码"
              aria-label="搜索字典类型"
              size="sm"
              maxLength={64}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2 xl:max-h-[calc(100dvh-260px)]">
            {typesQuery.isLoading ? (
              <TypeListSkeleton />
            ) : typesQuery.isError && !typesQuery.data ? (
              <div
                role="alert"
                className="m-1 space-y-2 rounded-xl border border-danger-200 bg-danger-50/60 p-3 text-xs text-danger-700"
              >
                <p className="flex items-start gap-1.5 leading-5">
                  <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
                  <span className="min-w-0 break-words">
                    字典类型加载失败：{getErrorMessage(typesQuery.error)}
                  </span>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  loading={typesQuery.isFetching}
                  onClick={() => void typesQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : filteredTypes.length === 0 ? (
              <Empty
                size="sm"
                icon={isSearchingTypes ? 'search' : 'book'}
                title={isSearchingTypes ? '未找到匹配的字典类型' : '暂无字典类型'}
                description={
                  isSearchingTypes
                    ? `没有名称或编码包含「${typeKeyword.trim()}」的类型`
                    : '点击「新增类型」创建第一个业务字典'
                }
                action={
                  isSearchingTypes ? (
                    <Button variant="outline" size="sm" onClick={() => setTypeKeyword('')}>
                      清空搜索
                    </Button>
                  ) : canManage ? (
                    <Button
                      size="sm"
                      leftIcon={<Icon name="plus" size={14} />}
                      onClick={() => setTypeModal({ mode: 'create' })}
                    >
                      新增类型
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="space-y-1">
                {filteredTypes.map((type) => {
                  const selected = type.id === activeTypeId;
                  return (
                    <li
                      key={type.id}
                      className={cn(
                        'flex items-start gap-1 rounded-xl border px-2 py-2 transition-colors',
                        selected
                          ? 'border-brand-300 bg-brand-50/70'
                          : 'border-transparent hover:bg-ink-50',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTypeId(type.id);
                          setItemPage(1);
                        }}
                        aria-current={selected ? 'true' : undefined}
                        className="min-w-0 flex-1 rounded-lg px-1.5 py-0.5 text-left focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              'truncate text-sm font-medium',
                              selected ? 'text-brand-700' : 'text-ink-900',
                            )}
                          >
                            {type.name}
                          </span>
                          <StatusBadge map={ENABLE_STATUS_MAP} value={type.status} size="sm" />
                        </span>
                        <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
                          <span className="truncate font-mono text-[11px] text-ink-400">
                            {type.code}
                          </span>
                          <span className="shrink-0">· {type.itemCount} 项</span>
                        </span>
                        {type.remark ? (
                          <span
                            className="mt-0.5 block truncate text-xs text-ink-400"
                            title={type.remark}
                          >
                            {type.remark}
                          </span>
                        ) : null}
                      </button>
                      {canManage ? (
                        <span className="flex shrink-0 items-center">
                          <IconButton
                            icon="edit"
                            label={`编辑 ${type.name}`}
                            size="sm"
                            variant="ghost"
                            onClick={() => setTypeModal({ mode: 'edit', dictType: type })}
                          />
                          <IconButton
                            icon="trash"
                            label={`删除 ${type.name}`}
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteTypeTarget(type)}
                          />
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        {/* 右侧：字典项 */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            {selectedType ? (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="truncate">{selectedType.name}</CardTitle>
                  <StatusBadge
                    map={ENABLE_STATUS_MAP}
                    value={selectedType.status}
                    size="sm"
                  />
                  <Tag tone="neutral" size="sm">
                    {selectedType.itemCount} 项
                  </Tag>
                </div>
                <CardDescription className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <code className="font-mono text-[11px] text-ink-400">{selectedType.code}</code>
                  {selectedType.remark ? <span>· {selectedType.remark}</span> : null}
                </CardDescription>
              </div>
            ) : (
              <div className="min-w-0">
                <CardTitle>字典数据项</CardTitle>
                <CardDescription className="mt-1">
                  请选择左侧字典类型查看与维护其下的字典项
                </CardDescription>
              </div>
            )}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {selectedType ? (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="refresh" size={14} />}
                  loading={itemsQuery.isFetching && !itemsQuery.isLoading}
                  onClick={() => void handleRefresh()}
                >
                  刷新
                </Button>
              ) : null}
              {canManage && selectedType ? (
                <Button
                  size="sm"
                  leftIcon={<Icon name="plus" size={14} />}
                  onClick={() => setItemModal({ mode: 'create' })}
                >
                  新增字典项
                </Button>
              ) : null}
            </div>
          </CardHeader>

          <CardContent>
            {activeTypeId === null ? (
              <Empty
                icon="book"
                title="请选择字典类型"
                description="从左侧选择一个字典类型后，可查看并维护其下的字典项"
                action={
                  canManage ? (
                    <Button
                      leftIcon={<Icon name="plus" size={15} />}
                      onClick={() => setTypeModal({ mode: 'create' })}
                    >
                      新增字典类型
                    </Button>
                  ) : undefined
                }
              />
            ) : itemsQuery.isLoading ? (
              <DataTable<DictItemDto>
                columns={itemColumns}
                data={[]}
                loading
                rowKey="id"
                showColumnSettings
                columnStorageKey="sylvie-admin-dict-items-columns"
                skeletonRows={6}
                minWidth={640}
              />
            ) : itemsQuery.isError && !itemsQuery.data ? (
              <QueryErrorState
                title="字典项加载失败"
                message={getErrorMessage(itemsQuery.error, '无法获取字典项，请稍后重试')}
                onRetry={() => void itemsQuery.refetch()}
                retrying={itemsQuery.isFetching}
              />
            ) : (
              <div className="space-y-3">
                {itemsQuery.isError ? (
                  <StaleErrorBanner
                    message={getErrorMessage(itemsQuery.error)}
                    onRetry={() => void itemsQuery.refetch()}
                    retrying={itemsQuery.isFetching}
                  />
                ) : null}
                <DataTable<DictItemDto>
                  columns={itemColumns}
                  data={pagedItems}
                  rowKey="id"
                  title={`字典项 · 共 ${items.length} 项`}
                  showColumnSettings
                  columnStorageKey="sylvie-admin-dict-items-columns"
                  skeletonRows={6}
                  minWidth={640}
                  pagination={
                    itemsQuery.data
                      ? {
                          page: safeItemPage,
                          size: itemSize,
                          total: itemTotal,
                          pageSizeOptions: [10, 20, 50, 100],
                          onChange: (nextPage, nextSize) => {
                            if (nextSize && nextSize !== itemSize) {
                              setItemSize(nextSize);
                              setItemPage(1);
                            } else {
                              setItemPage(nextPage);
                            }
                          },
                        }
                      : undefined
                  }
                  empty={
                    <Empty
                      size="sm"
                      icon="book"
                      title="暂无字典项"
                      description="该字典类型下还没有字典项，点击右上角「新增字典项」添加"
                      action={
                        canManage ? (
                          <Button
                            size="sm"
                            leftIcon={<Icon name="plus" size={14} />}
                            onClick={() => setItemModal({ mode: 'create' })}
                          >
                            新增字典项
                          </Button>
                        ) : undefined
                      }
                    />
                  }
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <DictTypeModal
        open={typeModal !== null}
        mode={typeModal?.mode ?? 'create'}
        dictType={typeModal?.mode === 'edit' ? typeModal.dictType : null}
        onClose={() => setTypeModal(null)}
        onSaved={handleTypeSaved}
      />

      <DictItemModal
        open={itemModal !== null}
        mode={itemModal?.mode ?? 'create'}
        dictTypeId={activeTypeId}
        typeName={selectedType?.name ?? ''}
        item={itemModal?.mode === 'edit' ? itemModal.item : null}
        onClose={() => setItemModal(null)}
        onSaved={handleItemSaved}
      />

      <ConfirmDialog
        open={deleteTypeTarget !== null}
        onClose={() => setDeleteTypeTarget(null)}
        tone="danger"
        title="确认删除字典类型？"
        description={
          deleteTypeTarget
            ? `将删除字典类型「${deleteTypeTarget.name}」（${deleteTypeTarget.code}）。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDeleteType}
      >
        <div className="space-y-2">
          <p>删除后该字典类型不可恢复，前台公开字典接口将不再返回其选项。</p>
          {deleteTypeTarget ? (
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
              当前包含字典项：
              <span className="font-medium text-ink-800">{deleteTypeTarget.itemCount}</span> 项。
            </p>
          ) : null}
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700">
            存在字典项时不可删除，请先删除其下全部字典项；若触发限制，后端会返回具体原因。
          </p>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={deleteItemTarget !== null}
        onClose={() => setDeleteItemTarget(null)}
        tone="danger"
        title="确认删除字典项？"
        description={
          deleteItemTarget
            ? `将从「${selectedType?.name ?? '当前字典类型'}」中删除「${deleteItemTarget.label}」（值：${deleteItemTarget.value}）。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDeleteItem}
      >
        <p>删除后不可恢复，引用该字典值的页面将不再展示该选项。</p>
      </ConfirmDialog>
    </div>
  );
}
