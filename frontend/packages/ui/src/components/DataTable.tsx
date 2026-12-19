'use client';

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '../cn';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Empty } from './Empty';
import { Icon } from './Icon';
import { Pagination } from './Pagination';
import { Skeleton } from './Skeleton';

export type DataTableAlign = 'left' | 'center' | 'right';

export interface DataTableColumn<T> {
  /** 列唯一 key（也用于默认取值与列配置持久化） */
  key: string;
  title: ReactNode;
  render?: (row: T, index: number) => ReactNode;
  width?: number | string;
  align?: DataTableAlign;
  className?: string;
  headerClassName?: string;
}

export interface DataTablePagination {
  /** 当前页，从 1 开始 */
  page: number;
  size: number;
  total: number;
  onChange: (page: number, pageSize?: number) => void;
  pageSizeOptions?: number[];
  /** 默认 true */
  showSizeChanger?: boolean;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  loading?: boolean;
  rowKey: keyof T | ((row: T, index: number) => string | number);
  /** 空态自定义内容，默认 <Empty /> */
  empty?: ReactNode;
  pagination?: DataTablePagination;
  /** 显示列显隐配置下拉，默认 true */
  showColumnSettings?: boolean;
  /** 传入后把列显隐状态持久化到 localStorage */
  columnStorageKey?: string;
  /** 导出按钮回调；传入后在工具栏显示导出按钮 */
  onExport?: () => void;
  exportLabel?: string;
  exportLoading?: boolean;
  /** 工具栏左侧标题 */
  title?: ReactNode;
  /** 工具栏右侧额外操作（位于列设置与导出按钮之前） */
  toolbarActions?: ReactNode;
  /** 表格最小宽度，保证窄屏横向滚动，默认 720 */
  minWidth?: number | string;
  skeletonRows?: number;
  /** 设置表格主体最大高度并吸顶表头（数字按 px 处理） */
  maxHeight?: number | string;
  onRowClick?: (row: T, index: number) => void;
  rowClassName?: string | ((row: T, index: number) => string);
  className?: string;
  tableClassName?: string;
}

const ALIGN_CLASSES: Record<DataTableAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

function toCssSize(value: number | string): string {
  return typeof value === 'number' ? `${value}px` : value;
}

function resolveRowKey<T>(row: T, index: number, rowKey: DataTableProps<T>['rowKey']): string {
  if (typeof rowKey === 'function') return String(rowKey(row, index));
  const value = row[rowKey];
  if (value === null || value === undefined) return String(index);
  return String(value);
}

function renderDefaultCell<T>(row: T, key: string): ReactNode {
  const value = row[key as keyof T];
  if (value === null || value === undefined || value === '') {
    return <span className="text-ink-400">—</span>;
  }
  if (typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? '是' : '否';
  return String(value);
}

function readStoredHidden(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // 忽略损坏或不可用的本地存储
  }
  return [];
}

/**
 * 后台通用数据表格（全自研，无表格库）：
 * - 加载骨架 / 空态 / 横向滚动 / 吸顶表头
 * - 列显隐配置（可选持久化到 localStorage）
 * - 可选导出按钮、分页（分页器内部处理页码与每页条数）
 * - 行点击可选键盘触发（Enter / Space）
 */
