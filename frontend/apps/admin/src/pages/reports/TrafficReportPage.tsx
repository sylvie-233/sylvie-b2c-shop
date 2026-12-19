import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Skeleton,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { downloadWithAuth } from '@/lib/download';
import { PageHeader } from '@/components/PageHeader';
import { FilterBar } from '@/components/FilterBar';
import { defaultDateRange, daysBetween } from './reportUtils';

type TrafficReportDto = components['schemas']['TrafficReportDto'];
type TrafficSourceDto = components['schemas']['TrafficSourceDto'];

const SOURCE_TONES: Record<number, 'brand' | 'info' | 'warning' | 'success'> = {
  0: 'info',
  1: 'brand',
  2: 'success',
  3: 'warning',
};

function formatRate(raw: string | undefined): string {
  if (!raw) return '0.00%';
  return `${raw}%`;
}

/** 流量来源报表：按直接访问 / 搜索 / 分享 / 广告统计 UV、PV 与转化率。 */
export default function TrafficReportPage() {
  const toast = useToast();
  const [draft, setDraft] = useState(() => defaultDateRange(7));
  const [applied, setApplied] = useState(() => defaultDateRange(7));
  const [dateError, setDateError] = useState<string | undefined>();
  const [exporting, setExporting] = useState(false);

  const query = useQuery({
    queryKey: ['admin', 'reports', 'traffic', applied],
    queryFn: () =>
      apiCall<TrafficReportDto>(
        adminClient.GET('/api/admin/reports/traffic', {
          params: {
            query: {
              startDate: applied.startDate,
              endDate: applied.endDate,
            },
          },
        }),
      ),
  });

  const data = query.data;
  const summary = data?.summary;

  const handleSearch = () => {
    if (!draft.startDate || !draft.endDate) {
      setDateError('请选择开始日期与结束日期');
      return;
    }
    if (draft.startDate > draft.endDate) {
      setDateError('开始日期不能晚于结束日期');
      return;
    }
    if (daysBetween(draft.startDate, draft.endDate) === null) {
      setDateError('日期区间不能超过 90 天');
      return;
    }
    setDateError(undefined);
    setApplied({ ...draft });
  };

  const handleReset = () => {
    const next = defaultDateRange(7);
    setDraft(next);
    setApplied(next);
    setDateError(undefined);
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams({
        startDate: applied.startDate,
        endDate: applied.endDate,
      });
      await downloadWithAuth(`/api/admin/reports/traffic/export?${params.toString()}`, 'traffic.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出流量报表失败'));
    } finally {
      setExporting(false);
    }
  };

  const maxUv = useMemo(
    () => Math.max(1, ...(data?.bySource ?? []).map((item) => item.uv)),
    [data],
  );

  const columns: DataTableColumn<TrafficSourceDto>[] = [
    {
      key: 'source',
      title: '流量来源',
      width: 160,
      render: (row) => (
        <Tag tone={SOURCE_TONES[row.source] ?? 'info'} variant="soft" size="sm">
          {row.sourceText}
        </Tag>
      ),
    },
    {
      key: 'uv',
      title: 'UV（访客数）',
      width: 240,
      render: (row) => (
        <div className="flex items-center gap-3">
          <span className="w-14 text-right text-sm font-semibold text-ink-900 tabular-nums">
            {row.uv.toLocaleString('zh-CN')}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${Math.max(row.uv > 0 ? 4 : 0, (row.uv / maxUv) * 100)}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'pv',
      title: 'PV（浏览量）',
      width: 120,
      align: 'right',
      render: (row) => <span className="text-sm tabular-nums text-ink-800">{row.pv}</span>,
    },
    {
      key: 'orderCount',
      title: '下单数',
      width: 100,
      align: 'right',
      render: (row) => <span className="text-sm tabular-nums text-ink-800">{row.orderCount}</span>,
    },
    {
      key: 'paidCount',
      title: '支付数',
      width: 100,
      align: 'right',
      render: (row) => <span className="text-sm tabular-nums text-ink-800">{row.paidCount}</span>,
    },
    {
      key: 'orderConversionRate',
      title: '下单转化率',
      width: 110,
      align: 'right',
      render: (row) => (
        <span className="text-sm text-ink-700 tabular-nums">
          {formatRate(row.orderConversionRate)}
        </span>
      ),
    },
    {
      key: 'payConversionRate',
      title: '支付转化率',
      width: 110,
      align: 'right',
      render: (row) => (
        <span className="text-sm font-medium text-brand-600 tabular-nums">
          {formatRate(row.payConversionRate)}
        </span>
      ),
    },
  ];

  const summaryCards = [
    { label: '访客数 UV', value: (summary?.uv ?? 0).toLocaleString('zh-CN'), hint: '页面浏览去重访客' },
    { label: '浏览量 PV', value: (summary?.pv ?? 0).toLocaleString('zh-CN'), hint: '页面浏览总次数' },
    { label: '下单数', value: (summary?.orderCount ?? 0).toLocaleString('zh-CN'), hint: `下单转化率 ${formatRate(summary?.orderConversionRate)}` },
    { label: '支付数', value: (summary?.paidCount ?? 0).toLocaleString('zh-CN'), hint: `支付转化率 ${formatRate(summary?.payConversionRate)}` },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="流量来源"
        description="按直接访问、搜索、分享、广告统计访客数、浏览量及各来源的下单/支付转化率"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="download" size={15} />}
              loading={exporting}
              onClick={() => void handleExport()}
            >
              导出 CSV
            </Button>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={query.isFetching}
              onClick={() => void query.refetch()}
            >
              刷新
            </Button>
          </>
        }
      />

      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={query.isFetching}>
        <FormField label="开始日期" htmlFor="traffic-start" error={dateError}>
          <Input
            id="traffic-start"
            type="date"
            value={draft.startDate}
            max={draft.endDate || undefined}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, startDate: event.target.value }));
              setDateError(undefined);
            }}
          />
        </FormField>
        <FormField label="结束日期" htmlFor="traffic-end">
          <Input
            id="traffic-end"
            type="date"
            value={draft.endDate}
            min={draft.startDate || undefined}
            onChange={(event) => {
              setDraft((prev) => ({ ...prev, endDate: event.target.value }));
              setDateError(undefined);
            }}
          />
        </FormField>
      </FilterBar>

      {query.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : query.isError && !data ? (
        <Card className="p-8 text-center">
          <p className="text-sm text-ink-500">{getErrorMessage(query.error, '流量报表加载失败')}</p>
          <Button className="mt-3" variant="outline" onClick={() => void query.refetch()}>
            重试
          </Button>
        </Card>
      ) : data ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((item) => (
              <Card key={item.label} variant="outline" className="p-5">
                <p className="text-xs text-ink-500">{item.label}</p>
                <p className="mt-2 text-2xl font-semibold text-ink-900 tabular-nums">{item.value}</p>
                <p className="mt-1.5 text-xs text-ink-400">{item.hint}</p>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>来源明细</CardTitle>
                <p className="mt-1 text-xs text-ink-500">
                  统计区间 {data.range.startDate} ~ {data.range.endDate}
                </p>
              </div>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              <DataTable
                columns={columns}
                data={data.bySource}
                rowKey="source"
                minWidth={860}
                showColumnSettings={false}
                empty={<Empty icon="trending-up" title="暂无流量数据" description="访客访问前台后将逐步产生统计数据" />}
              />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
