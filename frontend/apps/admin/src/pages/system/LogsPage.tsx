import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  DataTable,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { LogDetailDrawer } from './components/LogDetailDrawer';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import {
  STICKY_ACTIONS_COLUMN,
  formatDateTimeOrDash,
  LOG_MODULE_OPTIONS,
  LOG_RESULT_MAP,
  LOG_RESULT_OPTIONS,
  truncateText,
} from './components/systemMeta';

type OperationLogDto = components['schemas']['OperationLogDto'];
type PageOperationLogDto = components['schemas']['PageOperationLogDto'];

interface LogFilters {
  keyword: string;
  module: string;
  result: '' | '0' | '1';
  startDate: string;
  endDate: string;
}

const EMPTY_FILTERS: LogFilters = {
  keyword: '',
  module: '',
  result: '',
  startDate: '',
  endDate: '',
};

const PAGE_SIZE_OPTIONS = [15, 30, 50, 100];

function methodTone(method: string): 'info' | 'brand' | 'warning' | 'danger' | 'neutral' {
  const upper = method.toUpperCase();
  if (upper === 'POST') return 'brand';
  if (upper === 'PUT' || upper === 'PATCH') return 'warning';
  if (upper === 'DELETE') return 'danger';
  if (upper === 'GET') return 'info';
  return 'neutral';
}