export function DataTable<T>({
  columns,
  data,
  loading = false,
  rowKey,
  empty,
  pagination,
  showColumnSettings = true,
  columnStorageKey,
  onExport,
  exportLabel = '导出',
  exportLoading = false,
  title,
  toolbarActions,
  minWidth = 720,
  skeletonRows = 5,
  maxHeight,
  onRowClick,
  rowClassName,
  className,
  tableClassName,
}: DataTableProps<T>) {
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!columnStorageKey) {
      setStorageLoaded(true);
      return;
    }
    setHiddenKeys(new Set(readStoredHidden(columnStorageKey)));
    setStorageLoaded(true);
  }, [columnStorageKey]);

  useEffect(() => {
    if (!columnStorageKey || !storageLoaded) return;
    try {
      window.localStorage.setItem(columnStorageKey, JSON.stringify(Array.from(hiddenKeys)));
    } catch {
      // 忽略存储配额或隐私模式错误
    }
  }, [columnStorageKey, hiddenKeys, storageLoaded]);

  useEffect(() => {
    if (!columnsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(event.target)
      ) {
        setColumnsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColumnsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [columnsOpen]);

  const filteredColumns = columns.filter((col) => !hiddenKeys.has(col.key));
  const visibleColumns = filteredColumns.length > 0 ? filteredColumns : columns;

  const toggleColumn = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        return next;
      }
      const hasOtherVisible = columns.some((col) => col.key !== key && !next.has(col.key));
      if (!hasOtherVisible) return prev;
      next.add(key);
      return next;
    });
  };

  const resetColumns = () => setHiddenKeys(new Set());

  const hasToolbar = Boolean(title || toolbarActions || showColumnSettings || onExport);
  const maxHeightCss = maxHeight !== undefined ? toCssSize(maxHeight) : undefined;
  const scrollStyle: CSSProperties | undefined = maxHeightCss
    ? { maxHeight: maxHeightCss }
    : undefined;

  return (
    <div className={cn('w-full', className)}>
      {hasToolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div className="text-sm font-medium text-ink-800">{title}</div>
          <div className="flex flex-wrap items-center gap-2">
            {toolbarActions}
            {showColumnSettings ? (
              <div ref={dropdownRef} className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="sliders" size={14} />}
                  aria-haspopup="true"
                  aria-expanded={columnsOpen}
                  onClick={() => setColumnsOpen((prev) => !prev)}
                >
                  列设置
                </Button>
                {columnsOpen ? (
                  <div className="absolute right-0 z-30 mt-2 w-52 animate-slide-in-bottom rounded-xl border border-ink-200 bg-surface p-2 shadow-popover motion-reduce:animate-none">
                    <div className="px-2 py-1.5 text-[11px] font-medium text-ink-400">显示列</div>
                    <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                      {columns.map((col) => (
                        <Checkbox
                          key={col.key}
                          checked={!hiddenKeys.has(col.key)}
                          onChange={() => toggleColumn(col.key)}
                          label={<span className="truncate">{col.title}</span>}
                          className="w-full rounded-lg px-2 py-1.5 text-sm hover:bg-ink-50"
                        />
                      ))}
                    </div>
                    <div className="mt-1 border-t border-ink-100 pt-1">
                      <button
                        type="button"
                        onClick={resetColumns}
                        className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-brand-600 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                      >
                        恢复默认
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {onExport ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={exportLoading}
                leftIcon={<Icon name="download" size={14} />}
                onClick={onExport}
              >
                {exportLabel}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-ink-200 bg-surface">
        <div className="overflow-x-auto">
          <div style={scrollStyle} className={cn(maxHeightCss && 'overflow-y-auto')}>
            <table
            className={cn('w-full border-collapse text-left text-sm', tableClassName)}
            style={{ minWidth: toCssSize(minWidth) }}
          >
            <thead
              className={cn(
                'border-b border-ink-200 bg-ink-50/70 text-xs font-medium text-ink-500',
                maxHeightCss && 'sticky top-0 z-10',
              )}
            >
              <tr>
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    style={col.width !== undefined ? { width: toCssSize(col.width) } : undefined}
                    className={cn(
                      'px-4 py-2.5 font-medium whitespace-nowrap',
                      ALIGN_CLASSES[col.align ?? 'left'],
                      col.headerClassName,
                    )}
                  >
                    {col.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody aria-busy={loading || undefined}>
              {loading ? (
                Array.from({ length: Math.max(1, skeletonRows) }, (_, rowIndex) => (
                  <tr
                    key={`skeleton-${rowIndex}`}
                    className="border-b border-ink-100 last:border-0"
                  >
                    {visibleColumns.map((col) => (
                      <td
                        key={col.key}
                        className={cn('px-4 py-3.5', ALIGN_CLASSES[col.align ?? 'left'])}
                      >
                        <Skeleton
                          className={cn(
                            'h-4',
                            rowIndex % 2 === 0 ? 'w-3/4' : 'w-1/2',
                            col.align === 'right' && 'ml-auto',
                            col.align === 'center' && 'mx-auto',
                          )}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length} className="px-4 py-2">
                    {empty ?? <Empty title="暂无数据" size="sm" />}
                  </td>
                </tr>
              ) : (
                data.map((row, rowIndex) => {
                  const clickable = Boolean(onRowClick);
                  return (
                    <tr
                      key={resolveRowKey(row, rowIndex, rowKey)}
                      tabIndex={clickable ? 0 : undefined}
                      onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                      onKeyDown={
                        clickable
                          ? (event: ReactKeyboardEvent<HTMLTableRowElement>) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                onRowClick?.(row, rowIndex);
                              }
                            }
                          : undefined
                      }
                      className={cn(
                        'border-b border-ink-100 transition-colors last:border-0 hover:bg-ink-50/70',
                        clickable &&
                          'cursor-pointer focus-visible:bg-brand-50/60 focus-visible:outline-none',
                        typeof rowClassName === 'function'
                          ? rowClassName(row, rowIndex)
                          : rowClassName,
                      )}
                    >
                      {visibleColumns.map((col) => (
                        <td
                          key={col.key}
                          style={
                            col.width !== undefined ? { width: toCssSize(col.width) } : undefined
                          }
                          className={cn(
                            'px-4 py-3.5 align-middle text-ink-700',
                            ALIGN_CLASSES[col.align ?? 'left'],
                            col.className,
                          )}
                        >
                          {col.render ? col.render(row, rowIndex) : renderDefaultCell(row, col.key)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
            </table>
          </div>
        </div>

        {pagination ? (
          <div className="border-t border-ink-100 bg-surface px-4 py-3">
            <Pagination
              page={pagination.page}
              pageSize={pagination.size}
              total={pagination.total}
              onChange={pagination.onChange}
              showSizeChanger={pagination.showSizeChanger ?? true}
              pageSizeOptions={pagination.pageSizeOptions}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
