import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { formatDateTimeOrDash } from './financeMeta';
import { QueryErrorState } from './components/QueryErrorState';
import {
  INVOICE_STATUS,
  INVOICE_STATUS_OPTIONS,
  invoiceTypeLabel,
  invoiceTypeTone,
} from './invoices/constants';
import { InvoiceCreateModal } from './invoices/InvoiceCreateModal';
import { InvoiceIssueModal } from './invoices/InvoiceIssueModal';
import { InvoiceRedFlushDialog } from './invoices/InvoiceRedFlushDialog';
import type { InvoiceDto, PageInvoiceDto } from './types';

const PAGE_SIZE = 10;

interface InvoiceFilters {
  status: string;
  orderNo: string;
}

const EMPTY_FILTERS: InvoiceFilters = { status: '', orderNo: '' };

async function fetchInvoicesPage(
  filters: InvoiceFilters,
  page: number,
): Promise<PageInvoiceDto> {
  return apiCall<PageInvoiceDto>(
    adminClient.GET('/api/admin/finance/invoices', {
      params: {
        query: {
          status: filters.status ? Number(filters.status) : undefined,
          orderNo: filters.orderNo.trim() || undefined,
          page,
          size: PAGE_SIZE,
        },
      },
    }),
  );
}

/** 发票管理：查询、开具、红冲与手工登记发票。 */
export default function InvoicesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('finance:invoice_manage');

  const [draft, setDraft] = useState<InvoiceFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<InvoiceFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [searchTick, setSearchTick] = useState(0);

  const [createOpen, setCreateOpen] = useState(false);
  const [issueTarget, setIssueTarget] = useState<InvoiceDto | null>(null);
  const [redFlushTarget, setRedFlushTarget] = useState<InvoiceDto | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'invoices', applied, page, searchTick],
    queryFn: () => fetchInvoicesPage(applied, page),
  });

  const handleSearch = () => {
    setPage(1);
    setApplied({ status: draft.status, orderNo: draft.orderNo.trim() });
    setSearchTick((tick) => tick + 1);
  };

  const handleReset = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
    setSearchTick((tick) => tick + 1);
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('发票列表已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新发票列表失败'));
    }
  };

  const handleOpenIssue = useCallback((invoice: InvoiceDto) => {
    setIssueTarget(invoice);
  }, []);

  const handleOpenRedFlush = useCallback((invoice: InvoiceDto) => {
    setRedFlushTarget(invoice);
  }, []);

  const handleCreated = async () => {
    setPage(1);
    await queryClient.invalidateQueries({ queryKey: ['admin', 'finance', 'invoices'] });
  };

  const handleIssueSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'finance', 'invoices'] });
  };

  const handleRedFlushSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'finance', 'invoices'] });
  };

  const columns = useMemo<DataTableColumn<InvoiceDto>[]>(() => {
    const list: DataTableColumn<InvoiceDto>[] = [
      {
        key: 'invoiceNo',
        title: '发票号',
        render: (row) => (
          <span className="font-mono text-[13px] font-medium whitespace-nowrap text-ink-900">
            {row.invoiceNo || '—'}
          </span>
        ),
      },
      {
        key: 'orderNo',
        title: '订单号',
        render: (row) =>
          row.orderNo ? (
            <span className="font-mono text-xs whitespace-nowrap text-ink-700">{row.orderNo}</span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'userId',
        title: '用户ID',
        align: 'right',
        width: 84,
        render: (row) =>
          row.userId ? (
            <span className="tabular-nums">{row.userId}</span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'type',
        title: '类型',
        render: (row) => (
          <Tag tone={invoiceTypeTone(row.type)} variant="soft" size="sm">
            {invoiceTypeLabel(row.type)}
          </Tag>
        ),
      },
      {
        key: 'title',
        title: '抬头',
        width: 200,
        className: 'max-w-[200px]',
        render: (row) =>
          row.title ? (
            <span className="block truncate font-medium text-ink-900" title={row.title}>
              {row.title}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'taxNo',
        title: '税号',
        render: (row) =>
          row.taxNo ? (
            <span className="font-mono text-xs whitespace-nowrap text-ink-600">{row.taxNo}</span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'email',
        title: '邮箱',
        width: 200,
        className: 'max-w-[200px]',
        render: (row) =>
          row.email ? (
            <span className="block truncate text-xs text-ink-600" title={row.email}>
              {row.email}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
      {
        key: 'amount',
        title: '金额',
        align: 'right',
        render: (row) => (
          <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
            {formatMoney(row.amount)}
          </span>
        ),
      },
      {
        key: 'content',
        title: '内容',
        render: (row) => row.content || <span className="text-ink-400">—</span>,
      },
      {
        key: 'status',
        title: '状态',
        render: (row) => <StatusBadge map={INVOICE_STATUS} value={row.status} size="sm" />,
      },
      {
        key: 'timeline',
        title: '开具/红冲时间',
        render: (row) => {
          if (!row.invoicedAt && !row.redFlushedAt) {
            return <span className="text-ink-400">—</span>;
          }
          return (
            <div className="space-y-1 text-xs whitespace-nowrap text-ink-500">
              {row.invoicedAt ? <p>开具 {formatDateTimeOrDash(row.invoicedAt)}</p> : null}
              {row.redFlushedAt ? (
                <p className="text-danger-600">红冲 {formatDateTimeOrDash(row.redFlushedAt)}</p>
              ) : null}
            </div>
          );
        },
      },
      {
        key: 'remark',
        title: '备注',
        width: 180,
        className: 'max-w-[180px]',
        render: (row) =>
          row.remark ? (
            <span className="block truncate" title={row.remark}>
              {row.remark}
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          ),
      },
    ];

    if (canManage) {
      list.push({
        key: 'actions',
        title: '操作',
        width: 120,
        render: (row) => {
          if (row.status === 0) {
            return (
              <Button variant="link" size="sm" onClick={() => handleOpenIssue(row)}>
                开具
              </Button>
            );
          }
          if (row.status === 1) {
            return (
              <button
                type="button"
                onClick={() => handleOpenRedFlush(row)}
                className="inline-flex items-center rounded-md text-xs font-medium whitespace-nowrap text-danger-600 underline-offset-4 transition-colors hover:text-danger-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-500/40"
              >
                红冲
              </button>
            );
          }
          return <span className="text-ink-400">—</span>;
        },
      });
    }

    return list;
  }, [canManage, handleOpenIssue, handleOpenRedFlush]);

  const showError = query.isError && !query.data;
  const rows = query.data?.list ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="发票管理"
        description="登记、开具与红冲发票，跟踪发票状态与开票时间"
        actions={
          canManage ? (
            <Button leftIcon={<Icon name="plus" size={16} />} onClick={() => setCreateOpen(true)}>
              新增发票
            </Button>
          ) : undefined
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="状态" htmlFor="invoices-status">
          <Select
            id="invoices-status"
            value={draft.status}
            options={INVOICE_STATUS_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
        <FormField label="订单号" htmlFor="invoices-order-no">
          <Input
            id="invoices-order-no"
            value={draft.orderNo}
            placeholder="输入订单号"
            onChange={(event) => setDraft((prev) => ({ ...prev, orderNo: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {showError ? (
        <QueryErrorState
          title="发票列表加载失败"
          message={getErrorMessage(query.error, '无法获取发票列表，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          loading={query.isLoading}
          rowKey="id"
          title="发票列表"
          minWidth={1520}
          skeletonRows={6}
          showColumnSettings
          columnStorageKey="admin:finance:invoices:columns"
          toolbarActions={
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="refresh" size={14} />}
              loading={query.isFetching}
              onClick={() => void handleRefresh()}
            >
              刷新
            </Button>
          }
          empty={
            <Empty
              size="sm"
              icon="file-text"
              title="暂无发票记录"
              description="当前筛选条件下没有发票，可调整状态或订单号后重试"
            />
          }
          pagination={{
            page,
            size: PAGE_SIZE,
            total: query.data?.total ?? 0,
            onChange: (nextPage) => setPage(nextPage),
            showSizeChanger: false,
          }}
        />
      )}

      {createOpen ? (
        <InvoiceCreateModal onClose={() => setCreateOpen(false)} onCreated={handleCreated} />
      ) : null}

      {issueTarget ? (
        <InvoiceIssueModal
          invoice={issueTarget}
          onClose={() => setIssueTarget(null)}
          onSuccess={handleIssueSuccess}
        />
      ) : null}

      {redFlushTarget ? (
        <InvoiceRedFlushDialog
          invoice={redFlushTarget}
          onClose={() => setRedFlushTarget(null)}
          onSuccess={handleRedFlushSuccess}
        />
      ) : null}
    </div>
  );
}
