import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import { adminClient, apiCall } from '@/lib/api';

type AdminCategoryNodeDto = components['schemas']['AdminCategoryNodeDto'];

export interface FlatCategoryOption {
  id: number;
  name: string;
  level: number;
  label: string;
}

/** 将后台类目树拍平为带层级缩进的下拉选项。 */
export function flattenCategoryTree(nodes: AdminCategoryNodeDto[]): FlatCategoryOption[] {
  const result: FlatCategoryOption[] = [];
  const walk = (list: AdminCategoryNodeDto[], depth: number) => {
    for (const node of list) {
      result.push({
        id: node.id,
        name: node.name,
        level: node.level,
        label: `${'　'.repeat(depth)}${node.name}`,
      });
      if (node.children && node.children.length > 0) walk(node.children, depth + 1);
    }
  };
  walk(nodes, 0);
  return result;
}

/**
 * 类目树查询（依赖 category:view 权限）。
 * 仅在有权限时请求；无权限时调用方回退为展示/输入类目 ID。
 */
export function useCategoryOptions(enabled: boolean) {
  const query = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/categories/tree')),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const flat = useMemo(() => flattenCategoryTree(query.data ?? []), [query.data]);
  const nameById = useMemo(
    () => new Map(flat.map((item) => [item.id, item.name] as const)),
    [flat],
  );

  return { ...query, flat, nameById };
}
