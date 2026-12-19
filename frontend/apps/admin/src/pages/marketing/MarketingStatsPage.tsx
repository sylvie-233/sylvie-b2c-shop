import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import type { components } from '@sylvie/api-client';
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
  Skeleton,
  StatusBadge,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
  type IconName,
} from '@sylvie/ui';
import {
  centsToYuan,
  formatMoney,
  getActivityTypeMeta,
  yuanToCents,
} from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { Chart, type ChartOption } from '@/components/Chart';
import {
  ACTIVITY_STATUS,
  FormErrorAlert,
  MetaTag,
  QueryErrorCard,
  RefreshErrorBanner,
  moneyToNumber,
  shiftDateString,
  shanghaiDateString,
} from './components/shared';

type ActivityEffectDto = components['schemas']['ActivityEffectDto'];

const EMPTY_ROWS: ActivityEffectDto[] = [];

const RANGE_PRESETS = [
  { label: '近 7 天', days: 7 },
  { label: '近 30 天', days: 30 },
  { label: '近 90 天', days: 90 },
] as const;

interface StatsRange {
  startDate: string;
  endDate: string;
}

async function fetchMarketingStats(range: StatsRange): Promise<ActivityEffectDto[]> {
  return apiCall<ActivityEffectDto[]>(
    adminClient.GET('/api/admin/marketing/stats', {
      params: {
        query: {
          startDate: range.startDate,
          endDate: range.endDate,
        },
      },
    }),
  );
}

function safeCents(raw: string | null | undefined): number {
  if (!raw) return 0;
  try {
    return yuanToCents(raw);
  } catch {
    return 0;
  }
}

function formatRoi(raw: string | null | undefined): string {
  if (!raw) return '—';
  try {
    const value = new Decimal(raw);
    return value.isFinite() ? value.toFixed(2) : '—';
  } catch {
    return '—';
  }
}

