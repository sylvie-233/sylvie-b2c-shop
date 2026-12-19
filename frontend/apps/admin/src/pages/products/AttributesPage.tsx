import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  Button,
  Card,
  ConfirmDialog,
  Empty,
  FormField,
  Icon,
  Select,
  Skeleton,
  StatusBadge,
  Tag,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import {
  ATTRIBUTE_INPUT_TYPE_LABEL,
  ATTRIBUTE_INPUT_TYPE_TONE,
  ENABLE_STATUS,
  buildCategoryOptions,
  findFirstLeafCategory,
  flattenCategoryTree,
  type CategoryAttributeDto,
} from './components/catalog';
import { AttributeFormModal } from './components/AttributeFormModal';
import { InlineErrorBanner, QueryErrorCard } from './components/QueryFeedback';

const EMPTY_ATTRS: CategoryAttributeDto[] = [];

function AttributesSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index} className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-56" />
            </div>
            <Skeleton className="h-7 w-24" radius="lg" />
          </div>
          <Skeleton className="mt-4 h-20 w-full" radius="xl" />
        </Card>
      ))}
    </div>
  );
}

/** 属性管理：按类目（默认三级类目）维护属性、录入方式、筛选/参数标记与可选值。 */
export default function AttributesPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();

  const canManage = hasPerm('attribute:manage');
  const canViewCategories = hasPerm('category:view');

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [formTarget, setFormTarget] = useState<{ attribute: CategoryAttributeDto | null } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<CategoryAttributeDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/categories/tree')),
    retry: 1,
  });

  const flat = useMemo(
    () => flattenCategoryTree(categoriesQuery.data ?? []),
    [categoriesQuery.data],
  );

  const firstLeaf = useMemo(() => findFirstLeafCategory(flat), [flat]);

  // 默认选中第一个三级类目；若选中的类目被删除/不存在则回退
  const activeCategoryId =
    selectedCategoryId !== null && flat.some((item) => item.id === selectedCategoryId)
      ? selectedCategoryId
      : (firstLeaf?.id ?? flat[0]?.id ?? null);

  const activeCategory = useMemo(
    () => flat.find((item) => item.id === activeCategoryId),
    [activeCategoryId, flat],
  );

  const categoryOptions = useMemo(
    () =>
      buildCategoryOptions(flat).map((item) => ({
        value: String(item.value),
        label: item.label,
      })),
    [flat],
  );

  const attrsQuery = useQuery({
    queryKey: ['admin', 'attributes', 'category', activeCategoryId],
    queryFn: () => {
      if (activeCategoryId === null) {
        return Promise.reject(new Error('未选择类目'));
      }
      return apiCall(
        adminClient.GET('/api/admin/attributes', { params: { query: { categoryId: activeCategoryId } } }),
      );
    },
    enabled: activeCategoryId !== null,
    retry: 1,
  });

  const attributes = attrsQuery.data ?? EMPTY_ATTRS;
  const isRefreshing = categoriesQuery.isFetching || attrsQuery.isFetching;

  const handleRefresh = async () => {
    if (activeCategoryId === null) {
      const result = await categoriesQuery.refetch();
      if (result.isSuccess) toast.success('类目已刷新');
      return;
    }
    const result = await attrsQuery.refetch();
    if (result.isSuccess) toast.success('属性列表已刷新');
  };

  const handleSaved = (saved: CategoryAttributeDto) => {
    setFormTarget(null);
    if (saved.categoryId !== activeCategoryId) {
      setSelectedCategoryId(saved.categoryId);
    }
    void queryClient.invalidateQueries({ queryKey: ['admin', 'attributes'] });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/attributes/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`属性「${deleteTarget.name}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'attributes'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除属性失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const openCreate = () => setFormTarget({ attribute: null });

  const deleteDialog = (
    <ConfirmDialog
      open={deleteTarget !== null}
      onClose={() => {
        setDeleteTarget(null);
        setDeleteError(null);
      }}
      tone="danger"
      title="确认删除属性？"
      description={
        deleteTarget
          ? `「${deleteTarget.name}」删除后不可恢复；商品中已填写的该属性值将不再展示。`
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
  );

  const formModal = formTarget ? (
    <AttributeFormModal
      key={formTarget.attribute ? `edit-${formTarget.attribute.id}` : 'create'}
      attribute={formTarget.attribute}
      categories={flat}
      defaultCategoryId={activeCategoryId}
      onClose={() => setFormTarget(null)}
      onSaved={handleSaved}
    />
  ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="属性管理"
        description={
          activeCategory
            ? `当前类目：${activeCategory.path} · 属性用于商品参数展示与前台筛选`
            : '按类目维护商品属性、可选值与前台筛选条件'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={isRefreshing}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                disabled={flat.length === 0}
                onClick={openCreate}
              >
                新增属性
              </Button>
            ) : null}
          </>
        }
      />

      {categoriesQuery.isLoading ? (
        <div className="space-y-4">
          <Card padding="sm">
            <div className="flex items-center gap-4">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-10 w-72" radius="xl" />
            </div>
          </Card>
          <AttributesSkeleton />
        </div>
      ) : categoriesQuery.isError && !categoriesQuery.data ? (
        <QueryErrorCard
          title="类目加载失败"
          message={getErrorMessage(categoriesQuery.error, '无法获取类目树，请稍后重试')}
          code={getApiErrorCode(categoriesQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={isRefreshing}
        />
      ) : flat.length === 0 ? (
        <Card>
          <Empty
            icon="folder"
            title="暂无可选类目"
            description="类目属性需挂载在类目下，请先在类目管理中创建三级类目后再配置属性。"
            action={
              canViewCategories ? (
                <Button
                  size="sm"
                  leftIcon={<Icon name="folder" size={14} />}
                  onClick={() => navigate('/products/categories')}
                >
                  前往类目管理
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          <Card padding="sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <FormField
                label="选择类目"
                htmlFor="attribute-category-select"
                className="w-full sm:max-w-lg"
                hint="默认选中第一个三级类目，可按需切换其他类目"
              >
                <Select
                  id="attribute-category-select"
                  value={activeCategoryId !== null ? String(activeCategoryId) : ''}
                  options={categoryOptions}
                  placeholder="请选择类目"
                  onChange={(event) => {
                    const next = event.target.value;
                    if (next) setSelectedCategoryId(Number(next));
                  }}
                />
              </FormField>
              <div className="flex items-center gap-2 pb-1 text-xs text-ink-500">
                <Icon name="sliders" size={14} className="text-ink-400" />
                {activeCategoryId !== null ? (
                  <span>
                    当前类目共{' '}
                    <span className="font-semibold text-ink-800">{attributes.length}</span> 个属性
                  </span>
                ) : (
                  <span>请选择类目</span>
                )}
              </div>
            </div>
          </Card>

          {attrsQuery.isError && attributes.length > 0 ? (
            <InlineErrorBanner
              message={`属性刷新失败：${getErrorMessage(attrsQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={isRefreshing}
            />
          ) : null}

          {activeCategoryId === null ? (
            <Card>
              <Empty
                size="sm"
                icon="sliders"
                title="请选择类目"
                description="选择类目后即可查看并维护该类目的属性"
              />
            </Card>
          ) : attrsQuery.isLoading ? (
            <AttributesSkeleton />
          ) : attrsQuery.isError && !attrsQuery.data ? (
            <QueryErrorCard
              title="属性列表加载失败"
              message={getErrorMessage(attrsQuery.error, '无法获取类目属性，请稍后重试')}
              code={getApiErrorCode(attrsQuery.error)}
              onRetry={() => void handleRefresh()}
              retrying={isRefreshing}
            />
          ) : attributes.length === 0 ? (
            <Card>
              <Empty
                icon="sliders"
                title="该类目暂无属性"
                description={
                  canManage
                    ? '为该类目添加属性后，可在编辑商品时填写参数值，并用于前台列表筛选'
                    : '该类目尚未配置任何属性'
                }
                action={
                  canManage ? (
                    <Button
                      size="sm"
                      leftIcon={<Icon name="plus" size={14} />}
                      onClick={openCreate}
                    >
                      新增属性
                    </Button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {attributes.map((attr) => (
                <Card key={attr.id} className="flex min-w-0 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold break-words text-ink-900">
                          {attr.name}
                        </h3>
                        <StatusBadge map={ENABLE_STATUS} value={attr.status} size="sm" />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Tag
                          tone={ATTRIBUTE_INPUT_TYPE_TONE[attr.inputType] ?? 'neutral'}
                          size="sm"
                        >
                          {ATTRIBUTE_INPUT_TYPE_LABEL[attr.inputType] ?? '未知方式'}
                        </Tag>
                        <Tag
                          tone={attr.isFilter ? 'info' : 'neutral'}
                          variant={attr.isFilter ? 'soft' : 'outline'}
                          size="sm"
                        >
                          {attr.isFilter ? '可筛选' : '不筛选'}
                        </Tag>
                        <Tag
                          tone={attr.isParam ? 'success' : 'neutral'}
                          variant={attr.isParam ? 'soft' : 'outline'}
                          size="sm"
                        >
                          {attr.isParam ? '商品参数' : '非参数'}
                        </Tag>
                        <span className="text-[11px] text-ink-400">
                          排序 {attr.sort} · #{attr.id}
                        </span>
                      </div>
                    </div>
                    {canManage ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          leftIcon={<Icon name="edit" size={13} />}
                          onClick={() => setFormTarget({ attribute: attr })}
                        >
                          编辑
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          leftIcon={<Icon name="trash" size={13} />}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(attr);
                          }}
                        >
                          删除
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex-1 rounded-xl border border-ink-100 bg-ink-50/60 p-3">
                    <p className="text-[11px] font-medium text-ink-500">
                      可选值（{attr.values.length}）
                    </p>
                    {attr.values.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {attr.values.map((item) => (
                          <Tag key={item.id} tone="neutral" size="sm">
                            {item.value}
                          </Tag>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-ink-400">
                        {attr.inputType === 2
                          ? '自由输入类型，无需预设可选值，由商品编辑时手动填写'
                          : '暂未配置可选值，请编辑属性补充'}
                      </p>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {formModal}
      {deleteDialog}
    </div>
  );
}
