import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  Icon,
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type IconName,
} from '@sylvie/ui';
import { ORDER_STATUS, formatDateTime, formatMoney, type OrderStatus } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { downloadWithAuth } from '@/lib/download';
import { useAdminPerm } from '@/lib/permissions';
import { Chart, type ChartOption } from '@/components/Chart';
import { PageHeader } from '@/components/PageHeader';

type DashboardDto = components['schemas']['DashboardDto'];
type DashboardTrendPoint = components['schemas']['DashboardTrendPointDto'];

const RANGE_OPTIONS = [
  { value: 1, label: '今日' },
  { value: 7, label: '近 7 天' },
  { value: 30, label: '近 30 天' },
] as const;

type RangeDays = (typeof RANGE_OPTIONS)[number]['value'];

async function fetchDashboard(days: RangeDays): Promise<DashboardDto> {
  return apiCall<DashboardDto>(
    adminClient.GET('/api/admin/reports/dashboard', { params: { query: { days } } }),
  );
}

function parseRate(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const normalized = raw.replace('%', '').trim();
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function formatPercent(raw: string | null | undefined): string {
  const value = parseRate(raw);
  return value === null ? '—' : `${value.toFixed(2)}%`;
}

function formatRateDelta(raw: string | null | undefined): string {
  const value = parseRate(raw);
  if (value === null) return '—';
  if (value === 0) return '持平';
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function formatAxisMoney(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 10000) return `¥${(num / 10000).toFixed(1)}万`;
  return `¥${Math.round(num)}`;
}

function CompareBadge({ rate }: { rate: string }) {
  const value = parseRate(rate);
  if (value === null) {
    return <span className="text-ink-400">环比 —</span>;
  }
  const isUp = value > 0;
  const isDown = value < 0;
  const toneClass = isUp
    ? 'bg-success-50 text-success-700'
    : isDown
      ? 'bg-danger-50 text-danger-700'
      : 'bg-ink-100 text-ink-600';
  const icon: IconName = isUp ? 'chevron-up' : isDown ? 'chevron-down' : 'minus';

  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
          toneClass,
        )}
      >
        <Icon name={icon} size={12} strokeWidth={2.4} />
        {value > 0 ? '+' : ''}
        {value.toFixed(2)}%
      </span>
      <span className="text-ink-400">较上期</span>
    </span>
  );
}

interface KpiItem {
  key: string;
  label: string;
  value: string;
  icon: IconName;
  iconClass: string;
  hint?: string;
  rate?: string;
  to?: string;
}

function KpiCard({ item }: { item: KpiItem }) {
  const body = (
    <>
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
      <div className="mt-3 flex min-h-5 items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {item.rate !== undefined ? <CompareBadge rate={item.rate} /> : null}
          {item.hint ? <span className="text-ink-500">{item.hint}</span> : null}
        </div>
        {item.to ? (
          <Icon
            name="arrow-right"
            size={14}
            className="shrink-0 text-ink-300 transition-colors group-hover:text-brand-500"
          />
        ) : null}
      </div>
    </>
  );

  if (item.to) {
    return (
      <Link
        to={item.to}
        className="group block min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-muted"
      >
        <Card interactive className="h-full p-5">
          {body}
        </Card>
      </Link>
    );
  }

  return <Card className="h-full p-5">{body}</Card>;
}

interface StatusEntry {
  key: string;
  label: string;
  color: string;
  count: number;
}

