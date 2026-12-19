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
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { Chart, type ChartOption } from '@/components/Chart';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';
import { downloadWithAuth } from '@/lib/download';
import { QueryErrorState } from './components/QueryErrorState';
import {
  LIMIT_OPTIONS,
  SORT_OPTIONS,
  daysBetween,
  defaultDateRange,
  escapeHtml,
  formatAxisMoney,
  isPositiveIntegerText,
  toChartNumber,
  truncateText,
} from './reportUtils';
import type { ProductRankDto } from './types';

const CHART_HEIGHT = 340;
const TOP_CHART_COUNT = 10;

type SortKey = 'amount' | 'sales';

interface RankFilters {
  startDate: string;
  endDate: string;
  sort: SortKey;
  categoryId: string;
  limit: string;
}

function createDefaultFilters(): RankFilters {
  return {
    ...defaultDateRange(30),
    sort: 'amount',
    categoryId: '',
    limit: '50',
  };
}

async function fetchProductRank(filters: RankFilters): Promise<ProductRankDto[]> {
  const query: {
    startDate: string;
    endDate: string;
    sort: SortKey;
    categoryId?: number;
    limit: number;
  } = {
    startDate: filters.startDate,
    endDate: filters.endDate,
    sort: filters.sort,
    limit: Number(filters.limit),
  };
  const categoryText = filters.categoryId.trim();
  if (categoryText) query.categoryId = Number(categoryText);

  return apiCall<ProductRankDto[]>(
    adminClient.GET('/api/admin/reports/products', { params: { query } }),
  );
}

const columns: DataTableColumn<ProductRankDto>[] = [
  {
    key: 'rank',
    title: '排名',
    width: 76,
    render: (row) => (
      <span
        className={cn(
          'inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 text-xs font-semibold tabular-nums',
          row.rank <= 3 ? 'bg-brand-50 text-brand-700' : 'bg-ink-100 text-ink-500',
        )}
      >
        {row.rank}
      </span>
    ),
  },
  {
    key: 'image',
    title: '商品图',
    width: 76,
    render: (row) => (
      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-ink-100 bg-ink-50">
        {row.imageUrl ? (
          <img
            src={row.imageUrl}
            alt={row.productName || '商品图片'}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-ink-400">
            <Icon name="package" size={18} />
          </span>
        )}
      </div>
    ),
  },
  {
    key: 'productName',
    title: '名称',
    width: 240,
    className: 'max-w-[260px]',
    render: (row) => (
      <span className="block truncate font-medium text-ink-900" title={row.productName}>
        {row.productName || `商品 #${row.productId}`}
      </span>
    ),
  },
  {
    key: 'categoryAndId',
    title: '类目/ID',
    render: (row) => (
      <div className="space-y-0.5 text-xs whitespace-nowrap text-ink-500">
        <p>
          类目 ID <span className="font-mono text-ink-700">{row.categoryId}</span>
        </p>
        <p>
          商品 ID <span className="font-mono text-ink-700">{row.productId}</span>
        </p>
      </div>
    ),
  },
  {
    key: 'salesQty',
    title: '销量',
    align: 'right',
    render: (row) => (
      <span className="font-medium tabular-nums">{row.salesQty.toLocaleString('zh-CN')}</span>
    ),
  },
  {
    key: 'gmv',
    title: 'GMV',
    align: 'right',
    render: (row) => (
      <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">
        {formatMoney(row.gmv)}
      </span>
    ),
  },
  {
    key: 'orderCount',
    title: '订单数',
    align: 'right',
    render: (row) => (
      <span className="tabular-nums">{row.orderCount.toLocaleString('zh-CN')}</span>
    ),
  },
  {
    key: 'refundQty',
    title: '退款数量',
    align: 'right',
    render: (row) =>
      row.refundQty > 0 ? (
        <span className="text-danger-600 tabular-nums">
          {row.refundQty.toLocaleString('zh-CN')}
        </span>
      ) : (
        <span className="text-ink-400 tabular-nums">0</span>
      ),
  },
  {
    key: 'refundAmount',
    title: '退款金额',
    align: 'right',
    render: (row) =>
      row.refundQty > 0 || toChartNumber(row.refundAmount) > 0 ? (
        <span className="whitespace-nowrap text-danger-600 tabular-nums">
          {formatMoney(row.refundAmount)}
        </span>
      ) : (
        <span className="whitespace-nowrap text-ink-400 tabular-nums">
          {formatMoney(row.refundAmount)}
        </span>
      ),
  },
];

function RankSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载商品排行">
      <Card>
        <CardHeader>
          <div className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-52" />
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
        rowKey="productId"
        title="商品排行明细"
        minWidth={1180}
        skeletonRows={8}
        showColumnSettings={false}
      />
    </div>
  );
}

/** 商品排行：按销售额/销量分析热销商品，图表展示 Top 10，表格展示明细。 */
export default function ProductRankPage() {
  const toast = useToast();
  const [draft, setDraft] = useState<RankFilters>(() => createDefaultFilters());
  const [applied, setApplied] = useState<RankFilters>(() => createDefaultFilters());
  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({
        startDate: applied.startDate,
        endDate: applied.endDate,
        sort: applied.sort === 'sales' ? 'sales' : 'amount',
        limit: applied.limit,
      });
      if (applied.categoryId.trim()) params.set('categoryId', applied.categoryId.trim());
      await downloadWithAuth(`/api/admin/reports/products/export?${params.toString()}`, 'product_rank.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出商品排行失败'));
    } finally {
      setExporting(false);
    }
  };
  const [searchTick, setSearchTick] = useState(0);

  const query = useQuery({
    queryKey: ['admin', 'reports', 'products', applied, searchTick],
    queryFn: () => fetchProductRank(applied),
  });

  const data = query.data;
  const list = useMemo(() => data ?? [], [data]);

  const handleSearch = () => {
    if (!draft.startDate || !draft.endDate) {
      toast.warning('请选择开始日期和结束日期');
      return;
    }
    if (draft.startDate > draft.endDate) {
      toast.warning('开始日期不能晚于结束日期');
      return;
    }
    if (daysBetween(draft.startDate, draft.endDate) === null) {
      toast.warning('日期格式不正确，请重新选择');
      return;
    }
    const categoryText = draft.categoryId.trim();
    if (categoryText && !isPositiveIntegerText(categoryText)) {
      toast.warning('类目 ID 需为正整数');
      return;
    }
    setApplied({ ...draft, categoryId: categoryText });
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
      toast.success('商品排行已刷新');
    } else if (result.isError) {
      toast.error(getErrorMessage(result.error, '刷新商品排行失败'));
    }
  };

  const chartRows = useMemo(() => list.slice(0, TOP_CHART_COUNT), [list]);

  const chartOption = useMemo<ChartOption | null>(() => {
    if (chartRows.length === 0) return null;
    const isSales = applied.sort === 'sales';
    // 横向柱状图类目默认自下而上，反转后使排名靠前的商品展示在顶部
    const ordered = [...chartRows].reverse();
    const names = ordered.map((row) => truncateText(row.productName || `商品 #${row.productId}`, 14));
    const values = ordered.map((row) => (isSales ? row.salesQty : toChartNumber(row.gmv)));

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
          const row: ProductRankDto | undefined = ordered[dataIndex];
          if (!row) return '';
          const name = escapeHtml(row.productName || `商品 #${row.productId}`);
          return [
            `<div style="font-weight:600;margin-bottom:4px;">#${row.rank} ${name}</div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">销售额</span><span style="font-weight:600;">${formatMoney(row.gmv)}</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">销量</span><span>${row.salesQty.toLocaleString('zh-CN')} 件</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">订单数</span><span>${row.orderCount.toLocaleString('zh-CN')} 单</span></div>`,
            `<div style="display:flex;justify-content:space-between;gap:18px;"><span style="color:#78716c;">退款</span><span>${row.refundQty.toLocaleString('zh-CN')} 件 / ${formatMoney(row.refundAmount)}</span></div>`,
          ].join('');
        },
      },
      grid: { left: 8, right: 24, top: 12, bottom: 4, containLabel: true },
      xAxis: {
        type: 'value',
        minInterval: isSales ? 1 : undefined,
        axisLabel: {
          color: '#78716c',
          fontSize: 11,
          formatter: (value: string | number) =>
            isSales ? Number(value).toLocaleString('zh-CN') : formatAxisMoney(value),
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
          name: isSales ? '销量' : '销售额',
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
                { offset: 0, color: '#ff8654' },
                { offset: 1, color: '#ff5a1f' },
              ],
            },
          },
          emphasis: { itemStyle: { color: '#ea4a12' } },
        },
      ],
    };
  }, [chartRows, applied.sort]);

  const chartAriaLabel = `商品${applied.sort === 'sales' ? '销量' : '销售额'} Top ${chartRows.length} 横向柱状图`;
  const showError = query.isError && !data;
  const metricLabel = applied.sort === 'sales' ? '销量' : '销售额';

  return (
    <div className="space-y-5">
      <PageHeader
        title="商品排行"
        description="基于已支付订单商品明细，按销售额或销量分析热销商品"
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

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="开始日期" htmlFor="rank-start-date">
          <Input
            id="rank-start-date"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, startDate: event.target.value }))
            }
          />
        </FormField>
        <FormField label="结束日期" htmlFor="rank-end-date">
          <Input
            id="rank-end-date"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(event) => setDraft((prev) => ({ ...prev, endDate: event.target.value }))}
          />
        </FormField>
        <FormField label="排序方式" htmlFor="rank-sort">
          <Select
            id="rank-sort"
            value={draft.sort}
            options={SORT_OPTIONS}
            onChange={(event) =>
              setDraft((prev) => ({
                ...prev,
                sort: event.target.value === 'sales' ? 'sales' : 'amount',
              }))
            }
          />
        </FormField>
        <FormField label="类目 ID" htmlFor="rank-category-id">
          <Input
            id="rank-category-id"
            value={draft.categoryId}
            inputMode="numeric"
            placeholder="可选，按类目筛选"
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, categoryId: event.target.value }))
            }
          />
        </FormField>
        <FormField label="返回条数" htmlFor="rank-limit">
          <Select
            id="rank-limit"
            value={draft.limit}
            options={LIMIT_OPTIONS}
            onChange={(event) => setDraft((prev) => ({ ...prev, limit: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {query.isLoading ? (
        <RankSkeleton />
      ) : showError ? (
        <QueryErrorState
          title="商品排行加载失败"
          message={getErrorMessage(query.error, '无法获取商品排行数据，请稍后重试')}
          code={getApiErrorCode(query.error)}
          onRetry={() => void handleRefresh()}
          retrying={query.isFetching}
        />
      ) : (
        <div className="space-y-5">
          <Card className="min-w-0">
            <CardHeader>
              <div>
                <CardTitle>Top 10 商品{metricLabel}</CardTitle>
                <CardDescription className="mt-1">
                  按{metricLabel}降序展示前 {TOP_CHART_COUNT} 名商品
                </CardDescription>
              </div>
              <Tag tone="brand" variant="soft" size="sm">
                Top 10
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
                      title="暂无排行数据"
                      description="所选区间内暂无已支付商品，试试调整日期或类目筛选"
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <DataTable
            columns={columns}
            data={list}
            rowKey="productId"
            title={`商品排行明细（${list.length} 条）`}
            minWidth={1180}
            maxHeight={560}
            skeletonRows={8}
            showColumnSettings
            columnStorageKey="admin:reports:products:columns"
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
                icon="package"
                title="暂无商品排行数据"
                description="所选区间内暂无已支付商品，请调整日期范围或类目筛选"
              />
            }
          />
        </div>
      )}
    </div>
  );
}