export default function LogsPage() {
  const toast = useToast();
  const [draft, setDraft] = useState<LogFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<LogFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(15);
  const [dateError, setDateError] = useState<string | null>(null);
  const [detail, setDetail] = useState<OperationLogDto | null>(null);

  const logsQuery = useQuery({
    queryKey: [
      'system',
      'logs',
      applied.keyword,
      applied.module,
      applied.result,
      applied.startDate,
      applied.endDate,
      page,
      size,
    ],
    queryFn: () =>
      apiCall<PageOperationLogDto>(
        adminClient.GET('/api/admin/logs', {
          params: {
            query: {
              keyword: applied.keyword || undefined,
              module: applied.module || undefined,
              result: applied.result === '' ? undefined : Number(applied.result),
              startDate: applied.startDate || undefined,
              endDate: applied.endDate || undefined,
              page,
              size,
            },
          },
        }),
      ),
  });

  const handleSearch = () => {
    const startDate = draft.startDate;
    const endDate = draft.endDate;
    if (startDate && endDate && startDate > endDate) {
      const message = '开始日期不能晚于结束日期';
      setDateError(message);
      toast.error(message);
      return;
    }
    setDateError(null);
    setApplied({
      keyword: draft.keyword.trim(),
      module: draft.module,
      result: draft.result,
      startDate,
      endDate,
    });
    setPage(1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setDateError(null);
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await logsQuery.refetch();
    if (result.isSuccess) {
      toast.success('操作日志已刷新');
    } else {
      toast.error(getErrorMessage(result.error, '刷新失败，请稍后重试'));
    }
  };

  const columns: DataTableColumn<OperationLogDto>[] = [
    {
      key: 'createdAt',
      title: '时间',
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600 tabular-nums">
          {formatDateTimeOrDash(row.createdAt, true)}
        </span>
      ),
    },
    {
      key: 'adminName',
      title: '管理员',
      render: (row) => (
        <div className="whitespace-nowrap">
          <div className="text-sm text-ink-800">{row.adminName || '—'}</div>
          <div className="font-mono text-[11px] text-ink-400">#{row.adminId}</div>
        </div>
      ),
    },
    {
      key: 'module',
      title: '模块',
      render: (row) =>
        row.module ? (
          <Tag tone="neutral" size="sm">
            {row.module}
          </Tag>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'action',
      title: '动作',
      render: (row) => (
        <span className="text-sm whitespace-nowrap text-ink-800">{row.action || '—'}</span>
      ),
    },
    {
      key: 'request',
      title: '请求',
      render: (row) => (
        <div className="flex max-w-64 items-center gap-1.5">
          <Tag tone={methodTone(row.method)} size="sm">
            {row.method || '—'}
          </Tag>
          <span
            className="min-w-0 truncate font-mono text-xs text-ink-600"
            title={row.path || undefined}
          >
            {row.path ? truncateText(row.path, 34) : '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'objectId',
      title: '对象 ID',
      render: (row) =>
        row.objectId ? (
          <span className="font-mono text-xs whitespace-nowrap text-ink-600">{row.objectId}</span>
        ) : (
          <span className="text-ink-400">—</span>
        ),
    },
    {
      key: 'result',
      title: '结果',
      render: (row) => <StatusBadge map={LOG_RESULT_MAP} value={row.result} size="sm" />,
    },
    {
      key: 'durationMs',
      title: '耗时',
      align: 'right',
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600 tabular-nums">
          {row.durationMs} ms
        </span>
      ),
    },
    {
      key: 'ip',
      title: 'IP',
      render: (row) => (
        <span className="font-mono text-xs whitespace-nowrap text-ink-500">
          {row.ip || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 84,
      ...STICKY_ACTIONS_COLUMN,
      render: (row) => (
        <Button
          variant="link"
          size="sm"
          className="px-1"
          onClick={(event) => {
            event.stopPropagation();
            setDetail(row);
          }}
        >
          详情
        </Button>
      ),
    },
  ];

  const list = logsQuery.data?.list ?? [];
  const total = logsQuery.data?.total ?? 0;
  const hasFilter = Boolean(
    applied.keyword || applied.module || applied.result || applied.startDate || applied.endDate,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="操作日志"
        description="审计后台关键操作记录，支持按管理员、模块、结果、日期与关键词检索；点击行查看完整详情。"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={logsQuery.isFetching && !logsQuery.isLoading}
            onClick={() => void handleRefresh()}
          >
            刷新
          </Button>
        }
      />

      <FilterBar
        onSearch={handleSearch}
        onReset={handleReset}
        loading={logsQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="log-filter-keyword">
          <Input
            id="log-filter-keyword"
            leftIcon="search"
            value={draft.keyword}
            onChange={(event) => setDraft((prev) => ({ ...prev, keyword: event.target.value }))}
            placeholder="动作 / 路径 / 管理员 / 摘要 / 错误"
            maxLength={100}
          />
        </FormField>
        <FormField label="业务模块" htmlFor="log-filter-module">
          <Select
            id="log-filter-module"
            value={draft.module}
            onChange={(event) => setDraft((prev) => ({ ...prev, module: event.target.value }))}
            options={LOG_MODULE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
          />
        </FormField>
        <FormField label="操作结果" htmlFor="log-filter-result">
          <Select
            id="log-filter-result"
            value={draft.result}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                result: event.target.value as LogFilters['result'],
              }))
            }
            options={LOG_RESULT_OPTIONS.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
          />
        </FormField>
        <FormField label="开始日期" htmlFor="log-filter-start-date">
          <Input
            id="log-filter-start-date"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, startDate: event.target.value }));
              if (dateError) setDateError(null);
            }}
          />
        </FormField>
        <FormField
          label="结束日期"
          htmlFor="log-filter-end-date"
          error={dateError ?? undefined}
        >
          <Input
            id="log-filter-end-date"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            invalid={Boolean(dateError)}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, endDate: event.target.value }));
              if (dateError) setDateError(null);
            }}
          />
        </FormField>
      </FilterBar>

      {logsQuery.isError && !logsQuery.data ? (
        <QueryErrorState
          title="操作日志加载失败"
          message={getErrorMessage(logsQuery.error, '无法获取操作日志，请稍后重试')}
          onRetry={() => void logsQuery.refetch()}
          retrying={logsQuery.isFetching}
        />
      ) : (
        <>
          {logsQuery.isError ? (
            <StaleErrorBanner
              message={getErrorMessage(logsQuery.error)}
              onRetry={() => void logsQuery.refetch()}
              retrying={logsQuery.isFetching}
            />
          ) : null}
          <DataTable<OperationLogDto>
            columns={columns}
            data={list}
            loading={logsQuery.isLoading}
            rowKey="id"
            title={
              logsQuery.data
                ? `操作日志 · 共 ${total.toLocaleString('zh-CN')} 条`
                : '操作日志'
            }
            showColumnSettings
            columnStorageKey="sylvie-admin-logs-columns"
            skeletonRows={15}
            minWidth={1080}
            onRowClick={(row) => setDetail(row)}
            rowClassName={(row) => (row.result === 1 ? 'bg-danger-50/40' : '')}
            pagination={
              logsQuery.data
                ? {
                    page,
                    size,
                    total,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    onChange: (nextPage, nextSize) => {
                      setPage(nextPage);
                      if (nextSize && nextSize !== size) {
                        setSize(nextSize);
                        setPage(1);
                      }
                    },
                  }
                : undefined
            }
            empty={
              <div className="py-2 text-center">
                <p className="text-sm font-medium text-ink-700">暂无操作日志</p>
                <p className="mt-1 text-xs text-ink-500">
                  {hasFilter
                    ? '没有符合筛选条件的日志，试试调整条件或重置筛选'
                    : '后台产生写操作后，审计记录会显示在这里'}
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

      <LogDetailDrawer log={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
