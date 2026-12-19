import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  DataTable,
  Empty,
  FormField,
  Icon,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';

type AdminTicketDto = components['schemas']['AdminTicketDto'];
type PageAdminTicketDto = components['schemas']['PageAdminTicketDto'];
type TicketStatsDto = components['schemas']['TicketStatsDto'];

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: '0', label: '待分配' },
  { value: '1', label: '处理中' },
  { value: '2', label: '已回复' },
  { value: '3', label: '已关闭' },
];
const TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  { value: '0', label: '投诉' },
  { value: '1', label: '咨询' },
  { value: '2', label: '建议' },
  { value: '3', label: '售后协助' },
];
const PRIORITY_OPTIONS = [
  { value: '', label: '全部优先级' },
  { value: '1', label: '紧急' },
  { value: '2', label: '高' },
  { value: '0', label: '普通' },
];
const OVERDUE_OPTIONS = [
  { value: '', label: '全部工单' },
  { value: 'true', label: '仅看 SLA 超时' },
];

const STATUS_META: Record<number, { label: string; tone: 'warning' | 'info' | 'success' | 'neutral'; color: string }> = {
  0: { label: '待分配', tone: 'warning', color: '#d97706' },
  1: { label: '处理中', tone: 'info', color: '#2563eb' },
  2: { label: '已回复', tone: 'success', color: '#059669' },
  3: { label: '已关闭', tone: 'neutral', color: '#78716c' },
};

interface Filters {
  keyword: string;
  status: string;
  type: string;
  priority: string;
  overdueOnly: string;
}

const EMPTY_FILTERS: Filters = { keyword: '', status: '', type: '', priority: '', overdueOnly: '' };