interface QuickEntry {
  key: string;
  title: string;
  description: string;
  to: string;
  permission: string;
  icon: IconName;
  iconClass: string;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载看板数据">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Card key={index} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-9" radius="xl" />
            </div>
            <Skeleton className="mt-3 h-7 w-28" />
            <Skeleton className="mt-4 h-4 w-32" />
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="min-w-0 p-5 xl:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-3 w-44" />
            </div>
            <Skeleton className="h-6 w-16" radius="lg" />
          </div>
          <Skeleton className="mt-5 h-[300px] w-full" radius="xl" />
        </Card>
        <Card className="min-w-0 p-5">
          <div className="space-y-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3 w-36" />
          </div>
          <Skeleton className="mt-5 h-[300px] w-full" radius="xl" />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="min-w-0 p-5">
          <Skeleton className="h-5 w-24" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="h-11 w-11" radius="xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </Card>
        <Card className="min-w-0 p-5 xl:col-span-2">
          <Skeleton className="h-5 w-24" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-5 w-16" radius="lg" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function DashboardError({
  message,
  code,
  onRetry,
  retrying,
}: {
  message: string;
  code?: number;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">看板数据加载失败</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <Button
          className="mt-5"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重试
        </Button>
      </div>
    </Card>
  );
}

/** 数据看板：KPI、双轴趋势图、订单状态环形图、热销商品、最近订单与快捷入口。 */
export default function DashboardPage() {
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const [days, setDays] = useState<RangeDays>(7);

  const query = useQuery({
    queryKey: ['admin', 'reports', 'dashboard', days],
    queryFn: () => fetchDashboard(days),
    staleTime: 30_000,
    retry: 1,
  });

  const data = query.data;

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) toast.success('看板数据已刷新');
  };

  const canViewOrders = hasPerm('order:view');
  const canViewInventory = hasPerm('inventory:view');
  const canViewAfterSale = hasPerm('aftersale:view');
  const canEditProduct = hasPerm('product:update');
  const canViewProductRank = hasPerm('report:product');

  const kpis = useMemo<KpiItem[]>(() => {
    if (!data) return [];
    const m = data.metrics;
    const c = data.compare;
    return [
      {
        key: 'gmv',
        label: 'GMV',
        value: formatMoney(m.gmv),
        icon: 'wallet',
        iconClass: 'bg-brand-50 text-brand-600',
        rate: c.gmvRate,
        hint: '已支付商品金额',
      },
      {
        key: 'netSales',
        label: '净销售额',
        value: formatMoney(m.netSales),
        icon: 'receipt',
        iconClass: 'bg-success-50 text-success-600',
        hint: '已扣除退款金额',
      },
      {
        key: 'orders',
        label: '订单量',
        value: m.orderCount.toLocaleString('zh-CN'),
        icon: 'file-text',
        iconClass: 'bg-info-50 text-info-600',
        rate: c.orderCountRate,
        hint: `支付订单 ${m.paidOrderCount} 单 · 环比 ${formatRateDelta(c.paidOrderCountRate)}`,
      },
      {
        key: 'avgOrderAmount',
        label: '客单价',
        value: formatMoney(m.avgOrderAmount),
        icon: 'calculator',
        iconClass: 'bg-warning-50 text-warning-600',
        rate: c.avgOrderAmountRate,
        hint: '剔除全额退款订单',
      },
      {
        key: 'refundRate',
        label: '退款率',
        value: formatPercent(m.refundRate),
        icon: 'rotate-ccw',
        iconClass: 'bg-danger-50 text-danger-600',
        hint: '退款成功 ÷ 支付订单',
      },
      {
        key: 'payConversionRate',
        label: '支付转化率',
        value: formatPercent(m.payConversionRate),
        icon: 'trending-up',
        iconClass: 'bg-brand-50 text-brand-600',
        hint: `支付订单 ÷ 商品详情 UV（${m.productUv.toLocaleString('zh-CN')}）`,
      },
      {
        key: 'orderConversionRate',
        label: '下单转化率',
        value: formatPercent(m.orderConversionRate),
        icon: 'bar-chart',
        iconClass: 'bg-info-50 text-info-600',
        hint: '提交订单 ÷ 商品详情 UV',
      },
      {
        key: 'pendingDeliver',
        label: '待发货',
        value: m.pendingDeliverCount.toLocaleString('zh-CN'),
        icon: 'truck',
        iconClass: 'bg-info-50 text-info-600',
        hint: '等待仓库发货',
        to: canViewOrders ? '/orders/list?status=1' : undefined,
      },
      {
        key: 'lowStock',
        label: '低库存',
        value: m.lowStockCount.toLocaleString('zh-CN'),
        icon: 'boxes',
        iconClass:
          m.lowStockCount > 0 ? 'bg-warning-50 text-warning-600' : 'bg-ink-100 text-ink-500',
        hint: '低于库存预警值',
        to: canViewInventory ? '/inventory/stocks?lowStock=1' : undefined,
      },
      {
        key: 'pendingAfterSale',
        label: '处理中售后',
        value: m.pendingAfterSaleCount.toLocaleString('zh-CN'),
        icon: 'undo',
        iconClass: 'bg-warning-50 text-warning-600',
        hint: '等待客服处理',
        to: canViewAfterSale ? '/after-sales/list' : undefined,
      },
    ];
  }, [data, canViewOrders, canViewInventory, canViewAfterSale]);

  const trendOption = useMemo<ChartOption | null>(() => {
    if (!data || data.trend.length === 0) return null;
    const trend = data.trend;
    const dates = trend.map((point) => point.date.slice(5));
    const gmvValues = trend.map((point) => {
      const value = Number.parseFloat(point.gmv);
      return Number.isFinite(value) ? value : 0;
    });
    const orderValues = trend.map((point) => point.orderCount);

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
          const point: DashboardTrendPoint | undefined = trend[dataIndex];
          if (!point) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${point.date}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">GMV</span><span style="font-weight:600;">${formatMoney(point.gmv)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">订单量</span><span>${point.orderCount} 单（支付 ${point.paidOrderCount} 单）</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">退款金额</span><span>${formatMoney(point.refundAmount)}</span></div>`,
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
        data: ['GMV', '订单量'],
      },
      grid: { left: 8, right: 8, top: 44, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: dates,
        axisLine: { lineStyle: { color: '#e7e5e4' } },
        axisTick: { show: false },
        axisLabel: { color: '#78716c', fontSize: 11, margin: 12 },
      },
      yAxis: [
        {
          type: 'value',
          splitNumber: 4,
          axisLabel: {
            color: '#78716c',
            fontSize: 11,
            formatter: (value: string | number) => formatAxisMoney(value),
          },
          splitLine: { lineStyle: { color: '#f5f5f4', type: 'dashed' } },
        },
        {
          type: 'value',
          splitNumber: 4,
          minInterval: 1,
          axisLabel: {
            color: '#78716c',
            fontSize: 11,
            formatter: (value: string | number) => String(value),
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'GMV',
          type: 'bar',
          yAxisIndex: 0,
          data: gmvValues,
          barMaxWidth: 30,
          itemStyle: {
            borderRadius: [7, 7, 0, 0],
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
          name: '订单量',
          type: 'line',
          yAxisIndex: 1,
          data: orderValues,
          smooth: 0.35,
          symbol: 'circle',
          symbolSize: 7,
          showSymbol: true,
          lineStyle: { width: 2.5, color: '#292524' },
          itemStyle: { color: '#292524', borderColor: '#ffffff', borderWidth: 2 },
          emphasis: { scale: 1.4 },
        },
      ],
    };
  }, [data]);

  const statusSummary = useMemo<{ total: number; entries: StatusEntry[] }>(() => {
    if (!data) return { total: 0, entries: [] };
    const counts = data.orderStatusCounts ?? {};
    const knownStatuses: OrderStatus[] = [0, 1, 2, 3, 4, 5];
    const entries: StatusEntry[] = knownStatuses.map((status) => {
      const meta = ORDER_STATUS[status];
      const rawCount = Number(counts[String(status)] ?? 0);
      return {
        key: String(status),
        label: meta.label,
        color: meta.color,
        count: Number.isFinite(rawCount) ? Math.max(0, rawCount) : 0,
      };
    });

    for (const [key, rawCount] of Object.entries(counts)) {
      if (knownStatuses.some((status) => String(status) === key)) continue;
      const count = Number(rawCount);
      entries.push({
        key,
        label: `状态 ${key}`,
        color: '#a8a29e',
        count: Number.isFinite(count) ? Math.max(0, count) : 0,
      });
    }

    const total = entries.reduce((sum, entry) => sum + entry.count, 0);
    return { total, entries };
  }, [data]);

  const statusOption = useMemo<ChartOption | null>(() => {
    if (statusSummary.total <= 0) return null;
    const { entries, total } = statusSummary;
    const visible = entries.filter((entry) => entry.count > 0);

    return {
      animationDuration: 500,
      tooltip: {
        trigger: 'item',
        backgroundColor: '#ffffff',
        borderColor: '#e7e5e4',
        borderWidth: 1,
        padding: [10, 12],
        textStyle: { color: '#1c1917', fontSize: 12 },
        extraCssText: 'border-radius: 12px; box-shadow: 0 8px 24px -12px rgb(12 10 9 / 0.25);',
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          const name = String(item?.name ?? '');
          const entry = entries.find((candidate) => candidate.label === name);
          if (!entry) return '';
          const percent = total > 0 ? (entry.count / total) * 100 : 0;
          return `<div style="font-weight:600;margin-bottom:4px;">${entry.label}</div><div style="color:#57534e;">${entry.count} 单 · 占比 ${percent.toFixed(1)}%</div>`;
        },
      },
      title: {
        text: String(total),
        subtext: '订单总数',
        left: 'center',
        top: '30%',
        textAlign: 'center',
        itemGap: 4,
        textStyle: { color: '#1c1917', fontSize: 26, fontWeight: 600 },
        subtextStyle: { color: '#78716c', fontSize: 12 },
      },
      legend: {
        bottom: 0,
        left: 'center',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        itemGap: 14,
        textStyle: { color: '#57534e', fontSize: 12 },
        formatter: (name: string) => {
          const entry = entries.find((candidate) => candidate.label === name);
          return entry ? `${name} ${entry.count}` : name;
        },
      },
      series: [
        {
          name: '订单状态',
          type: 'pie',
          radius: ['56%', '76%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#ffffff', borderWidth: 3, borderRadius: 5 },
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: visible.map((entry) => ({
            name: entry.label,
            value: entry.count,
            itemStyle: { color: entry.color },
          })),
        },
      ],
    };
  }, [statusSummary]);

  const quickEntries = useMemo<QuickEntry[]>(() => {
    if (!data) return [];
    const m = data.metrics;
    const entries: QuickEntry[] = [
      {
        key: 'deliver',
        title: '待发货订单',
        description: `${m.pendingDeliverCount} 单等待仓库发货`,
        to: '/orders/list?status=1',
        permission: 'order:view',
        icon: 'truck',
        iconClass: 'bg-info-50 text-info-600',
      },
      {
        key: 'lowStock',
        title: '低库存商品',
        description: `${m.lowStockCount} 个 SKU 低于预警值`,
        to: '/inventory/stocks?lowStock=1',
        permission: 'inventory:view',
        icon: 'boxes',
        iconClass:
          m.lowStockCount > 0 ? 'bg-warning-50 text-warning-600' : 'bg-ink-100 text-ink-500',
      },
      {
        key: 'afterSale',
        title: '处理中售后',
        description: `${m.pendingAfterSaleCount} 单等待处理`,
        to: '/after-sales/list',
        permission: 'aftersale:view',
        icon: 'rotate-ccw',
        iconClass: 'bg-warning-50 text-warning-600',
      },
      {
        key: 'productRank',
        title: '商品销售排行',
        description: '查看热销商品与销售额',
        to: '/reports/products',
        permission: 'report:product',
        icon: 'bar-chart',
        iconClass: 'bg-brand-50 text-brand-600',
      },
    ];
    return entries.filter((entry) => hasPerm(entry.permission));
  }, [data, hasPerm]);

  const trendAriaLabel = data
    ? `近 ${data.range.days} 天销售趋势：GMV ${formatMoney(data.metrics.gmv)}，订单量 ${data.metrics.orderCount} 单，支付订单 ${data.metrics.paidOrderCount} 单`
    : '销售趋势图';

  const statusAriaLabel =
    statusSummary.total > 0
      ? `订单状态分布：${statusSummary.entries
          .filter((entry) => entry.count > 0)
          .map((entry) => `${entry.label} ${entry.count} 单`)
          .join('，')}`
      : '订单状态分布图';

  const handleExport = async () => {
    try {
      await downloadWithAuth(`/api/admin/reports/dashboard/export?days=${days}`, 'dashboard.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出看板数据失败'));
    }
  };

  const rangeActions = (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="统计时间范围"
        className="inline-flex items-center rounded-xl border border-ink-200 bg-surface p-1 shadow-xs"
      >
        {RANGE_OPTIONS.map((option) => {
          const active = days === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setDays(option.value)}
              className={cn(
                'inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                active
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <Button
        variant="outline"
        leftIcon={<Icon name="download" size={15} />}
        onClick={() => void handleExport()}
      >
        导出 CSV
      </Button>
      <Button
        variant="outline"
        leftIcon={<Icon name="refresh" size={15} />}
        loading={query.isFetching}
        onClick={() => void handleRefresh()}
      >
        刷新
      </Button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="数据看板"
        description={
          data
            ? `统计区间 ${data.range.startDate} ~ ${data.range.endDate} · 实时经营概览`
            : '查看商城核心经营指标、销售趋势与待办事项'
        }
        actions={rangeActions}
      />

      {query.isLoading ? (
        <DashboardSkeleton />
      ) : !data ? (
        <DashboardError
          message={getErrorMessage(query.error, '无法获取看板数据，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <div className="space-y-5">
          {query.isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="alert-circle" size={16} className="shrink-0" />
                <span className="break-words">刷新失败：{getErrorMessage(query.error)}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                loading={query.isFetching}
                onClick={() => void handleRefresh()}
              >
                重试
              </Button>
            </div>
          ) : null}

          {/* 核心指标 */}
          <section aria-label="核心指标" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((item) => (
              <KpiCard key={item.key} item={item} />
            ))}
          </section>

          {/* 趋势图 + 订单状态环形图 */}
          <section aria-label="经营趋势" className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>销售趋势</CardTitle>
                  <CardDescription className="mt-1">
                    GMV 与订单量按日走势，双轴对照
                  </CardDescription>
                </div>
                <Tag tone="neutral" variant="soft" size="sm">
                  {data.range.days === 1 ? '今日' : `近 ${data.range.days} 天`}
                </Tag>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  {trendOption ? (
                    <Chart option={trendOption} height={300} ariaLabel={trendAriaLabel} />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Empty
                        size="sm"
                        icon="bar-chart"
                        title="暂无趋势数据"
                        description="所选时间范围内暂无销售数据，换个时间范围试试"
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <div>
                  <CardTitle>订单状态分布</CardTitle>
                  <CardDescription className="mt-1">所选区间内各状态订单占比</CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  {statusOption ? (
                    <Chart option={statusOption} height={300} ariaLabel={statusAriaLabel} />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Empty
                        size="sm"
                        icon="clipboard-check"
                        title="暂无订单状态数据"
                        description="所选时间范围内还没有订单"
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>

          {/* 热销商品 + 最近订单 */}
          <section aria-label="商品与订单" className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <Card className="min-w-0">
              <CardHeader>
                <div>
                  <CardTitle>热销商品</CardTitle>
                  <CardDescription className="mt-1">按销售额排序 TOP 5</CardDescription>
                </div>
                {canViewProductRank ? (
                  <Link
                    to="/reports/products"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    商品排行
                    <Icon name="arrow-right" size={13} />
                  </Link>
                ) : null}
              </CardHeader>
              <CardContent>
                {data.topProducts.length === 0 ? (
                  <Empty
                    size="sm"
                    icon="package"
                    title="暂无热销商品"
                    description="所选时间范围内还没有已支付商品数据"
                  />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {data.topProducts.map((product, index) => (
                      <li
                        key={product.productId}
                        className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums',
                            index < 3
                              ? 'bg-brand-50 text-brand-700'
                              : 'bg-ink-100 text-ink-500',
                          )}
                        >
                          {index + 1}
                        </span>
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.productName}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-ink-400">
                              <Icon name="package" size={18} />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {canEditProduct ? (
                            <Link
                              to={`/products/edit/${product.productId}`}
                              title={product.productName}
                              className="block truncate rounded-sm text-sm font-medium text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                            >
                              {product.productName}
                            </Link>
                          ) : (
                            <p
                              className="truncate text-sm font-medium text-ink-900"
                              title={product.productName}
                            >
                              {product.productName}
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-ink-500">
                            销量 {product.salesQty.toLocaleString('zh-CN')} 件
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold text-ink-900 tabular-nums">
                          {formatMoney(product.gmv)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0 xl:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>最近订单</CardTitle>
                  <CardDescription className="mt-1">最新创建的 5 笔订单</CardDescription>
                </div>
                {canViewOrders ? (
                  <Link
                    to="/orders/list"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                  >
                    全部订单
                    <Icon name="arrow-right" size={13} />
                  </Link>
                ) : null}
              </CardHeader>
              <CardContent>
                {data.recentOrders.length === 0 ? (
                  <Empty
                    size="sm"
                    icon="file-text"
                    title="暂无最近订单"
                    description="新订单产生后会显示在这里"
                  />
                ) : (
                  <div className="-mx-1 overflow-x-auto px-1">
                    <table className="w-full min-w-[520px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-ink-100 text-left text-xs text-ink-500">
                          <th scope="col" className="pb-2 font-medium">
                            订单号
                          </th>
                          <th scope="col" className="pb-2 font-medium">
                            下单时间
                          </th>
                          <th scope="col" className="pb-2 text-right font-medium">
                            应付金额
                          </th>
                          <th scope="col" className="pb-2 text-right font-medium">
                            状态
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink-100">
                        {data.recentOrders.map((order) => (
                          <tr key={order.orderNo} className="transition-colors hover:bg-ink-50/60">
                            <td className="py-3 pr-3">
                              <Link
                                to={`/orders/${order.orderNo}`}
                                className="rounded-sm font-mono text-[13px] font-medium text-ink-900 transition-colors hover:text-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                              >
                                {order.orderNo}
                              </Link>
                            </td>
                            <td className="py-3 pr-3 text-xs whitespace-nowrap text-ink-500">
                              {formatDateTime(order.createdAt)}
                            </td>
                            <td className="py-3 pr-3 text-right font-medium whitespace-nowrap text-ink-900 tabular-nums">
                              {formatMoney(order.payAmount)}
                            </td>
                            <td className="py-3 text-right">
                              <StatusBadge
                                map={ORDER_STATUS}
                                value={order.orderStatus}
                                size="sm"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* 快捷入口 */}
          {quickEntries.length > 0 ? (
            <section aria-label="快捷入口">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>快捷入口</CardTitle>
                    <CardDescription className="mt-1">待办事项与常用报表直达</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {quickEntries.map((entry) => (
                    <Link
                      key={entry.key}
                      to={entry.to}
                      className="group flex items-center gap-3 rounded-xl border border-ink-200/80 bg-surface p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
                    >
                      <span
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                          entry.iconClass,
                        )}
                      >
                        <Icon name={entry.icon} size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink-900">{entry.title}</p>
                        <p className="mt-0.5 truncate text-xs text-ink-500">{entry.description}</p>
                      </div>
                      <Icon
                        name="arrow-right"
                        size={15}
                        className="shrink-0 text-ink-300 transition-all group-hover:translate-x-0.5 group-hover:text-brand-500"
                      />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
