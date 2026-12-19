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
  Icon,
  Skeleton,
  Tag,
  cn,
  useToast,
  type DataTableColumn,
  type IconName,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { Chart, type ChartOption } from '@/components/Chart';
import { PageHeader } from '@/components/PageHeader';
import { downloadWithAuth } from '@/lib/download';
import { QueryErrorState } from './components/QueryErrorState';
import {
  escapeHtml,
  formatAxisMoney,
  toChartNumber,
  truncateText,
} from './reportUtils';
import type { InventoryReportDto, SlowMovingSkuDto } from './types';

const CHART_HEIGHT = 340;
const TOP_CHART_COUNT = 10;

async function fetchInventoryReport(): Promise<InventoryReportDto> {
  return apiCall<InventoryReportDto>(adminClient.GET('/api/admin/reports/inventory'));
}

const columns: DataTableColumn<SlowMovingSkuDto>[] = [
  {
    key: 'product',
    title: '商品',
    width: 220,
    className: 'max-w-[240px]',
    render: (row) => (
      <div className="min-w-[160px]">
        <p className="truncate font-medium text-ink-900" title={row.productName}>
          {row.productName || `商品 #${row.productId}`}
        </p>
        <p className="mt-0.5 text-xs text-ink-400">商品 ID {row.productId}</p>
      </div>
    ),
  },
  {
    key: 'sku',
    title: 'SKU',
    width: 220,
    className: 'max-w-[240px]',
    render: (row) => (
      <div className="min-w-[140px]">
        <p className="truncate text-ink-800" title={row.skuName}>
          {row.skuName || '默认规格'}
        </p>
        <p className="mt-0.5 truncate font-mono text-xs text-ink-400" title={row.skuCode}>
          {row.skuCode || `SKU #${row.skuId}`}
        </p>
      </div>
    ),
  },
  {
    key: 'stock',
    title: '库存',
    align: 'right',
    render: (row) => (
      <span className="font-medium tabular-nums">{row.stock.toLocaleString('zh-CN')}</span>
    ),
  },
  {
    key: 'stockValue',
    title: '库存金额',
    align: 'right',
    render: (row) => (
      <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
        {formatMoney(row.stockValue)}
      </span>
    ),
  },
  {
    key: 'salesQty90d',
    title: '近 90 天销量',
    align: 'right',
    render: (row) => (
      <span className="text-ink-400 tabular-nums">{row.salesQty90d.toLocaleString('zh-CN')}</span>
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

function InventorySkeleton() {
  return (
    <div
      className="space-y-5"
      aria-busy="true"
      aria-live="polite"
      aria-label="正在加载库存报表"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-9 w-9" radius="xl" />
            </div>
            <Skeleton className="mt-3 h-7 w-28" />
            <Skeleton className="mt-4 h-3.5 w-36" />
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <div className="space-y-2">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3 w-56" />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[340px] w-full" radius="xl" />
        </CardContent>
      </Card>
      <DataTable
        columns={columns}
        data={[]}
        loading
        rowKey="skuId"
        title="滞销 SKU 明细"
        minWidth={840}
        skeletonRows={6}
        showColumnSettings={false}
      />
    </div>
  );
}

/** 库存报表：库存核心指标、滞销库存金额 Top 10 图表与滞销 SKU 明细。 */
export default function InventoryReportPage() {
  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadWithAuth('/api/admin/reports/inventory/export', 'inventory_report.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出库存报表失败'));
    } finally {
      setExporting(false);
    }
  };
  const toast = useToast();

  const query = useQuery({
    queryKey: ['admin', 'reports', 'inventory'],
    queryFn: fetchInventoryReport,
  });

  const data = query.data;

  const handleRefresh = async () => {
    const result = await query.refetch();
    if (result.isSuccess) {
      toast.success('库存报表已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新库存报表失败'));
    }
  };

  const metrics = useMemo<MetricItem[]>(() => {
    if (!data) return [];
    return [
      {
        key: 'skuCount',
        label: 'SKU 总数',
        value: data.skuCount.toLocaleString('zh-CN'),
        hint: '全部商品 SKU 数量',
        icon: 'box',
        iconClass: 'bg-info-50 text-info-600',
      },
      {
        key: 'totalStock',
        label: '库存总量',
        value: data.totalStock.toLocaleString('zh-CN'),
        hint: '各 SKU 库存数量合计',
        icon: 'boxes',
        iconClass: 'bg-brand-50 text-brand-600',
      },
      {
        key: 'totalStockValue',
        label: '库存总金额',
        value: formatMoney(data.totalStockValue),
        hint: '按成本价估算的库存金额',
        icon: 'wallet',
        iconClass: 'bg-success-50 text-success-600',
      },
      {
        key: 'lowStockCount',
        label: '低库存 SKU',
        value: data.lowStockCount.toLocaleString('zh-CN'),
        hint:
          data.lowStockCount > 0 ? '低于库存预警值，建议及时补货' : '当前没有低于预警值的 SKU',
        icon: 'alert-circle',
        iconClass:
          data.lowStockCount > 0 ? 'bg-warning-50 text-warning-600' : 'bg-ink-100 text-ink-500',
      },
      {
        key: 'slowMovingCount',
        label: '滞销 SKU',
        value: data.slowMovingCount.toLocaleString('zh-CN'),
        hint: '近 90 天无销售记录的 SKU 数量',
        icon: 'history',
        iconClass:
          data.slowMovingCount > 0 ? 'bg-danger-50 text-danger-600' : 'bg-ink-100 text-ink-500',
      },
      {
        key: 'turnoverDays',
        label: '库存周转天数',
        value: data.turnoverDays ? `${data.turnoverDays} 天` : '—',
        hint: '库存总金额 ÷ 近 30 天日均销售成本',
        icon: 'clock',
        iconClass: 'bg-info-50 text-info-600',
      },
    ];
  }, [data]);

  const chartRows = useMemo(() => {
    if (!data) return [];
    return [...data.slowMoving]
      .sort((a, b) => toChartNumber(b.stockValue) - toChartNumber(a.stockValue))
      .slice(0, TOP_CHART_COUNT);
  }, [data]);

  const chartOption = useMemo<ChartOption | null>(() => {
    if (chartRows.length === 0) return null;
    // 横向柱状图类目默认自下而上，反转后使库存金额最高的 SKU 展示在顶部
    const ordered = [...chartRows].reverse();
    const names = ordered.map((row) =>
      truncateText(
        `${row.productName || `商品 #${row.productId}`} · ${
          row.skuName || row.skuCode || `SKU #${row.skuId}`
        }`,
        16,
      ),
    );
    const values = ordered.map((row) => toChartNumber(row.stockValue));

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
          const items = Array.isArray(params) ? params : [params];
          const dataIndex = items[0]?.dataIndex ?? 0;
          const row: SlowMovingSkuDto | undefined = ordered[dataIndex];
          if (!row) return '';
          const productName = escapeHtml(row.productName || `商品 #${row.productId}`);
          const skuText = escapeHtml(
            `${row.skuName || '默认规格'}${row.skuCode ? `（${row.skuCode}）` : ''}`,
          );
          return [
            `<div style="font-weight:600;margin-bottom:4px;">${productName}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">SKU</span><span>${skuText}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">库存金额</span><span style="font-weight:600;">${formatMoney(row.stockValue)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">库存数量</span><span>${row.stock.toLocaleString('zh-CN')} 件</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">近 90 天销量</span><span>${row.salesQty90d.toLocaleString('zh-CN')} 件</span></div>`,
          ].join('');
        },
      },
      grid: { left: 8, right: 24, top: 12, bottom: 4, containLabel: true },
      xAxis: {
        type: 'value',
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          formatter: (value: string | number) => formatAxisMoney(value),
        },
        splitLine: { lineStyle: { color: '#f5f5f4', type: 'dashed' } },
      },
      yAxis: {
        type: 'category',
        data: names,
        axisLine: { lineStyle: { color: '#e7e5e4' } },
        axisTick: { show: false },
        axisLabel: { color: '#57534e', fontSize: 11, margin: 12 },
      },
      series: [
        {
          name: '库存金额',
          type: 'bar',
          data: values,
          barMaxWidth: 22,
          itemStyle: {
            borderRadius: [0, 7, 7, 0],
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: '#fca5a5' },
                { offset: 1, color: '#ef4444' },
              ],
            },
          },
          emphasis: { itemStyle: { color: '#dc2626' } },
        },
      ],
    };
  }, [chartRows]);

  const chartAriaLabel = `滞销库存金额 Top ${chartRows.length} 横向柱状图，按库存金额降序展示`;
  const showError = query.isError && !data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="库存报表"
        description="查看 SKU 库存总量、库存金额、低库存与滞销库存情况"
        actions={
          <Button
            variant="outline"
            leftIcon={<Icon name="download" size={15} />}
            loading={exporting}
            onClick={() => void handleExport()}
          >
            导出 CSV
          </Button>
        }
      />

      {query.isLoading ? (
        <InventorySkeleton />
      ) : showError ? (
        <QueryErrorState
          title="库存报表加载失败"
          message={getErrorMessage(query.error, '无法获取库存报表数据，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : data ? (
        <div className="space-y-5">
          <section
            aria-label="库存核心指标"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {metrics.map((item) => (
              <MetricCard key={item.key} item={item} />
            ))}
          </section>

          <Card className="min-w-0">
            <CardHeader>
              <div>
                <CardTitle>滞销库存金额 Top 10</CardTitle>
                <CardDescription className="mt-1">
                  按库存金额降序展示前 10 个滞销 SKU（近 90 天无销量）
                </CardDescription>
              </div>
              <Tag
                tone={chartRows.length > 0 ? 'danger' : 'neutral'}
                variant="soft"
                size="sm"
              >
                {chartRows.length > 0 ? `Top ${chartRows.length}` : '无滞销'}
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
                      icon="boxes"
                      title="暂无滞销库存"
                      description="近 90 天内所有 SKU 均有销售，暂无滞销库存"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <DataTable
            columns={columns}
            data={data.slowMoving}
            rowKey="skuId"
            title={`滞销 SKU 明细（展示 ${data.slowMoving.length} 条${
              data.slowMovingCount > data.slowMoving.length
                ? ` / 共 ${data.slowMovingCount} 个`
                : ''
            }）`}
            minWidth={840}
            maxHeight={560}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin:reports:inventory:columns"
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
                icon="boxes"
                title="暂无滞销 SKU"
                description="近 90 天内所有 SKU 均有销售，库存周转良好"
              />
            }
          />
        </div>
      ) : null}
    </div>
  );
}