/** 客服工单列表：统计概览 + 多维筛选 + SLA 超时标红。 */
export default function TicketListPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const statsQuery = useQuery({
    queryKey: ['admin', 'tickets', 'stats'],
    queryFn: () => apiCall<TicketStatsDto>(adminClient.GET('/api/admin/tickets/stats')),
  });

  const listQuery = useQuery({
    queryKey: ['admin', 'tickets', 'list', applied, page, size],
    queryFn: () =>
      apiCall<PageAdminTicketDto>(
        adminClient.GET('/api/admin/tickets', {
          params: {
            query: {
              keyword: applied.keyword.trim() || undefined,
              status: applied.status === '' ? undefined : Number(applied.status),
              type: applied.type === '' ? undefined : Number(applied.type),
              priority: applied.priority === '' ? undefined : Number(applied.priority),
              overdueOnly: applied.overdueOnly === 'true' ? true : undefined,
              page,
              size,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const handleSearch = () => {
    setPage(1);
    setApplied({ ...draft });
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };

  const stats = statsQuery.data;
  const statCards = [
    { label: '待分配', value: stats?.waiting ?? 0, hint: '等待指派客服', tone: 'text-warning-600' },
    { label: '处理中', value: stats?.processing ?? 0, hint: '正在跟进', tone: 'text-info-600' },
    { label: '已回复', value: stats?.replied ?? 0, hint: '等待用户确认', tone: 'text-success-600' },
    { label: 'SLA 超时', value: stats?.overdue ?? 0, hint: '首响 4h / 解决 24h', tone: 'text-danger-600' },
  ];

  const columns: DataTableColumn<AdminTicketDto>[] = [
    {
      key: 'ticketNo',
      title: '工单号',
      width: 170,
      render: (row) => (
        <div className="min-w-0">
          <button
            type="button"
            className="font-mono text-xs font-medium text-brand-600 hover:underline"
            onClick={() => navigate(`/csc/tickets/${row.ticketNo}`)}
          >
            {row.ticketNo}
          </button>
          {row.orderNo ? (
            <p className="mt-0.5 truncate text-[11px] text-ink-400">订单 {row.orderNo}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'type',
      title: '类型 / 优先级',
      width: 120,
      render: (row) => (
        <div className="flex flex-col gap-1">
          <span className="text-sm text-ink-800">{row.typeText}</span>
          <span
            className={`text-xs ${
              row.priority > 0 ? 'font-medium text-danger-600' : 'text-ink-400'
            }`}
          >
            {row.priorityText}
          </span>
        </div>
      ),
    },
    {
      key: 'user',
      title: '提交人',
      width: 150,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm text-ink-800">{row.userNickname || `#${row.userId}`}</p>
          <p className="truncate text-xs text-ink-400">{row.contact || row.userMobile}</p>
        </div>
      ),
    },
    {
      key: 'description',
      title: '问题描述',
      width: 280,
      render: (row) => (
        <p className="line-clamp-2 max-w-[280px] text-xs leading-5 text-ink-600" title={row.description}>
          {row.description}
        </p>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 150,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <StatusBadge meta={STATUS_META[row.status] ?? STATUS_META[0]!} size="sm" />
          {row.firstOverdue ? (
            <Tag tone="danger" variant="soft" size="sm">
              未首响
            </Tag>
          ) : null}
          {row.resolveOverdue ? (
            <Tag tone="danger" variant="soft" size="sm">
              超解决时限
            </Tag>
          ) : null}
        </div>
      ),
    },
    {
      key: 'assignee',
      title: '处理人',
      width: 110,
      render: (row) =>
        row.assigneeName ? (
          <span className="text-sm text-ink-700">{row.assigneeName}</span>
        ) : (
          <span className="text-xs text-ink-400">未分配</span>
        ),
    },
    {
      key: 'createdAt',
      title: '提交时间',
      width: 150,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 90,
      render: (row) => (
        <Button size="sm" variant="outline" onClick={() => navigate(`/csc/tickets/${row.ticketNo}`)}>
          处理
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="客服工单"
        description="处理会员投诉、咨询与建议，跟踪首次响应与解决时限"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="refresh" size={15} />}
            loading={listQuery.isFetching}
            onClick={() => {
              void listQuery.refetch();
              void statsQuery.refetch();
            }}
          >
            刷新
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {statCards.map((item) => (
          <Card key={item.label} className="p-4" variant="outline">
            <p className="text-xs text-ink-500">{item.label}</p>
            <p className={`mt-1.5 text-2xl font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
            <p className="mt-1 text-xs text-ink-400">{item.hint}</p>
          </Card>
        ))}
      </div>

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={listQuery.isFetching}>
        <FormField label="关键词" htmlFor="ticket-keyword">
          <SearchInput
            id="ticket-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="工单号 / 订单号 / 联系方式 / 描述"
          />
        </FormField>
        <FormField label="状态" htmlFor="ticket-status">
          <Select
            id="ticket-status"
            options={STATUS_OPTIONS}
            value={draft.status}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
        <FormField label="类型" htmlFor="ticket-type">
          <Select
            id="ticket-type"
            options={TYPE_OPTIONS}
            value={draft.type}
            onChange={(event) => setDraft((prev) => ({ ...prev, type: event.target.value }))}
          />
        </FormField>
        <FormField label="优先级" htmlFor="ticket-priority">
          <Select
            id="ticket-priority"
            options={PRIORITY_OPTIONS}
            value={draft.priority}
            onChange={(event) => setDraft((prev) => ({ ...prev, priority: event.target.value }))}
          />
        </FormField>
        <FormField label="SLA" htmlFor="ticket-overdue">
          <Select
            id="ticket-overdue"
            options={OVERDUE_OPTIONS}
            value={draft.overdueOnly}
            onChange={(event) => setDraft((prev) => ({ ...prev, overdueOnly: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      <Card className="p-4 sm:p-5">
        {listQuery.isError ? (
          <div className="py-10 text-center">
            <p className="text-sm text-ink-500">{getErrorMessage(listQuery.error, '工单列表加载失败')}</p>
            <Button
              className="mt-3"
              size="sm"
              variant="outline"
              onClick={() => void listQuery.refetch()}
            >
              重试
            </Button>
          </div>
        ) : (
          <DataTable
            title={listQuery.data ? `工单列表（共 ${listQuery.data.total} 条）` : '工单列表'}
            columns={columns}
            data={listQuery.data?.list ?? []}
            rowKey="id"
            loading={listQuery.isLoading}
            minWidth={1180}
            showColumnSettings
            columnStorageKey="admin-csc-tickets-columns"
            onRowClick={(row) => navigate(`/csc/tickets/${row.ticketNo}`)}
            pagination={{
              page,
              size,
              total: listQuery.data?.total ?? 0,
              onChange: (nextPage, nextSize) => {
                setPage(nextSize && nextSize !== size ? 1 : nextPage);
                setSize(nextSize ?? size);
              },
              pageSizeOptions: [10, 20, 50],
            }}
            empty={
              <Empty
                icon="message-square"
                title="暂无工单"
                description="会员提交的投诉与建议会出现在这里"
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
