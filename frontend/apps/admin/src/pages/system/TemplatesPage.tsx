import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  ConfirmDialog,
  DataTable,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { TemplateFormModal } from './components/TemplateFormModal';
import { TemplateTestModal } from './components/TemplateTestModal';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import {
  ENABLE_STATUS_MAP,
  MESSAGE_CHANNEL_MAP,
  MESSAGE_CHANNEL_OPTIONS,
  STICKY_ACTIONS_COLUMN,
} from './components/systemMeta';

type MessageTemplateDto = components['schemas']['MessageTemplateDto'];

interface TemplateFilters {
  keyword: string;
  channel: '' | '0' | '1' | '2';
  status: '' | '0' | '1';
}

const EMPTY_FILTERS: TemplateFilters = { keyword: '', channel: '', status: '' };
const PAGE_SIZE_OPTIONS = [10, 20, 50];

type TemplateFormState =
  | { mode: 'create' }
  | { mode: 'edit'; template: MessageTemplateDto }
  | null;

export default function TemplatesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('system:template');

  const [draft, setDraft] = useState<TemplateFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<TemplateFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [formState, setFormState] = useState<TemplateFormState>(null);
  const [testTarget, setTestTarget] = useState<MessageTemplateDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MessageTemplateDto | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['system', 'message-templates'],
    queryFn: () =>
      apiCall<MessageTemplateDto[]>(adminClient.GET('/api/admin/message-templates')),
  });

  const invalidateTemplates = () => {
    void queryClient.invalidateQueries({ queryKey: ['system', 'message-templates'] });
  };

  const handleSearch = () => {
    setApplied({
      keyword: draft.keyword.trim(),
      channel: draft.channel,
      status: draft.status,
    });
    setPage(1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await templatesQuery.refetch();
    if (result.isSuccess) {
      toast.success('消息模板已刷新');
    } else {
      toast.error(getErrorMessage(result.error, '刷新失败，请稍后重试'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    try {
      await apiCall<unknown>(
        adminClient.DELETE('/api/admin/message-templates/{id}', {
          params: { path: { id: target.id } },
        }),
      );
      toast.success(`已删除消息模板「${target.name}」`);
      invalidateTemplates();
    } catch (error) {
      toast.error(getErrorMessage(error, '删除消息模板失败，请稍后重试'));
      throw error;
    }
  };

  const allTemplates = templatesQuery.data ?? [];
  const hasFilter = Boolean(applied.keyword || applied.channel || applied.status);

  const filtered = useMemo(() => {
    const kw = applied.keyword.trim().toLowerCase();
    return allTemplates.filter((item) => {
      if (applied.channel !== '' && String(item.channel) !== applied.channel) return false;
      if (applied.status !== '' && String(item.status) !== applied.status) return false;
      if (kw) {
        const haystack = [
          item.code,
          item.name,
          item.title,
          item.content,
          item.variables,
          item.remark,
        ]
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(kw)) return false;
      }
      return true;
    });
  }, [allTemplates, applied]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paged = useMemo(
    () => filtered.slice((safePage - 1) * size, safePage * size),
    [filtered, safePage, size],
  );

  const columns: DataTableColumn<MessageTemplateDto>[] = [
    {
      key: 'code',
      title: '编码',
      render: (row) => (
        <code className="rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] text-ink-700">
          {row.code}
        </code>
      ),
    },
    {
      key: 'name',
      title: '名称',
      render: (row) => (
        <span className="font-medium whitespace-nowrap text-ink-900">{row.name}</span>
      ),
    },
    {
      key: 'channel',
      title: '渠道',
      render: (row) => (
        <StatusBadge map={MESSAGE_CHANNEL_MAP} value={row.channel} size="sm" />
      ),
    },
    {
      key: 'title',
      title: '标题',
      render: (row) =>
        row.title ? (
          <span className="block max-w-24 truncate text-sm text-ink-700" title={row.title}>
            {row.title}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'content',
      title: '内容摘要',
      render: (row) =>
        row.content ? (
          <span
            className="line-clamp-2 min-w-28 max-w-32 text-xs leading-5 break-words text-ink-600"
            title={row.content}
          >
            {row.content}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'variables',
      title: '变量',
      render: (row) =>
        row.variables ? (
          <span
            className="block max-w-24 truncate font-mono text-[11px] text-ink-500"
            title={row.variables}
          >
            {row.variables}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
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
          <span
            className="line-clamp-2 min-w-24 max-w-32 text-xs leading-5 break-words text-ink-500"
            title={row.remark}
          >
            {row.remark}
          </span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 160,
      ...STICKY_ACTIONS_COLUMN,
      render: (row) =>
        canManage ? (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setTestTarget(row)}
            >
              测试发送
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setFormState({ mode: 'edit', template: row })}
            >
              编辑
            </Button>
            <Button
              variant="link"
              size="sm"
              className="px-1"
              onClick={() => setDeleteTarget(row)}
            >
              <span className="text-danger-600">删除</span>
            </Button>
          </div>
        ) : (
          <span className="text-xs text-ink-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="消息模板"
        description="维护站内信、短信与订阅消息模板，支持变量占位符与测试发送；列表支持前端关键词与渠道筛选。"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={templatesQuery.isFetching && !templatesQuery.isLoading}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button
                leftIcon={<Icon name="plus" size={15} />}
                onClick={() => setFormState({ mode: 'create' })}
              >
                新增模板
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={templatesQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="template-filter-keyword">
          <Input
            id="template-filter-keyword"
            leftIcon="search"
            value={draft.keyword}
            onChange={(event) => setDraft((prev) => ({ ...prev, keyword: event.target.value }))}
            placeholder="编码 / 名称 / 标题 / 内容 / 变量 / 备注"
            maxLength={64}
          />
        </FormField>
        <FormField label="发送渠道" htmlFor="template-filter-channel">
          <Select
            id="template-filter-channel"
            value={draft.channel}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                channel: event.target.value as TemplateFilters['channel'],
              }))
            }
            options={[
              { value: '', label: '全部渠道' },
              ...MESSAGE_CHANNEL_OPTIONS.map((option) => ({
                value: String(option.value),
                label: option.label,
              })),
            ]}
          />
        </FormField>
        <FormField label="状态" htmlFor="template-filter-status">
          <Select
            id="template-filter-status"
            value={draft.status}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                status: event.target.value as TemplateFilters['status'],
              }))
            }
            options={[
              { value: '', label: '全部状态' },
              { value: '0', label: '启用' },
              { value: '1', label: '停用' },
            ]}
          />
        </FormField>
      </FilterBar>

      {templatesQuery.isError && !templatesQuery.data ? (
        <QueryErrorState
          title="消息模板加载失败"
          message={getErrorMessage(templatesQuery.error, '无法获取消息模板列表，请稍后重试')}
          onRetry={() => void templatesQuery.refetch()}
          retrying={templatesQuery.isFetching}
        />
      ) : (
        <>
          {templatesQuery.isError ? (
            <StaleErrorBanner
              message={getErrorMessage(templatesQuery.error)}
              onRetry={() => void templatesQuery.refetch()}
              retrying={templatesQuery.isFetching}
            />
          ) : null}
          <DataTable<MessageTemplateDto>
            columns={columns}
            data={paged}
            loading={templatesQuery.isLoading}
            rowKey="id"
            title={
              templatesQuery.data
                ? hasFilter
                  ? `消息模板 · 筛选 ${total} / 共 ${allTemplates.length} 条`
                  : `消息模板 · 共 ${total} 条`
                : '消息模板'
            }
            showColumnSettings
            columnStorageKey="sylvie-admin-templates-columns"
            skeletonRows={10}
            minWidth={1100}
            pagination={
              templatesQuery.data
                ? {
                    page: safePage,
                    size,
                    total,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    onChange: (nextPage, nextSize) => {
                      if (nextSize && nextSize !== size) {
                        setSize(nextSize);
                        setPage(1);
                      } else {
                        setPage(nextPage);
                      }
                    },
                  }
                : undefined
            }
            empty={
              <div className="py-2 text-center">
                <p className="text-sm font-medium text-ink-700">
                  {hasFilter ? '没有符合条件的消息模板' : '暂无消息模板'}
                </p>
                <p className="mt-1 text-xs text-ink-500">
                  {hasFilter
                    ? '试试调整关键词、渠道或状态，或重置筛选条件'
                    : '点击右上角「新增模板」创建第一个消息模板'}
                </p>
                {hasFilter ? (
                  <Button variant="outline" size="sm" className="mt-3" onClick={handleReset}>
                    重置筛选
                  </Button>
                ) : null}
              </div>
            }
          />
        </>
      )}

      <TemplateFormModal
        open={formState !== null}
        mode={formState?.mode ?? 'create'}
        template={formState?.mode === 'edit' ? formState.template : null}
        onClose={() => setFormState(null)}
        onSaved={invalidateTemplates}
      />

      <TemplateTestModal
        open={testTarget !== null}
        template={testTarget}
        onClose={() => setTestTarget(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        tone="danger"
        title="确认删除消息模板？"
        description={
          deleteTarget
            ? `将删除消息模板「${deleteTarget.name}」（${deleteTarget.code}）。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDelete}
      >
        <div className="space-y-2">
          <p>删除后不可恢复；业务按模板编码触发通知时将无法找到该模板。</p>
          {deleteTarget ? (
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
              发送渠道：
              <span className="font-medium text-ink-800">
                {MESSAGE_CHANNEL_MAP[deleteTarget.channel]?.label ?? `渠道 ${deleteTarget.channel}`}
              </span>
              ；当前状态：
              <span className="font-medium text-ink-800">
                {ENABLE_STATUS_MAP[deleteTarget.status]?.label ?? `状态 ${deleteTarget.status}`}
              </span>
            </p>
          ) : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}
