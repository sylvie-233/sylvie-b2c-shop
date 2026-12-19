import type { AdminSkuDto, SpecDimensionDto } from './catalog';

export interface SpecDimState {
  key: string;
  name: string;
  values: string[];
}

export interface SkuRowState {
  key: string;
  id?: number;
  skuCode: string;
  name: string;
  specValues: Record<string, string>;
  price: string;
  marketPrice: string;
  memberPrice: string;
  costPrice: string;
  weight: string;
  barcode: string;
  imageUrl: string;
  perUserLimit: string;
  status: 0 | 1;
  sort: string;
  initialStock: string;
  stockAvailable?: number;
  /** 名称是否由规格值自动生成；为 true 时重新生成矩阵会同步更新名称 */
  autoName: boolean;
}

let keySeq = 0;

export function nextFormKey(prefix: string): string {
  keySeq += 1;
  return `${prefix}-${Date.now()}-${keySeq}`;
}

export function createSkuRow(overrides: Partial<SkuRowState> = {}): SkuRowState {
  return {
    key: nextFormKey('sku'),
    skuCode: '',
    name: '',
    specValues: {},
    price: '',
    marketPrice: '',
    memberPrice: '',
    costPrice: '',
    weight: '',
    barcode: '',
    imageUrl: '',
    perUserLimit: '0',
    status: 1,
    sort: '0',
    initialStock: '0',
    autoName: false,
    ...overrides,
  };
}

export function skuRowFromDto(dto: AdminSkuDto, index: number): SkuRowState {
  return {
    key: `sku-${dto.id}`,
    id: dto.id,
    skuCode: dto.skuCode,
    name: dto.name,
    specValues: { ...dto.specValues },
    price: dto.price,
    marketPrice: dto.marketPrice,
    memberPrice: dto.memberPrice,
    costPrice: dto.costPrice,
    weight: dto.weight,
    barcode: dto.barcode,
    imageUrl: dto.imageUrl,
    perUserLimit: String(dto.perUserLimit ?? 0),
    status: dto.status === 0 ? 0 : 1,
    sort: String(dto.sort ?? index + 1),
    initialStock: String(dto.initialStock ?? 0),
    stockAvailable: dto.stockAvailable,
    autoName: false,
  };
}

export function specDimFromDto(dto: SpecDimensionDto): SpecDimState {
  return { key: nextFormKey('dim'), name: dto.name, values: [...dto.values] };
}

export interface NormalizeDimsResult {
  dims: SpecDimensionDto[];
  errors: Record<string, string>;
}

/** 校验并规范化规格维度（≤3 维、名称非空且不重复、每维 1~10 个值、单值 ≤64 字）。 */
export function normalizeSpecDims(source: SpecDimState[]): NormalizeDimsResult {
  const errors: Record<string, string> = {};
  if (source.length > 3) errors.dims = '规格维度最多 3 个';
  const seenNames = new Set<string>();
  const dims: SpecDimensionDto[] = [];

  source.forEach((dim) => {
    const name = dim.name.trim();
    if (!name) {
      errors[`dim.${dim.key}.name`] ??= '请输入规格维度名称';
    } else if (name.length > 64) {
      errors[`dim.${dim.key}.name`] ??= '规格维度名称不能超过 64 个字符';
    } else if (seenNames.has(name)) {
      errors[`dim.${dim.key}.name`] ??= `规格维度名称重复：${name}`;
    }
    if (name) seenNames.add(name);

    const values: string[] = [];
    for (const raw of dim.values) {
      const value = raw.trim();
      if (!value) continue;
      if (value.length > 64) {
        errors[`dim.${dim.key}.values`] ??= '规格值长度不能超过 64 个字符';
        continue;
      }
      if (!values.includes(value)) values.push(value);
    }
    if (values.length === 0) {
      errors[`dim.${dim.key}.values`] ??= '每个规格维度至少需要一个规格值';
    } else if (values.length > 10) {
      errors[`dim.${dim.key}.values`] ??= '每个规格维度最多 10 个规格值';
    }
    dims.push({ name, values });
  });

  return { dims, errors };
}

/** 规格维度笛卡尔积；无维度时返回单个空组合（默认单 SKU）。 */
export function buildCartesianCombos(dims: SpecDimensionDto[]): Array<Record<string, string>> {
  if (dims.length === 0) return [{}];
  let combos: Array<Record<string, string>> = [{}];
  for (const dim of dims) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combos) {
      for (const value of dim.values) {
        next.push({ ...combo, [dim.name]: value });
      }
    }
    combos = next;
  }
  return combos;
}

function comboKey(dimNames: string[], values: Record<string, string>): string {
  return dimNames.map((name) => `${name}\u0001${values[name] ?? ''}`).join('\u0002');
}

