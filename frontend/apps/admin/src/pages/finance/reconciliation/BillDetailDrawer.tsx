import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Drawer,
  Empty,
  Icon,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { getErrorMessage } from '@/lib/api';
import { channelLabel, channelTone, formatDateTimeOrDash } from '../financeMeta';
import type { BillDto, DiffDto } from '../types';
import { fetchDiffs } from './api';
import { BILL_STATUS, DIFF_STATUS, diffTypeLabel, diffTypeTone } from './constants';

const DIFF_PAGE_SIZE = 20;

export interface BillDetailDrawerProps {
  open: boolean;
  bill: BillDto | null;
  onClose: () => void;
  onViewDiffs?: (billId: number) => void;
}

const diffColumns: DataTableColumn<DiffDto>[] = [
  {
    key: 'diffType',
    title: '差异类型',
    render: (row) => (
      <Tag tone={diffTypeTone(row.diffType)} variant="soft" size="sm">
        {diffTypeLabel(row.diffType, row.diffTypeText)}
      </Tag>
    ),
  },
  {
    key: 'channelTradeNo',
    title: '渠道交易号',
    render: (row) =>
      row.channelTradeNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-700">
          {row.channelTradeNo}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'paymentNo',
    title: '支付单号',
    render: (row) =>
      row.paymentNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-700">{row.paymentNo}</span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'systemAmount',
    title: '系统金额',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap tabular-nums">{formatMoney(row.systemAmount)}</span>
    ),
  },
  {
    key: 'channelAmount',
    title: '渠道金额',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap tabular-nums">{formatMoney(row.channelAmount)}</span>
    ),
  },
  {
    key: 'status',
    title: '状态',
    render: (row) => <StatusBadge map={DIFF_STATUS} value={row.status} size="sm" />,
  },
  {
    key: 'handleRemark',
    title: '处理备注',
    width: 180,
    className: 'max-w-[180px]',
    render: (row) =>
      row.handleRemark ? (
        <span className="block truncate" title={row.handleRemark}>
          {row.handleRemark}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
];

interface InfoItem {
  label: string;
  value: ReactNode;
  wide?: boolean;
}

/** 对账单详情抽屉：展示账单摘要与该账单下的对账差异（分页）。 */
export function BillDetailDrawer({ open, bill, onClose, onViewDiffs }: BillDetailDrawerProps) {
  const toast = useToast();
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [bill?.id, open]);

  const diffsQuery = useQuery({
    queryKey: ['admin', 'finance', 'reconciliation', 'diffs', 'bill', bill?.id ?? 0, page],
    queryFn: () => {
      if (!bill) throw new Error('对账单不存在');
      return fetchDiffs({ billId: bill.id, page, size: DIFF_PAGE_SIZE });
    },
    enabled: open && bill !== null && bill.diffCount > 0,
  });

  const handleRefreshDiffs = async () => {
    const result = await diffsQuery.refetch();
    if (result.isSuccess) {
      toast.success('对账差异已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新对账差异失败'));
    }
  };

  if (!bill) return null;

  const infoItems: InfoItem[] = [
    {
      label: '账单号',
      value: (
        <span className="font-mono text-[13px] font-medium text-ink-900">{bill.billNo}</span>
      ),
    },
    {
      label: '渠道',
      value: (
        <Tag tone={channelTone(bill.channel)} variant="soft" size="sm">
          {channelLabel(bill.channel)}
        </Tag>
      ),
    },
    { label: '账单日期', value: <span className="tabular-nums">{bill.billDate}</span> },
    { label: '状态', value: <StatusBadge map={BILL_STATUS} value={bill.status} size="sm" /> },
    { label: '账单总笔数', value: <span className="tabular-nums">{bill.totalCount}</span> },
    {
      label: '账单总金额',
      value: <span className="tabular-nums">{formatMoney(bill.totalAmount)}</span>,
    },
    {
      label: '匹配笔数',
      value: <span className="tabular-nums text-success-700">{bill.matchedCount}</span>,
    },
    {
      label: '差异笔数',
      value: (
        <span className={bill.diffCount > 0 ? 'font-semibold text-danger-600 tabular-nums' : 'tabular-nums'}>
          {bill.diffCount}
        </span>
      ),
    },
    {
      label: '导入管理员',
      value: bill.importedBy ? `管理员 #${bill.importedBy}` : '—',
    },
    { label: '导入时间', value: formatDateTimeOrDash(bill.importedAt) },
    { label: '创建时间', value: formatDateTimeOrDash(bill.createdAt) },
    { label: '账单文件', value: bill.fileName || '—', wide: true },
  ];

  const diffRows = diffsQuery.data?.list ?? [];
  const diffsError = diffsQuery.isError && !diffsQuery.data;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="账单详情"
      description={`对账单 ${bill.billNo}`}
      size="xl"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose}>
            关闭
          </Button>
          {onViewDiffs && bill.diffCount > 0 ? (
            <Button
              size="md"
              rightIcon={<Icon name="arrow-right" size={15} />}
              onClick={() => onViewDiffs(bill.id)}
            >
              查看全部差异
            </Button>
          ) : null}
        </>
      }
    >
      <div className="space-y-5">
        <section aria-label="账单摘要">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 rounded-xl border border-ink-100 bg-ink-50/60 p-4 text-sm sm:grid-cols-2">
            {infoItems.map((item) => (
              <div
                key={item.label}
                className={item.wide ? 'min-w-0 sm:col-span-2' : 'min-w-0'}
              >
                <dt className="text-xs text-ink-500">{item.label}</dt>
                <dd className="mt-0.5 break-all text-ink-900">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-label="对账差异明细">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink-900">对账差异</h3>
              <p className="mt-0.5 text-xs text-ink-500">
                共 {bill.diffCount} 条差异，按创建时间倒序分页展示
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="refresh" size={14} />}
              loading={diffsQuery.isFetching}
              onClick={() => void handleRefreshDiffs()}
            >
              刷新差异
            </Button>
          </div>

          {diffsError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-danger-200 bg-danger-50/60 px-4 py-8 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-danger-100 text-danger-600">
                <Icon name="alert-circle" size={22} />
              </span>
              <p className="mt-3 text-sm font-medium text-ink-900">对账差异加载失败</p>
              <p className="mt-1 max-w-md text-xs leading-5 text-ink-500">
                {getErrorMessage(diffsQuery.error, '无法获取该账单的对账差异，请稍后重试')}
              </p>
              <Button
                className="mt-4"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="refresh" size={14} />}
                loading={diffsQuery.isFetching}
                onClick={() => void handleRefreshDiffs()}
              >
                重试
              </Button>
            </div>
          ) : (
            <DataTable
              columns={diffColumns}
              data={diffRows}
              loading={diffsQuery.isLoading}
              rowKey="id"
              minWidth={900}
              skeletonRows={4}
              showColumnSettings={false}
              empty={
                <Empty
                  size="sm"
                  icon="file-check"
                  title="该账单无对账差异"
                  description="账单流水与系统支付/退款流水完全匹配"
                />
              }
              pagination={{
                page,
                size: DIFF_PAGE_SIZE,
                total: diffsQuery.data?.total ?? 0,
                onChange: (nextPage) => setPage(nextPage),
                showSizeChanger: false,
              }}
            />
          )}
        </section>
      </div>
    </Drawer>
  );
}

export default BillDetailDrawer;