function formatAxisMoney(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 10000) return `¥${(num / 10000).toFixed(1)}万`;
  return `¥${Math.round(num)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function shortName(name: string, maxLength: number): string {
  const chars = Array.from(name);
  return chars.length > maxLength ? `${chars.slice(0, maxLength).join('')}…` : name;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  borderColor: '#e7e5e4',
  borderWidth: 1,
  padding: [10, 12] as [number, number],
  textStyle: { color: '#1c1917', fontSize: 12 },
  extraCssText: 'border-radius: 12px; box-shadow: 0 8px 24px -12px rgb(12 10 9 / 0.25);',
};

function KpiCard({
  label,
  value,
  icon,
  iconClass,
  hint,
}: {
  label: string;
  value: string;
  icon: IconName;
  iconClass: string;
  hint?: string;
}) {
  return (
    <Card className="h-full p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="pt-0.5 text-sm font-medium text-ink-500">{label}</p>
        <span
          className={cn(
            'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            iconClass,
          )}
        >
          <Icon name={icon} size={18} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-ink-900">{value}</p>
      {hint ? <p className="mt-3 min-h-5 text-xs text-ink-500">{hint}</p> : null}
    </Card>
  );
}

function StatsSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载活动效果数据">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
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
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-2 h-3 w-64" />
          <Skeleton className="mt-5 h-[340px] w-full" radius="xl" />
        </Card>
        <Card className="min-w-0 p-5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-2 h-3 w-48" />
          <Skeleton className="mt-5 h-[340px] w-full" radius="xl" />
        </Card>
      </div>
    </div>
  );
}

/** 活动效果分析：日期范围汇总卡片、GMV/优惠/ROI 柱状图与活动明细表。 */
export default function MarketingStatsPage() {
  const toast = useToast();
  const today = useMemo(() => shanghaiDateString(), []);
  const defaultRange = useMemo<StatsRange>(
    () => ({ startDate: shiftDateString(today, -29), endDate: today }),
    [today],
  );

  const [draft, setDraft] = useState<StatsRange>(defaultRange);
  const [range, setRange] = useState<StatsRange>(defaultRange);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'marketing', 'stats', range],
    queryFn: () => fetchMarketingStats(range),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const rows = query.data ?? EMPTY_ROWS;

  const activePresetDays = useMemo(() => {
    const found = RANGE_PRESETS.find(
      (preset) =>
        shiftDateString(today, -(preset.days - 1)) === range.startDate &&
        today === range.endDate,
    );
    return found?.days ?? null;
  }, [today, range]);

  const applyPreset = (days: number) => {
    const next: StatsRange = {
      startDate: shiftDateString(today, -(days - 1)),
      endDate: today,
    };
    setDraft(next);
    setRangeError(null);
    if (next.startDate === range.startDate && next.endDate === range.endDate) {
      void query.refetch();
    } else {
      setRange(next);
    }
  };

  const handleSearch = () => {
    const startDate = draft.startDate.trim();
    const endDate = draft.endDate.trim();
    if (!startDate || !endDate) {
      setRangeError('请选择完整的开始日期与结束日期');
      return;
    }
    if (startDate > endDate) {
      setRangeError('开始日期不能晚于结束日期，请调整日期范围');
      return;
    }
    setRangeError(null);
    if (startDate === range.startDate && endDate === range.endDate) {
      void query.refetch();
      return;
    }
    setRange({ startDate, endDate });
  };

  const handleReset = () => {
    setDraft(defaultRange);
    setRangeError(null);
    if (range.startDate === defaultRange.startDate && range.endDate === defaultRange.endDate) {
      void query.refetch();
    } else {
      setRange(defaultRange);
    }
  };

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) toast.success('活动效果数据已刷新');
  };

  /* ------------------------------ 汇总指标 ------------------------------ */
  const summary = useMemo(() => {
    let exposure = 0;
    let click = 0;
    let orderCount = 0;
    let gmvCents = 0;
    let discountCents = 0;
    for (const row of rows) {
      exposure += row.exposure;
      click += row.click;
      orderCount += row.orderCount;
      gmvCents += safeCents(row.gmv);
      discountCents += safeCents(row.discountAmount);
    }
    const gmv = centsToYuan(gmvCents);
    const discount = centsToYuan(discountCents);
    const discountDecimal = new Decimal(discount);
    const roi = discountDecimal.gt(0) ? new Decimal(gmv).div(discountDecimal).toFixed(2) : '—';
    const clickRate =
      exposure > 0 ? `${new Decimal(click).div(exposure).times(100).toFixed(2)}%` : '—';
    return {
      activityCount: rows.length,
      exposure,
      click,
      orderCount,
      gmv,
      discount,
      roi,
      clickRate,
    };
  }, [rows]);

  const kpis = useMemo(
    () => [
      {
        key: 'gmv',
        label: '活动 GMV',
        value: formatMoney(summary.gmv),
        icon: 'wallet' as IconName,
        iconClass: 'bg-brand-50 text-brand-600',
        hint: `共 ${summary.activityCount} 个活动 · 已支付活动订单商品金额`,
      },
      {
        key: 'discount',
        label: '优惠金额',
        value: formatMoney(summary.discount),
        icon: 'ticket' as IconName,
        iconClass: 'bg-warning-50 text-warning-600',
        hint: '活动与会员优惠让利合计',
      },
      {
        key: 'roi',
        label: '综合 ROI',
        value: summary.roi,
        icon: 'trending-up' as IconName,
        iconClass: 'bg-success-50 text-success-600',
        hint: '活动 GMV ÷ 优惠金额（倍）',
      },
      {
        key: 'orders',
        label: '活动订单',
        value: summary.orderCount.toLocaleString('zh-CN'),
        icon: 'file-text' as IconName,
        iconClass: 'bg-info-50 text-info-600',
        hint: '区间内已支付的活动订单数',
      },
      {
        key: 'exposure',
        label: '曝光量',
        value: summary.exposure.toLocaleString('zh-CN'),
        icon: 'eye' as IconName,
        iconClass: 'bg-info-50 text-info-600',
        hint: `点击率 ${summary.clickRate}`,
      },
      {
        key: 'click',
        label: '点击量',
        value: summary.click.toLocaleString('zh-CN'),
        icon: 'zap' as IconName,
        iconClass: 'bg-brand-50 text-brand-600',
        hint: '活动会场 / 活动页点击次数',
      },
    ],
    [summary],
  );

  /* ------------------------------ 图表配置 ------------------------------ */
  const gmvOption = useMemo<ChartOption | null>(() => {
    if (rows.length === 0) return null;
    const names = rows.map((row) => shortName(row.name, 12));
    return {
      animationDuration: 500,
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'shadow',
          shadowStyle: { color: 'rgba(28, 25, 23, 0.04)' },
        },
        ...TOOLTIP_STYLE,
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const dataIndex = list[0]?.dataIndex ?? 0;
          const row = rows[dataIndex];
          if (!row) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${escapeHtml(row.name)}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">活动 GMV</span><span style="font-weight:600;">${formatMoney(row.gmv)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">优惠金额</span><span style="font-weight:600;">${formatMoney(row.discountAmount)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">活动订单</span><span>${row.orderCount} 单</span></div>`,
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
        data: ['活动 GMV', '优惠金额'],
      },
      grid: { left: 8, right: 8, top: 44, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: '#e7e5e4' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          interval: 0,
          rotate: rows.length > 5 ? 24 : 0,
          overflow: 'truncate',
          width: 88,
          margin: 12,
        },
      },
      yAxis: {
        type: 'value',
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          formatter: (value: string | number) => formatAxisMoney(value),
        },
        splitLine: { lineStyle: { color: '#f0efed', type: 'solid' } },
      },
      series: [
        {
          name: '活动 GMV',
          type: 'bar',
          data: rows.map((row) => moneyToNumber(row.gmv)),
          barMaxWidth: 22,
          barGap: '18%',
          itemStyle: { color: '#ff5a1f', borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: '#ea4a12' } },
        },
        {
          name: '优惠金额',
          type: 'bar',
          data: rows.map((row) => moneyToNumber(row.discountAmount)),
          barMaxWidth: 22,
          itemStyle: { color: '#257de0', borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: '#1b64be' } },
        },
      ],
    };
  }, [rows]);

  const roiOption = useMemo<ChartOption | null>(() => {
    if (rows.length === 0) return null;
    const names = rows.map((row) => shortName(row.name, 8));
    return {
      animationDuration: 500,
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'shadow',
          shadowStyle: { color: 'rgba(28, 25, 23, 0.04)' },
        },
        ...TOOLTIP_STYLE,
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const dataIndex = list[0]?.dataIndex ?? 0;
          const row = rows[dataIndex];
          if (!row) return '';
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${escapeHtml(row.name)}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">ROI</span><span style="font-weight:600;">${formatRoi(row.roi)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">活动 GMV</span><span>${formatMoney(row.gmv)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">优惠金额</span><span>${formatMoney(row.discountAmount)}</span></div>`,
          ].join('');
        },
      },
      grid: { left: 8, right: 8, top: 24, bottom: 4, containLabel: true },
      xAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: '#e7e5e4' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          interval: 0,
          rotate: rows.length > 3 ? 32 : 0,
          overflow: 'truncate',
          width: 64,
          margin: 12,
        },
      },
      yAxis: {
        type: 'value',
        min: 0,
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          formatter: (value: string | number) => String(value),
        },
        splitLine: { lineStyle: { color: '#f0efed', type: 'solid' } },
      },
      series: [
        {
          name: 'ROI',
          type: 'bar',
          data: rows.map((row) => moneyToNumber(row.roi)),
          barMaxWidth: 26,
          itemStyle: { color: '#44403c', borderRadius: [4, 4, 0, 0] },
          emphasis: { itemStyle: { color: '#292524' } },
        },
      ],
    };
  }, [rows]);

  const gmvAriaLabel =
    rows.length > 0
      ? `活动 GMV 与优惠金额对比：${rows
          .map(
            (row) =>
              `${row.name} GMV ${formatMoney(row.gmv)}、优惠 ${formatMoney(row.discountAmount)}`,
          )
          .join('；')}`
      : '活动 GMV 与优惠金额对比图';

  const roiAriaLabel =
    rows.length > 0
      ? `活动 ROI 对比：${rows.map((row) => `${row.name} ROI ${formatRoi(row.roi)}`).join('；')}`
      : '活动 ROI 对比图';

  const columns: DataTableColumn<ActivityEffectDto>[] = [
    {
      key: 'name',
      title: '活动名',
      width: 240,
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-[210px] truncate font-medium text-ink-900" title={row.name}>
            {row.name}
          </p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-ink-500" title={row.activityNo}>
            {row.activityNo}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      title: '类型',
      width: 96,
      render: (row) => <MetaTag meta={getActivityTypeMeta(row.type)} />,
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={ACTIVITY_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'exposure',
      title: '曝光',
      width: 76,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => row.exposure.toLocaleString('zh-CN'),
    },
    {
      key: 'click',
      title: '点击',
      width: 72,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => row.click.toLocaleString('zh-CN'),
    },
    {
      key: 'orderCount',
      title: '下单量',
      width: 72,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => row.orderCount.toLocaleString('zh-CN'),
    },
    {
      key: 'gmv',
      title: 'GMV',
      width: 116,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => (
        <span className="font-medium text-ink-900">{formatMoney(row.gmv)}</span>
      ),
    },
    {
      key: 'discountAmount',
      title: '优惠金额',
      width: 110,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => formatMoney(row.discountAmount),
    },
    {
      key: 'roi',
      title: 'ROI',
      width: 76,
      align: 'right',
      className: 'tabular-nums whitespace-nowrap',
      render: (row) => (
        <span className="font-medium text-ink-900">{formatRoi(row.roi)}</span>
      ),
    },
  ];

  const rangeActions = (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="快捷日期范围"
        className="inline-flex items-center rounded-xl border border-ink-200 bg-surface p-1 shadow-xs"
      >
        {RANGE_PRESETS.map((preset) => {
          const active = activePresetDays === preset.days;
          return (
            <button
              key={preset.days}
              type="button"
              aria-pressed={active}
              onClick={() => applyPreset(preset.days)}
              className={cn(
                'inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                active
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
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
        title="活动效果"
        description={`统计区间 ${range.startDate} ~ ${range.endDate} · 聚合活动曝光、点击、订单、GMV、优惠金额与 ROI`}
        actions={rangeActions}
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="开始日期" htmlFor="stats-start-date">
          <Input
            id="stats-start-date"
            type="date"
            value={draft.startDate}
            invalid={Boolean(rangeError)}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, startDate: event.target.value }));
              setRangeError(null);
            }}
          />
        </FormField>
        <FormField label="结束日期" htmlFor="stats-end-date">
          <Input
            id="stats-end-date"
            type="date"
            value={draft.endDate}
            invalid={Boolean(rangeError)}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, endDate: event.target.value }));
              setRangeError(null);
            }}
          />
        </FormField>
      </FilterBar>

      {rangeError ? <FormErrorAlert message={rangeError} /> : null}

      {query.isError && !query.data ? (
        <QueryErrorCard
          title="活动效果数据加载失败"
          message={getErrorMessage(query.error, '无法获取活动效果统计，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <div className="space-y-5">
          {query.isError && query.data ? (
            <RefreshErrorBanner
              message={getErrorMessage(query.error)}
              onRetry={() => void handleRefresh()}
              retrying={query.isFetching}
            />
          ) : null}

          {query.isLoading ? (
            <StatsSkeleton />
          ) : (
            <>
              {/* 汇总指标 */}
              <section
                aria-label="活动效果汇总"
                className={cn(
                  'grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6',
                  query.isFetching ? 'opacity-70' : undefined,
                )}
              >
                {kpis.map((item) => (
                  <KpiCard
                    key={item.key}
                    label={item.label}
                    value={item.value}
                    icon={item.icon}
                    iconClass={item.iconClass}
                    hint={item.hint}
                  />
                ))}
              </section>

              {/* 柱状图：GMV/优惠金额与 ROI 分图展示（避免双 Y 轴误导） */}
              <section
                aria-label="活动效果图表"
                className={cn(
                  'grid grid-cols-1 gap-5 transition-opacity xl:grid-cols-3',
                  query.isFetching ? 'opacity-70' : undefined,
                )}
              >
                <Card className="min-w-0 xl:col-span-2">
                  <CardHeader>
                    <div>
                      <CardTitle>活动 GMV 与优惠金额</CardTitle>
                      <CardDescription className="mt-1">
                        按活动对比成交金额与让利金额，二者使用同一金额刻度
                      </CardDescription>
                    </div>
                    <Tag tone="neutral" variant="soft" size="sm">
                      单位：元
                    </Tag>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[340px]">
                      {gmvOption ? (
                        <Chart option={gmvOption} height={340} ariaLabel={gmvAriaLabel} />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <Empty
                            size="sm"
                            icon="bar-chart"
                            title="暂无活动 GMV 数据"
                            description="所选日期范围内暂无活动成交或优惠数据"
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="min-w-0">
                  <CardHeader>
                    <div>
                      <CardTitle>活动 ROI</CardTitle>
                      <CardDescription className="mt-1">
                        活动 GMV ÷ 优惠金额，数值越高表示让利效率越好
                      </CardDescription>
                    </div>
                    <Tag tone="neutral" variant="soft" size="sm">
                      倍数
                    </Tag>
                  </CardHeader>
                  <CardContent>
                    <div className="h-[340px]">
                      {roiOption ? (
                        <Chart option={roiOption} height={340} ariaLabel={roiAriaLabel} />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <Empty
                            size="sm"
                            icon="trending-up"
                            title="暂无 ROI 数据"
                            description="所选日期范围内暂无活动优惠与成交数据"
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </section>
            </>
          )}

          {/* 明细表（同时作为图表的数据表视图） */}
          <Card className="p-4 sm:p-5">
            <DataTable
              title={query.data ? `活动效果明细（共 ${rows.length} 个活动）` : '活动效果明细'}
              columns={columns}
              data={rows}
              rowKey="activityId"
              loading={query.isLoading}
              minWidth={1040}
              tableClassName="[&_th]:px-2.5 [&_td]:px-2.5"
              skeletonRows={5}
              showColumnSettings
              columnStorageKey="admin-marketing-stats-columns"
              className={query.isFetching && query.data ? 'opacity-70 transition-opacity' : undefined}
              empty={
                <Empty
                  icon="bar-chart"
                  title="暂无活动效果数据"
                  description={`所选日期范围（${range.startDate} ~ ${range.endDate}）内暂无活动曝光、订单或优惠数据，换个时间范围试试`}
                />
              }
            />
          </Card>
        </div>
      )}
    </div>
  );
}
