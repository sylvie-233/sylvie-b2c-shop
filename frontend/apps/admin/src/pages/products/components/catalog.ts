import type { components } from '@sylvie/api-client';
import { formatDateTime, formatMoney, type StatusMeta, type Tone } from '@sylvie/shared';

export type AdminCategoryNodeDto = components['schemas']['AdminCategoryNodeDto'];
export type CategoryAttributeDto = components['schemas']['CategoryAttributeDto'];
export type AttributeSaveRequest = components['schemas']['AttributeSaveRequest'];
export type SpecTemplateDto = components['schemas']['SpecTemplateDto'];
export type SpecDimensionDto = components['schemas']['SpecDimensionDto'];
export type BrandDto = components['schemas']['BrandDto'];
export type BrandSaveRequest = components['schemas']['BrandSaveRequest'];
export type AdminProductItemDto = components['schemas']['AdminProductItemDto'];
export type AdminProductDetailDto = components['schemas']['AdminProductDetailDto'];
export type AdminSkuDto = components['schemas']['AdminSkuDto'];
export type ProductSaveRequest = components['schemas']['ProductSaveRequest'];
export type SkuSaveInput = components['schemas']['SkuSaveInput'];
export type ImportResult = components['schemas']['ImportResult'];
export type BatchPublishResult = components['schemas']['BatchPublishResult'];

/** 商品状态：0 下架；1 上架 */
export const PRODUCT_STATUS: Record<number, StatusMeta> = {
  0: { label: '下架', tone: 'neutral', color: '#78716c' },
  1: { label: '上架', tone: 'success', color: '#059669' },
};

/** 品牌 / 属性 / 规格模板 / 敏感词启用状态：0 启用；1 停用 */
export const ENABLE_STATUS: Record<number, StatusMeta> = {
  0: { label: '启用', tone: 'success', color: '#059669' },
  1: { label: '停用', tone: 'neutral', color: '#78716c' },
};

/** 类目层级文案 */
export const CATEGORY_LEVEL_LABEL: Record<number, string> = {
  1: '一级类目',
  2: '二级类目',
  3: '三级类目',
};

/** 属性录入方式：0 单选；1 多选；2 自由输入 */
export const ATTRIBUTE_INPUT_TYPE_LABEL: Record<number, string> = {
  0: '单选',
  1: '多选',
  2: '自由输入',
};

export const ATTRIBUTE_INPUT_TYPE_TONE: Record<number, Tone> = {
  0: 'info',
  1: 'brand',
  2: 'neutral',
};

export const ATTRIBUTE_INPUT_TYPE_OPTIONS = [
  { value: 0, label: '单选（从可选值中选一个）' },
  { value: 1, label: '多选（可勾选多个值）' },
  { value: 2, label: '自由输入（手动填写文本）' },
];

/** 商品列表低库存标红阈值（与 SKU 库存紧张语义保持一致） */
export const LOW_STOCK_THRESHOLD = 10;

/** 商品导入限制 */
export const PRODUCT_IMPORT_MAX_ROWS = 2000;

/** 常用业务错误码（用于针对性提示） */
export const PRODUCT_ERROR_CODES = {
  PRODUCT_HAS_ORDER: 30006,
  CATEGORY_HAS_CHILDREN: 30011,
  CATEGORY_HAS_PRODUCTS: 30012,
  BRAND_NAME_EXISTS: 30021,
  CONFLICT: 10009,
} as const;

export interface FlatCategory {
  id: number;
  name: string;
  parentId: number;
  level: number;
  iconUrl: string;
  sort: number;
  isShow: boolean;
  hasChildren: boolean;
  childrenCount: number;
  /** 完整路径，如「手机数码 / 手机 / 旗舰手机」 */
  path: string;
  pathNames: string[];
}

/**
 * 将后台类目树深度优先扁平化（保持服务端 sort, id 排序），
 * 用于下拉选择、默认类目计算与类目管理表格展示。
 */
export function flattenCategoryTree(tree: AdminCategoryNodeDto[]): FlatCategory[] {
  const result: FlatCategory[] = [];

  const walk = (nodes: AdminCategoryNodeDto[], ancestors: string[]) => {
    for (const node of nodes) {
      const pathNames = [...ancestors, node.name];
      result.push({
        id: node.id,
        name: node.name,
        parentId: node.parentId,
        level: node.level,
        iconUrl: node.iconUrl,
        sort: node.sort,
        isShow: node.isShow,
        hasChildren: node.children.length > 0,
        childrenCount: node.children.length,
        path: pathNames.join(' / '),
        pathNames,
      });
      if (node.children.length > 0) {
        walk(node.children, pathNames);
      }
    }
  };

  walk(tree, []);
  return result;
}

/** 取第一个三级类目（按树顺序），作为属性管理的默认类目。 */
export function findFirstLeafCategory(flat: FlatCategory[]): FlatCategory | undefined {
  return flat.find((item) => item.level === 3);
}

/** 三级类目下拉选项（商品只能挂载三级类目）。 */
export function buildLeafCategoryOptions(flat: FlatCategory[]): Array<{ value: number; label: string }> {
  return flat.filter((item) => item.level === 3).map((item) => ({ value: item.id, label: item.path }));
}

/** 全部类目下拉选项（类目路径 + 层级前缀，用于筛选与属性管理）。 */
export function buildCategoryOptions(
  flat: FlatCategory[],
  options: { leavesOnly?: boolean } = {},
): Array<{ value: number; label: string }> {
  return flat
    .filter((item) => (options.leavesOnly ? item.level === 3 : true))
    .map((item) => ({
      value: item.id,
      label: item.path,
    }));
}

/** 价格区间展示：单价相同显示单个金额，否则显示区间。 */
export function formatPriceRange(min: string | null | undefined, max: string | null | undefined): string {
  if (!min && !max) return '—';
  if (min === max || !max) return formatMoney(min);
  if (!min) return formatMoney(max);
  return `${formatMoney(min)} ~ ${formatMoney(max)}`;
}

export function formatDateTimeSafe(value: string | null | undefined): string {
  return formatDateTime(value) || '—';
}

export function formatCount(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString('zh-CN');
}

/* ---------------- 表单校验辅助 ---------------- */

export const MAX_MONEY = 9999999999.99;
export const MAX_WEIGHT = 9999999.999;
const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
const WEIGHT_PATTERN = /^\d{1,7}(\.\d{1,3})?$/;

/** 校验金额输入（最多两位小数，范围 0 ~ 9,999,999,999.99）。 */
export function isValidMoneyInput(raw: string, allowZero = true): boolean {
  const text = raw.trim();
  if (!MONEY_PATTERN.test(text)) return false;
  const value = Number(text);
  if (!Number.isFinite(value) || value > MAX_MONEY) return false;
  return allowZero ? value >= 0 : value > 0;
}

/** 校验重量输入（kg，最多三位小数，范围 0 ~ 9,999,999.999）。 */
export function isValidWeightInput(raw: string): boolean {
  const text = raw.trim();
  if (!WEIGHT_PATTERN.test(text)) return false;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= MAX_WEIGHT;
}

/** 解析非负整数；非法返回 null。空字符串按空处理，由调用方决定默认值。 */
export function parseNonNegativeInt(raw: string, max = 2_000_000_000): number | null {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value > max) return null;
  return value;
}
