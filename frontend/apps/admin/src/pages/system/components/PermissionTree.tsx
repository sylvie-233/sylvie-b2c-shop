import { useEffect, useMemo, useRef, useState } from 'react';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Checkbox,
  Empty,
  Icon,
  Input,
  Skeleton,
  Tag,
} from '@sylvie/ui';
import { PERMISSION_TYPE_MAP } from './systemMeta';

type PermissionNodeDto = components['schemas']['PermissionNodeDto'];

export interface PermissionTreeProps {
  nodes: PermissionNodeDto[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  disabled?: boolean;
}

interface TreeIndex {
  byId: Map<number, PermissionNodeDto>;
  /** 节点自身 + 全部后代 ID */
  subtreeIds: Map<number, number[]>;
  /** 从根到直接父级的祖先节点（不含自身） */
  ancestors: Map<number, number[]>;
  /** 含子节点的节点 ID */
  branchIds: number[];
}

function buildTreeIndex(roots: PermissionNodeDto[]): TreeIndex {
  const byId = new Map<number, PermissionNodeDto>();
  const subtreeIds = new Map<number, number[]>();
  const ancestors = new Map<number, number[]>();
  const branchIds: number[] = [];

  const visit = (node: PermissionNodeDto, parentChain: number[]): number[] => {
    byId.set(node.id, node);
    ancestors.set(node.id, parentChain);
    if (node.children.length > 0) branchIds.push(node.id);
    const ids: number[] = [node.id];
    for (const child of node.children) {
      ids.push(...visit(child, [...parentChain, node.id]));
    }
    subtreeIds.set(node.id, ids);
    return ids;
  };

  for (const root of roots) visit(root, []);
  return { byId, subtreeIds, ancestors, branchIds };
}

function nodeMatches(node: PermissionNodeDto, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  return (
    node.name.toLowerCase().includes(kw) ||
    node.code.toLowerCase().includes(kw) ||
    node.path.toLowerCase().includes(kw)
  );
}

/** 搜索过滤：命中父节点时展示完整子树；命中子节点时保留其祖先路径。 */
function filterTree(nodes: PermissionNodeDto[], keyword: string): PermissionNodeDto[] {
  const kw = keyword.trim();
  if (!kw) return nodes;
  const result: PermissionNodeDto[] = [];
  for (const node of nodes) {
    if (nodeMatches(node, kw)) {
      result.push(node);
      continue;
    }
    const filteredChildren = filterTree(node.children, kw);
    if (filteredChildren.length > 0) {
      result.push({ ...node, children: filteredChildren });
    }
  }
  return result;
}

/**
 * 角色权限树：
 * - 父子联动：勾选父级会选中整棵子树；取消勾选会移除整棵子树并回收无选中后代的祖先；
 * - 勾选任意子节点时自动补齐祖先权限（用于保证菜单可见）；
 * - 支持半选态、展开/收起、关键词搜索与类型标签（菜单/按钮/接口）。
 */
export function PermissionTree({
  nodes,
  selectedIds,
  onChange,
  loading = false,
  error = null,
  onRetry,
  disabled = false,
}: PermissionTreeProps) {
  const [keyword, setKeyword] = useState('');
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const initializedRef = useRef(false);

  const index = useMemo(() => buildTreeIndex(nodes), [nodes]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  useEffect(() => {
    if (initializedRef.current) return;
    if (nodes.length > 0) {
      initializedRef.current = true;
      setExpanded(new Set(nodes.map((node) => node.id)));
    }
  }, [nodes]);

  const selectionStats = useMemo(() => {
    const stats = new Map<number, { selected: number; total: number }>();
    for (const [id, ids] of index.subtreeIds) {
      let selected = 0;
      for (const item of ids) {
        if (selectedSet.has(item)) selected += 1;
      }
      stats.set(id, { selected, total: ids.length });
    }
    return stats;
  }, [index, selectedSet]);

  const searchActive = keyword.trim().length > 0;
  const visibleNodes = useMemo(() => filterTree(nodes, keyword), [nodes, keyword]);

  const isFullySelected = (nodeId: number): boolean => {
    const ids = index.subtreeIds.get(nodeId);
    if (!ids || ids.length === 0) return false;
    return ids.every((id) => selectedSet.has(id));
  };

  const handleToggle = (nodeId: number) => {
    if (disabled) return;
    const node = index.byId.get(nodeId);
    if (!node) return;
    const subtree = index.subtreeIds.get(nodeId) ?? [nodeId];
    const next = new Set(selectedSet);

    if (isFullySelected(nodeId)) {
      // 取消勾选：移除自身与全部后代
      subtree.forEach((id) => next.delete(id));
      // 向上回收不再有选中后代的祖先
      for (const ancestorId of index.ancestors.get(nodeId) ?? []) {
        const ancestorSubtree = index.subtreeIds.get(ancestorId) ?? [ancestorId];
        const hasSelectedDescendant = ancestorSubtree.some(
          (id) => id !== ancestorId && next.has(id),
        );
        if (!hasSelectedDescendant) next.delete(ancestorId);
      }
    } else {
      // 勾选：选中自身与全部后代，并补齐祖先
      subtree.forEach((id) => next.add(id));
      for (const ancestorId of index.ancestors.get(nodeId) ?? []) next.add(ancestorId);
    }

    onChange(Array.from(next).sort((a, b) => a - b));
  };

  const toggleExpand = (nodeId: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(index.branchIds));
  const collapseAll = () => setExpanded(new Set());

  const renderNode = (node: PermissionNodeDto, depth: number) => {
    const hasChildren = node.children.length > 0;
    const open = searchActive || expanded.has(node.id);
    const full = isFullySelected(node.id);
    const stats = selectionStats.get(node.id);
    const partial = !full && (stats?.selected ?? 0) > 0;
    const typeMeta = PERMISSION_TYPE_MAP[node.type];

    return (
      <div key={node.id}>
        <div
          className="flex items-start gap-1 rounded-lg py-1.5 pr-2 transition-colors hover:bg-ink-50/80"
          style={{ paddingLeft: depth * 18 + 4 }}
        >
          {hasChildren ? (
            <button
              type="button"
              aria-label={open ? `收起 ${node.name}` : `展开 ${node.name}`}
              aria-expanded={open}
              onClick={() => toggleExpand(node.id)}
              className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
            >
              <Icon name={open ? 'chevron-down' : 'chevron-right'} size={14} />
            </button>
          ) : (
            <span aria-hidden="true" className="inline-block h-5 w-5 shrink-0" />
          )}

          <Checkbox
            checked={full}
            indeterminate={partial}
            disabled={disabled}
            onChange={() => handleToggle(node.id)}
            className="min-w-0 flex-1"
            label={
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="text-sm leading-5 text-ink-800">{node.name}</span>
                {typeMeta ? (
                  <Tag tone={typeMeta.tone} size="sm">
                    {typeMeta.label}
                  </Tag>
                ) : (
                  <Tag tone="neutral" size="sm">
                    类型 {node.type}
                  </Tag>
                )}
                <span className="font-mono text-[11px] text-ink-400">{node.code}</span>
              </span>
            }
          />

          {hasChildren ? (
            <span
              className="mt-0.5 shrink-0 text-[11px] text-ink-400 tabular-nums"
              title={`已选 ${stats?.selected ?? 0} / ${stats?.total ?? 0}`}
            >
              {stats?.selected ?? 0}/{stats?.total ?? 0}
            </span>
          ) : null}
        </div>

        {hasChildren && open ? (
          <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
        ) : null}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-3 rounded-xl border border-ink-200 bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-10 w-64" radius="xl" />
          <Skeleton className="h-6 w-24" radius="lg" />
        </div>
        {Array.from({ length: 6 }).map((_, rowIndex) => (
          <div key={rowIndex} className="flex items-center gap-2.5">
            <Skeleton className="h-[18px] w-[18px]" radius="md" />
            <Skeleton className={rowIndex % 2 === 0 ? 'h-4 w-48' : 'h-4 w-36'} />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-xl border border-danger-200 bg-danger-50/60 p-4"
      >
        <p className="flex items-start gap-2 text-sm leading-5 text-danger-700">
          <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">权限树加载失败：{error}</span>
        </p>
        {onRetry ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="refresh" size={13} />}
            onClick={onRetry}
          >
            重试加载
          </Button>
        ) : null}
      </div>
    );
  }

  if (nodes.length === 0) {
    return (
      <div className="rounded-xl border border-ink-200 bg-surface">
        <Empty size="sm" icon="shield" title="暂无可分配权限" description="请确认后端权限数据已初始化" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2">
        <Input
          leftIcon="search"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜索权限名称 / 权限码 / 路径"
          aria-label="搜索权限"
          maxLength={64}
          containerClassName="w-full"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Tag tone="brand" size="sm">
              已选 {selectedIds.length} 项
            </Tag>
            <Tag tone="neutral" size="sm">
              共 {index.byId.size} 项
            </Tag>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={expandAll}
              disabled={disabled || searchActive}
              title={searchActive ? '搜索时已自动展开匹配项' : undefined}
            >
              展开全部
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={collapseAll}
              disabled={disabled || searchActive}
              title={searchActive ? '搜索时已自动展开匹配项' : undefined}
            >
              收起全部
            </Button>
          </div>
        </div>
      </div>

      <div className="max-h-[360px] overflow-y-auto rounded-xl border border-ink-200 bg-surface p-1.5">
        {visibleNodes.length === 0 ? (
          <Empty
            size="sm"
            icon="search"
            title="未找到匹配的权限"
            description={`没有名称、权限码或路径包含「${keyword.trim()}」的权限项`}
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => setKeyword('')}>
                清空搜索
              </Button>
            }
          />
        ) : (
          visibleNodes.map((node) => renderNode(node, 0))
        )}
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-ink-50 px-3 py-2.5 text-xs leading-5 text-ink-500">
        <Icon name="info" size={14} className="mt-0.5 shrink-0 text-ink-400" />
        <span>
          勾选父级会同时选中其下全部子权限；仅勾选部分子权限时父级显示半选并自动补齐祖先菜单权限。
          当前已选 <span className="font-medium text-ink-700">{selectedIds.length}</span> 项。
        </span>
      </p>
    </div>
  );
}

export default PermissionTree;
