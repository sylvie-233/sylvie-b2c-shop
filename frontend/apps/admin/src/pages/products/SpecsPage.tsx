import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Empty,
  Icon,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import {
  ENABLE_STATUS,
  formatCount,
  type SpecTemplateDto,
} from './components/catalog';
import { SpecTemplateFormModal } from './components/SpecTemplateFormModal';
import { InlineErrorBanner, QueryErrorCard } from './components/QueryFeedback';

const EMPTY_LIST: SpecTemplateDto[] = [];

/** 规格模板：列表展示规格维度、排序与状态，支持新增/编辑（≤3 维每维 ≥1 值）与删除。 */
export default function SpecsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('spec:manage');

  const [formTarget, setFormTarget] = useState<{ template: SpecTemplateDto | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SpecTemplateDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const specsQuery = useQuery({
    queryKey: ['admin', 'spec-templates'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/spec-templates')),
    retry: 1,
  });

  const data = specsQuery.data ?? EMPTY_LIST;
  const total = data.length;

  const handleRefresh = async () => {
    const result = await specsQuery.refetch();
    if (result.isSuccess) toast.success('规格模板已刷新');
  };

  const handleSaved = (_saved: SpecTemplateDto, _isEdit: boolean) => {
    setFormTarget(null);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'spec-templates'] });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/spec-templates/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`规格模板「${deleteTarget.name}」已删除`);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'spec-templates'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除规格模板失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const columns: DataTableColumn<SpecTemplateDto>[] = [
    {
      key: 'name',
      title: '模板名称',
      width: 180,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-900" title={row.name}>
            {row.name}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.id}</p>
        </div>
      ),
    },
    {
      key: 'dimensions',
      title: '规格维度',
      width: 520,
      render: (row) =>
        row.dimensions.length === 0 ? (
          <span className="text-ink-400">—</span>
        ) : (
          <div className="space-y-1.5">
            {row.dimensions.map((dim, index) => (
              <div key={`${dim.name}-${index}`} className="flex flex-wrap items-center gap-1">
                <span className="text-xs font-medium text-ink-700">{dim.name}：</span>
                {dim.values.map((value, valueIndex) => (
                  <Tag key={`${value}-${valueIndex}`} tone="neutral" size="sm">
                    {value}
                  </Tag>
                ))}
              </div>
            ))}
          </div>
        ),
    },
    {
      key: 'dimensionCount',
      title: '维度数',
      width: 96,
      align: 'center',
      render: (row) => (
        <span className="text-sm text-ink-700 tabular-nums">{row.dimensions.length} 维</span>
      ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 80,
      align: 'center',
      render: (row) => <span className="text-sm text-ink-700 tabular-nums">{row.sort}</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: 96,
      render: (row) => <StatusBadge map={ENABLE_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'actions',
      title: '操作',
      width: 150,
      render: (row) => {
        if (!canManage) return <span className="text-ink-400">—</span>;
        return (
          <div className="flex flex-wrap items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              leftIcon={<Icon name="edit" size={13} />}
              onClick={() => setFormTarget({ template: row })}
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
                setDeleteTarget(row);
              }}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  const emptyState = (
    <Empty
      size="sm"
      icon="layers"
      title="暂无规格模板"
      description={
        canManage
          ? '创建规格模板（如「颜色 + 容量」）后，编辑商品时可一键载入并生成 SKU 矩阵'
          : '尚未配置任何规格模板'
      }
      action={
        canManage ? (
          <Button
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() => setFormTarget({ template: null })}
          >
            新增规格模板
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="规格模板"
        description={
          specsQuery.data
            ? `共 ${formatCount(total)} 个规格模板 · 编辑商品时可从模板快速载入规格维度`
            : '维护规格模板供商品 SKU 组合复用'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={specsQuery.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormTarget({ template: null })}
              >
                新增模板
              </Button>
            ) : null}
          </>
        }
      />

      {specsQuery.isError && !specsQuery.data ? (
        <QueryErrorCard
          title="规格模板加载失败"
          message={getErrorMessage(specsQuery.error, '无法获取规格模板列表，请稍后重试')}
          code={getApiErrorCode(specsQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={specsQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {specsQuery.isError ? (
            <InlineErrorBanner
              message={`刷新失败：${getErrorMessage(specsQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={specsQuery.isFetching}
            />
          ) : null}
          <DataTable
            columns={columns}
            data={data}
            loading={specsQuery.isLoading}
            rowKey="id"
            minWidth={960}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-spec-templates-columns"
            title={specsQuery.data ? `共 ${formatCount(total)} 个规格模板` : '规格模板列表'}
            empty={emptyState}
          />
        </div>
      )}

      {formTarget ? (
        <SpecTemplateFormModal
          key={formTarget.template ? `edit-${formTarget.template.id}` : 'create'}
          template={formTarget.template}
          onClose={() => setFormTarget(null)}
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
        title="确认删除规格模板？"
        description={
          deleteTarget
            ? `「${deleteTarget.name}」删除后不可恢复；仅删除模板，不影响已创建商品已保存的规格维度。`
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
