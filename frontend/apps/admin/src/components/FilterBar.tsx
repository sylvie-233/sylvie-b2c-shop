import type { ReactNode } from 'react';
import { Button, Icon, cn } from '@sylvie/ui';

export interface FilterBarProps {
  /**
   * 筛选字段。每个直接子元素占一个自适应网格单元，
   * 直接放 Input / Select / FormField 即可（宽度由网格自动分配）。
   */
  children: ReactNode;
  /** 查询回调：点击“查询”或在表单内按 Enter 触发 */
  onSearch?: () => void;
  /** 重置回调：点击“重置”触发 */
  onReset?: () => void;
  /** 附加操作（如导出、新增、批量按钮），渲染在重置/查询左侧 */
  extra?: ReactNode;
  /** 查询按钮加载态（同时禁用重置与查询，防止重复提交） */
  loading?: boolean;
  searchText?: string;
  resetText?: string;
  className?: string;
}

/**
 * 列表页筛选栏：响应式字段网格 + 可选重置/查询 + 附加操作插槽。
 * 以 <form> 包裹，输入框内按 Enter 自动触发 onSearch。
 */
export function FilterBar({
  children,
  onSearch,
  onReset,
  extra,
  loading = false,
  searchText = '查询',
  resetText = '重置',
  className,
}: FilterBarProps) {
  const showActions = Boolean(onSearch || onReset || extra);

  return (
    <form
      role="search"
      aria-label="筛选条件"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch?.();
      }}
      className={cn(
        'rounded-2xl border border-ink-200/80 bg-surface p-4 shadow-card',
        className,
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="filter-fields">{children}</div>
        {showActions ? (
          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 lg:w-auto">
            {extra}
            {onReset ? (
              <Button
                variant="outline"
                size="md"
                leftIcon={<Icon name="rotate-ccw" size={15} />}
                onClick={onReset}
                disabled={loading}
              >
                {resetText}
              </Button>
            ) : null}
            {onSearch ? (
              <Button
                type="submit"
                size="md"
                leftIcon={<Icon name="search" size={15} />}
                loading={loading}
              >
                {searchText}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </form>
  );
}

export default FilterBar;
