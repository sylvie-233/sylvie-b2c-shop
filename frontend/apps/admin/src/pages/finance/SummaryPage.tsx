import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  Skeleton,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
  type IconName,
  type SelectOption,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { Chart, type ChartOption } from '@/components/Chart';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { daysBetween, defaultDateRange } from './financeMeta';
import { QueryErrorState } from './components/QueryErrorState';
import type { FinanceSummaryDto, FinanceSummaryRowDto } from './types';

const MAX_RANGE_DAYS = 366;
const DEFAULT_RANGE_DAYS = 30;
const CHART_HEIGHT = 320;

type Granularity = 'day' | 'month';

interface SummaryFilters {
  startDate: string;
  endDate: string;
  granularity: Granularity;
}

const GRANULARITY_OPTIONS: SelectOption[] = [
  { label: '按天汇总', value: 'day' },
  { label: '按月汇总', value: 'month' },
];

function createDefaultFilters(): SummaryFilters {
  return { ...defaultDateRange(DEFAULT_RANGE_DAYS), granularity: 'day' };
}

async function fetchSummary(filters: SummaryFilters): Promise<FinanceSummaryDto> {
  return apiCall<FinanceSummaryDto>(
    adminClient.GET('/api/admin/finance/summary', {
      params: {
        query: {
          startDate: filters.startDate,
          endDate: filters.endDate,
          granularity: filters.granularity,
        },
      },
    }),
  );
}

function toChartNumber(raw: string): number {
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
}

function formatAxisMoney(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 10000) return `¥${(num / 10000).toFixed(1)}万`;
  return `¥${Math.round(num)}`;
}

function escapeCsv(value: string | number): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const columns: DataTableColumn<FinanceSummaryRowDto>[] = [
  {
    key: 'date',
    title: '日期/月份',
    render: (row) => (
      <span className="font-mono text-[13px] font-medium whitespace-nowrap text-ink-900">
        {row.date}
      </span>
    ),
  },
  {
    key: 'orderCount',
    title: '下单数',
    align: 'right',
    render: (row) => <span className="tabular-nums">{row.orderCount.toLocaleString('zh-CN')}</span>,
  },
  {
    key: 'paidOrderCount',
    title: '支付订单数',
    align: 'right',
    render: (row) => (
      <span className="tabular-nums">{row.paidOrderCount.toLocaleString('zh-CN')}</span>
    ),
  },
  {
    key: 'payAmount',
    title: '收款',
    align: 'right',
    render: (row) => (
      <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
        {formatMoney(row.payAmount)}
      </span>
    ),
  },
  {
    key: 'refundAmount',
    title: '退款',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap text-danger-600 tabular-nums">
        {formatMoney(row.refundAmount)}
      </span>
    ),
  },
  {
    key: 'netAmount',
    title: '净收入',
    align: 'right',
    render: (row) => (
      <span className="font-semibold whitespace-nowrap text-ink-900 tabular-nums">
        {formatMoney(row.netAmount)}
      </span>
    ),
  },
  {
    key: 'feeAmount',
    title: '手续费',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap text-ink-500 tabular-nums">
        {formatMoney(row.feeAmount)}
      </span>
    ),
  },
  {
    key: 'cancelCount',
    title: '取消数',
    align: 'right',
    render: (row) => (
      <span className="tabular-nums">{row.cancelCount.toLocaleString('zh-CN')}</span>
    ),
  },
  {
    key: 'avgOrderAmount',
    title: '客单价',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap tabular-nums">{formatMoney(row.avgOrderAmount)}</span>
    ),
  },
];

interface MetricItem {
  key: string;
  label: string;
  value: string;
  hint: string;
  icon: IconName;
  iconClass: string;
}

function MetricCard({ item }: { item: MetricItem }) {
  return (
    <Card className="h-full p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="pt-0.5 text-sm font-medium text-ink-500">{item.label}</p>
        <span
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            item.iconClass,
          )}
        >
          <Icon name={item.icon} size={18} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink-900 tabular-nums">
        {item.value}
      </p>
      <p className="mt-3 text-xs text-ink-500">{item.hint}</p>
    </Card>
  );
}

function SummarySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载财务汇总">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Card key={index} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-9" radius="xl" />
            </div>
            <Skeleton className="mt-3 h-7 w-28" />
            <Skeleton className="mt-4 h-3.5 w-32" />
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <div className="space-y-2">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-3 w-48" />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[320px] w-full" radius="xl" />
        </CardContent>
      </Card>
      <DataTable
        columns={columns}
        data={[]}
        loading
        rowKey="date"
        title="汇总明细"
        minWidth={1080}
        showColumnSettings={false}
        skeletonRows={6}
      />
    </div>
  );
}

/** 财务日/月汇总：汇总指标卡、收支趋势图（柱 + 线）、明细表与前端 CSV 导出。 */
export default function SummaryPage() {
  const toast = useToast();
  const [draft, setDraft] = useState<SummaryFilters>(() => createDefaultFilters());
  const [applied, setApplied] = useState<SummaryFilters>(() => createDefaultFilters());
  const [searchTick, setSearchTick] = useState(0);

  const query = useQuery({
    queryKey: ['admin', 'finance', 'summary', applied, searchTick],
    queryFn: () => fetchSummary(applied),
  });

  const data = query.data;

  const handleSearch = () => {
    if (!draft.startDate || !draft.endDate) {
      toast.warning('请选择开始日期和结束日期');
      return;
    }
    if (draft.startDate > draft.endDate) {
      toast.warning('开始日期不能晚于结束日期');
      return;
    }
    const diff = daysBetween(draft.startDate, draft.endDate);
    if (diff === null) {
      toast.warning('日期格式不正确，请重新选择');
      return;
    }
    if (diff + 1 > MAX_RANGE_DAYS) {
      toast.warning(`查询区间不能超过 ${MAX_RANGE_DAYS} 天`);
      return;
    }
    setApplied({ ...draft });
    setSearchTick((tick) => tick + 1);
  };

  const handleReset = () => {
    const defaults = createDefaultFilters();
    setDraft(defaults);
    setApplied(defaults);
    setSearchTick((tick) => tick + 1);
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('财务汇总已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新财务汇总失败'));
    }
  };

  const metrics = useMemo<MetricItem[]>(() => {
    if (!data) return [];
    const totals = data.totals;
    return [
      {
        key: 'orderCount',
        label: '订单数',
        value: totals.orderCount.toLocaleString('zh-CN'),
        hint: '区间内创建订单总数',
        icon: 'file-text',
        iconClass: 'bg-info-50 text-info-600',
      },
      {
        key: 'paidOrderCount',
        label: '支付订单数',
        value: totals.paidOrderCount.toLocaleString('zh-CN'),
        hint: '支付成功订单数',
        icon: 'check-circle',
        iconClass: 'bg-success-50 text-success-600',
      },
      {
        key: 'payAmount',
        label: '收款',
        value: formatMoney(totals.payAmount),
        hint: '支付成功订单金额',
        icon: 'wallet',
        iconClass: 'bg-brand-50 text-brand-600',
      },
      {
        key: 'refundAmount',
        label: '退款',
        value: formatMoney(totals.refundAmount),
        hint: '成功退款金额',
        icon: 'rotate-ccw',
        iconClass: 'bg-danger-50 text-danger-600',
      },
      {
        key: 'netAmount',
        label: '净收入',
        value: formatMoney(totals.netAmount),
        hint: '收款 - 退款',
        icon: 'trending-up',
        iconClass: 'bg-success-50 text-success-600',
      },
      {
        key: 'feeAmount',
        label: '手续费',
        value: formatMoney(totals.feeAmount),
        hint: '当前渠道手续费为 0',
        icon: 'receipt',
        iconClass: 'bg-warning-50 text-warning-600',
      },
      {
        key: 'cancelCount',
        label: '取消数',
        value: totals.cancelCount.toLocaleString('zh-CN'),
        hint: '区间内取消订单数',
        icon: 'x-circle',
        iconClass: 'bg-ink-100 text-ink-500',
      },
      {
        key: 'avgOrderAmount',
        label: '客单价',
        value: formatMoney(totals.avgOrderAmount),
        hint: '收款 ÷ 支付订单数',
        icon: 'calculator',
        iconClass: 'bg-info-50 text-info-600',
      },
    ];
  }, [data]);

  const chartOption = useMemo<ChartOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const rows = data.rows;
    const isDay = applied.granularity === 'day';
    const labels = rows.map((row) => (isDay ? row.date.slice(5) : row.date));

    return {
      animationDuration: 500,
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'shadow',
          shadowStyle: { color: 'rgba(28, 25, 23, 0.04)' },
        },
        backgroundColor: '#ffffff',
        borderColor: '#e7e5e4',
        borderWidth: 1,
        padding: [10, 12],
        textStyle: { color: '#1c1917', fontSize: 12 },
        extraCssText: 'border-radius: 12px; box-shadow: 0 8px 24px -12px rgb(12 10 9 / 0.25);',
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const dataIndex = list[0]?.dataIndex ?? 0;
          const row: FinanceSummaryRowDto | undefined = rows[dataIndex];
          if (!row) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${row.date}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">收款</span><span style="font-weight:600;">${formatMoney(row.payAmount)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">退款</span><span>${formatMoney(row.refundAmount)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">净收入</span><span style="font-weight:600;">${formatMoney(row.netAmount)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">下单 / 支付</span><span>${row.orderCount} / ${row.paidOrderCount} 单</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">取消 / 客单价</span><span>${row.cancelCount} 单 / ${formatMoney(row.avgOrderAmount)}</span></div>`,
          ].join('');
        },
      },
      legend: {
        top: 0,
        right: 0,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 16,
        textStyle: { color: '#57534e', fontSize: 12 },
        data: ['收款', '退款', '净收入'],
      },
      grid: { left: 8, right: 8, top: 44, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: labels,
        axisLine: { lineStyle: { color: '#e7e5e4' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          margin: 12,
          interval: rows.length > 20 ? 'auto' : 0,
          rotate: rows.length > 14 ? 30 : 0,
        },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          formatter: (value: string | number) => formatAxisMoney(value),
        },
        splitLine: { lineStyle: { color: '#f5f5f4', type: 'dashed' } },
      },
      series: [
        {
          name: '收款',
          type: 'bar',
          data: rows.map((row) => toChartNumber(row.payAmount)),
          barMaxWidth: 26,
          barGap: '20%',
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: '#ff8654' },
                { offset: 1, color: '#ff5a1f' },
              ],
            },
          },
          emphasis: { itemStyle: { color: '#ea4a12' } },
        },
        {
          name: '退款',
          type: 'bar',
          data: rows.map((row) => toChartNumber(row.refundAmount)),
          barMaxWidth: 26,
          itemStyle: { borderRadius: [6, 6, 0, 0], color: '#f87171' },
          emphasis: { itemStyle: { color: '#ef4444' } },
        },
        {
          name: '净收入',
          type: 'line',
          data: rows.map((row) => toChartNumber(row.netAmount)),
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 6,
          showSymbol: rows.length <= 31,
          lineStyle: { width: 2.5, color: '#292524' },
          itemStyle: { color: '#292524', borderColor: '#ffffff', borderWidth: 2 },
          emphasis: { scale: 1.4 },
        },
      ],
    };
  }, [data, applied.granularity]);

  const chartAriaLabel = data
    ? `财务${applied.granularity === 'month' ? '月度' : '日度'}汇总趋势：收款 ${formatMoney(
        data.totals.payAmount,
      )}，退款 ${formatMoney(data.totals.refundAmount)}，净收入 ${formatMoney(data.totals.netAmount)}`
    : '财务汇总趋势图';

  const handleExport = () => {
    if (!data || data.rows.length === 0) {
      toast.warning('暂无可导出的明细数据');
      return;
    }
    const dateLabel = applied.granularity === 'month' ? '月份' : '日期';
    const header = [
      dateLabel,
      '下单数',
      '支付订单数',
      '收款',
      '退款',
      '净收入',
      '手续费',
      '取消订单数',
      '客单价',
    ];
    const lines = [header.map(escapeCsv).join(',')];
    data.rows.forEach((row) => {
      lines.push(
        [
          row.date,
          row.orderCount,
          row.paidOrderCount,
          row.payAmount,
          row.refundAmount,
          row.netAmount,
          row.feeAmount,
          row.cancelCount,
          row.avgOrderAmount,
        ]
          .map(escapeCsv)
          .join(','),
      );
    });
    const totals = data.totals;
    lines.push(
      [
        '合计',
        totals.orderCount,
        totals.paidOrderCount,
        totals.payAmount,
        totals.refundAmount,
        totals.netAmount,
        totals.feeAmount,
        totals.cancelCount,
        totals.avgOrderAmount,
      ]
        .map(escapeCsv)
        .join(','),
    );
    const csv = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `finance-summary_${data.startDate}_${data.endDate}_${applied.granularity}.csv`;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    toast.success('汇总明细 CSV 已导出');
  };

  const showError = query.isError && !data;

  return (
    <div className="space-y-5">
      <PageHeader title="日/月汇总" description={`按天或按月汇总收款、退款与净收入（区间最长 ${MAX_RANGE_DAYS} 天）`} />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="开始日期" htmlFor="summary-start-date">
          <Input
            id="summary-start-date"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, startDate: event.target.value }))
            }
          />
        </FormField>
        <FormField label="结束日期" htmlFor="summary-end-date">
          <Input
            id="summary-end-date"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(event) => setDraft((prev) => ({ ...prev, endDate: event.target.value }))}
          />
        </FormField>
        <FormField label="汇总粒度" htmlFor="summary-granularity">
          <Select
            id="summary-granularity"
            value={draft.granularity}
            options={GRANULARITY_OPTIONS}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                granularity: event.target.value === 'month' ? 'month' : 'day',
              }))
            }
          />
        </FormField>
      </FilterBar>

      {query.isLoading ? (
        <SummarySkeleton />
      ) : showError ? (
        <QueryErrorState
          title="财务汇总加载失败"
          message={getErrorMessage(query.error, '无法获取财务汇总数据，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : data ? (
        <div className="space-y-5">
          <section
            aria-label="财务汇总指标"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {metrics.map((item) => (
              <MetricCard key={item.key} item={item} />
            ))}
          </section>

          <Card className="min-w-0">
            <CardHeader>
              <div>
                <CardTitle>收支趋势</CardTitle>
                <CardDescription className="mt-1">
                  {applied.granularity === 'month' ? '按月' : '按天'}对比收款、退款与净收入
                </CardDescription>
              </div>
              <Tag tone="neutral" variant="soft" size="sm">
                {data.startDate} ~ {data.endDate}
              </Tag>
            </CardHeader>
            <CardContent>
              <div style={{ height: CHART_HEIGHT }}>
                {chartOption ? (
                  <Chart option={chartOption} height={CHART_HEIGHT} ariaLabel={chartAriaLabel} />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <Empty
                      size="sm"
                      icon="bar-chart"
                      title="暂无趋势数据"
                      description="所选区间内暂无财务汇总数据，试试调整日期范围"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <DataTable
            columns={columns}
            data={data.rows}
            rowKey="date"
            title={`汇总明细（${data.rows.length} 条）`}
            minWidth={1080}
            maxHeight={560}
            showColumnSettings
            columnStorageKey="admin:finance:summary:columns"
            onExport={handleExport}
            exportLabel="导出 CSV"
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
                icon="calculator"
                title="暂无汇总明细"
                description="所选区间内没有订单与退款数据，换个时间范围试试"
              />
            }
          />
        </div>
      ) : null}
    </div>
  );
}