/** 行规格值与当前维度完全匹配时返回组合键；否则返回 null。 */
function compatibleComboKey(
  values: Record<string, string>,
  dims: SpecDimensionDto[],
): string | null {
  const keys = Object.keys(values);
  if (keys.length !== dims.length) return null;
  const parts: string[] = [];
  for (const dim of dims) {
    const value = values[dim.name];
    if (value === undefined || !dim.values.includes(value)) return null;
    parts.push(`${dim.name}\u0001${value}`);
  }
  return parts.join('\u0002');
}

export interface GenerateMatrixResult {
  rows: SkuRowState[];
  created: number;
  kept: number;
  dropped: number;
}

/**
 * 按规格维度笛卡尔积生成 SKU 矩阵：
 * - 已存在且规格组合匹配的 SKU 保留全部已填字段（价格、编码、图片、id 等）；
 * - 新增组合创建新行并自动以规格值拼接名称；
 * - 不再匹配当前维度的旧行会被移除（接口保存时对已有 SKU 执行软删除），并返回 dropped 数。
 */
export function generateSkuMatrix(
  existing: SkuRowState[],
  dims: SpecDimensionDto[],
  defaults: { weight: string },
): GenerateMatrixResult {
  if (dims.length === 0) {
    const matched =
      existing.find((row) => Object.keys(row.specValues).length === 0) ?? existing[0];
    if (matched) {
      return {
        rows: [{ ...matched, specValues: {}, autoName: matched.autoName }],
        created: 0,
        kept: 1,
        dropped: Math.max(0, existing.length - 1),
      };
    }
    const row = createSkuRow({
      weight: defaults.weight.trim() || '0',
      sort: '1',
      autoName: false,
    });
    return { rows: [row], created: 1, kept: 0, dropped: 0 };
  }

  const dimNames = dims.map((dim) => dim.name);
  const matchMap = new Map<string, SkuRowState[]>();
  for (const row of existing) {
    const key = compatibleComboKey(row.specValues, dims);
    if (key === null) continue;
    const list = matchMap.get(key);
    if (list) list.push(row);
    else matchMap.set(key, [row]);
  }

  const combos = buildCartesianCombos(dims);
  const rows: SkuRowState[] = [];
  let created = 0;
  let kept = 0;

  combos.forEach((combo, index) => {
    const key = comboKey(dimNames, combo);
    const matched = matchMap.get(key)?.shift();
    const autoNameValue = dims.map((dim) => combo[dim.name] ?? '').join(' ').trim();
    if (matched) {
      kept += 1;
      const shouldAutoName = matched.autoName || !matched.name.trim();
      rows.push({
        ...matched,
        specValues: combo,
        name: shouldAutoName ? autoNameValue : matched.name,
        autoName: shouldAutoName,
      });
    } else {
      created += 1;
      rows.push(
        createSkuRow({
          specValues: combo,
          name: autoNameValue,
          autoName: true,
          weight: defaults.weight.trim() || '0',
          sort: String(index + 1),
        }),
      );
    }
  });

  return { rows, created, kept, dropped: Math.max(0, existing.length - kept) };
}

/** 找出当前维度下尚未出现在已有 SKU 中的第一个规格组合（用于手动「新增 SKU」）。 */
export function findNextUnusedCombo(
  existing: SkuRowState[],
  dims: SpecDimensionDto[],
): Record<string, string> | null {
  if (dims.length === 0) return null;
  const dimNames = dims.map((dim) => dim.name);
  const used = new Set<string>();
  for (const row of existing) {
    const key = compatibleComboKey(row.specValues, dims);
    if (key !== null) used.add(key);
  }
  for (const combo of buildCartesianCombos(dims)) {
    const key = comboKey(dimNames, combo);
    if (!used.has(key)) return combo;
  }
  return null;
}

/** 校验每一行 SKU 的 specValues 是否与当前规格维度一致。 */
export function findSpecConsistencyErrors(
  rows: SkuRowState[],
  dims: SpecDimensionDto[],
): string[] {
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const position = `第 ${index + 1} 行 SKU`;
    if (dims.length === 0) {
      if (Object.keys(row.specValues).length > 0) {
        errors.push(`${position}仍带有规格值，请点击「生成 SKU 矩阵」同步规格`);
      }
      return;
    }
    const keys = Object.keys(row.specValues);
    if (keys.length !== dims.length) {
      errors.push(`${position}的规格值与当前规格维度不一致，请重新点击「生成 SKU 矩阵」`);
      return;
    }
    for (const dim of dims) {
      const value = row.specValues[dim.name];
      if (value === undefined || !dim.values.includes(value)) {
        errors.push(`${position}的规格值与当前规格维度不一致，请重新点击「生成 SKU 矩阵」`);
        return;
      }
    }
  });
  return errors;
}

/** 计算 SKU 有效名称：手填优先，其次由规格值拼接，最后回退到 SKU 编码。 */
export function effectiveSkuName(row: SkuRowState): string {
  const manual = row.name.trim();
  if (manual) return manual;
  const fromSpecs = Object.values(row.specValues).join(' ').trim();
  if (fromSpecs) return fromSpecs;
  return row.skuCode.trim();
}
