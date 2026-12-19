import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  Switch,
  Tabs,
  Tag,
  Textarea,
  useToast,
  type TabItem,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import { PageHeader } from '@/components/PageHeader';
import {
  buildLeafCategoryOptions,
  flattenCategoryTree,
  formatDateTimeSafe,
  isValidMoneyInput,
  isValidWeightInput,
  parseNonNegativeInt,
  type AdminCategoryNodeDto,
  type AdminProductDetailDto,
  type BrandDto,
  type ProductSaveRequest,
  type SkuSaveInput,
  type SpecTemplateDto,
} from './catalog';
import { ProductAttributesEditor } from './ProductAttributesEditor';
import { SkuTable } from './SkuTable';
import { TagInput } from './TagInput';
import {
  createSkuRow,
  findNextUnusedCombo,
  findSpecConsistencyErrors,
  generateSkuMatrix,
  nextFormKey,
  normalizeSpecDims,
  skuRowFromDto,
  specDimFromDto,
  type SkuRowState,
  type SpecDimState,
} from './sku-matrix';

export interface ProductEditFormProps {
  mode: 'create' | 'edit';
  product: AdminProductDetailDto | null;
  categories: AdminCategoryNodeDto[];
  brands: BrandDto[];
  templates: SpecTemplateDto[];
  templatesLoading: boolean;
  templatesError: string | null;
  onRetryTemplates: () => void;
}

interface BasicFormState {
  name: string;
  subtitle: string;
  categoryId: number | '';
  brandId: number | '';
  unit: string;
  weight: string;
  mainImage: string;
  videoUrl: string;
  serviceTags: string[];
  isNew: boolean;
  isHot: boolean;
  isRecommend: boolean;
  sort: string;
  status: 0 | 1;
}

const DETAIL_TABS: TabItem[] = [
  { value: 'edit', label: 'HTML 编辑', icon: 'edit' },
  { value: 'preview', label: '预览', icon: 'eye' },
];

const SERVICE_TAG_SUGGESTIONS = ['7天无理由', '正品保障', '满99包邮', '极速发货', '假一赔十'];

function buildPreviewDoc(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>body{margin:0;padding:16px;font-family:'PingFang SC','Microsoft YaHei',system-ui,sans-serif;color:#1c1917;font-size:14px;line-height:1.7}img{max-width:100%;height:auto;border-radius:8px}h1,h2,h3{margin:0 0 10px;line-height:1.35}p{margin:0 0 10px}ul,ol{padding-left:20px;margin:0 0 10px}</style></head><body>${html}</body></html>`;
}

/**
 * 商品新增/编辑表单：
 * 基本信息 → 规格与 SKU 矩阵 → 类目属性 → 图文详情。
 * 组件通过 key 在切换商品/新建时重新挂载，直接由 product 初始化状态。
 */
export function ProductEditForm({
  mode,
  product,
  categories,
  brands,
  templates,
  templatesLoading,
  templatesError,
  onRetryTemplates,
}: ProductEditFormProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();

  const [form, setForm] = useState<BasicFormState>(() => ({
    name: product?.name ?? '',
    subtitle: product?.subtitle ?? '',
    categoryId: product?.categoryId ?? '',
    brandId: product?.brandId ?? '',
    unit: product?.unit ?? '件',
    weight: product?.weight ?? '0.000',
    mainImage: product?.mainImage ?? '',
    videoUrl: product?.videoUrl ?? '',
    serviceTags: product?.serviceTags ? [...product.serviceTags] : [],
    isNew: product?.isNew ?? false,
    isHot: product?.isHot ?? false,
    isRecommend: product?.isRecommend ?? false,
    sort: String(product?.sort ?? 0),
    status: product?.status === 1 ? 1 : 0,
  }));

  const [detailHtml, setDetailHtml] = useState(product?.detailHtml ?? '');
  const [detailImages, setDetailImages] = useState<string[]>(
    product?.detailImages ? [...product.detailImages] : [],
  );
  const [specDims, setSpecDims] = useState<SpecDimState[]>(() =>
    product?.specs?.length ? product.specs.map(specDimFromDto) : [],
  );
  const [skus, setSkus] = useState<SkuRowState[]>(() =>
    product?.skus?.length ? product.skus.map(skuRowFromDto) : [],
  );
  const [specTemplateId, setSpecTemplateId] = useState(product?.specTemplateId ?? 0);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('');
  const [attrValues, setAttrValues] = useState<Record<number, string[]>>(() => {
    const map: Record<number, string[]> = {};
    for (const attr of product?.attributes ?? []) {
      const list = map[attr.id] ?? [];
      if (attr.value && !list.includes(attr.value)) list.push(attr.value);
      map[attr.id] = list;
    }
    return map;
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const flatCategories = useMemo(() => flattenCategoryTree(categories), [categories]);
  const categoryMap = useMemo(
    () => new Map(flatCategories.map((item) => [item.id, item])),
    [flatCategories],
  );

  const categoryOptions = useMemo(() => {
    const options = buildLeafCategoryOptions(flatCategories);
    if (product && !options.some((option) => option.value === product.categoryId)) {
      const matched = categoryMap.get(product.categoryId);
      const label = matched
        ? `${matched.path}${matched.level !== 3 ? '（非三级类目）' : ''}`
        : `${product.categoryName || '未知类目'}（#${product.categoryId}）`;
      options.unshift({ value: product.categoryId, label });
    }
    return options;
  }, [categoryMap, flatCategories, product]);

  const brandOptions = useMemo(() => {
    const options = brands.map((brand) => ({
      value: brand.id,
      label: brand.status === 1 ? `${brand.name}（已停用）` : brand.name,
    }));
    if (product && !options.some((option) => option.value === product.brandId)) {
      options.unshift({
        value: product.brandId,
        label: `${product.brandName || '未知品牌'}（#${product.brandId}）`,
      });
    }
    return options;
  }, [brands, product]);

  const templateOptions = useMemo(
    () =>
      templates.map((template) => ({
        value: String(template.id),
        label: `${template.name}${template.status === 1 ? '（停用）' : ''}`,
      })),
    [templates],
  );

  const selectedCategoryId = typeof form.categoryId === 'number' ? form.categoryId : null;
  const categorySelected = selectedCategoryId !== null;

  const attrsQuery = useQuery({
    queryKey: ['admin', 'attributes', 'category', selectedCategoryId],
    queryFn: () => {
      if (selectedCategoryId === null) {
        return Promise.reject(new Error('未选择类目'));
      }
      return apiCall(
        adminClient.GET('/api/admin/attributes', {
          params: { query: { categoryId: selectedCategoryId } },
        }),
      );
    },
    enabled: selectedCategoryId !== null,
    retry: 1,
    staleTime: 30_000,
  });

  const normalizedDimsPreview = useMemo(() => normalizeSpecDims(specDims), [specDims]);
  const specMismatch = useMemo(() => {
    if (skus.length === 0) return false;
    if (Object.keys(normalizedDimsPreview.errors).length > 0) return false;
    return findSpecConsistencyErrors(skus, normalizedDimsPreview.dims).length > 0;
  }, [normalizedDimsPreview, skus]);

  const errorEntries = Object.entries(errors);
  const errorMessages = Array.from(new Set(Object.values(errors)));
  const errorCount = errorEntries.length;

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const clearErrorsWithPrefix = (prefix: string) => {
    setErrors((prev) => {
      const keys = Object.keys(prev).filter((key) => key.startsWith(prefix));
      if (keys.length === 0) return prev;
      const next = { ...prev };
      for (const key of keys) delete next[key];
      return next;
    });
  };

  const updateForm = <K extends keyof BasicFormState>(key: K, value: BasicFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    clearError(`basic.${String(key)}`);
  };

  const handleCategoryChange = (raw: string) => {
    const nextId = raw ? Number(raw) : '';
    if (nextId === form.categoryId) return;
    setForm((prev) => ({ ...prev, categoryId: nextId }));
    setAttrValues({});
    clearError('basic.categoryId');
    clearErrorsWithPrefix('attributes');
  };

  const handleAttrChange = (attributeId: number, values: string[]) => {
    setAttrValues((prev) => ({ ...prev, [attributeId]: values }));
    clearError('attributes');
  };

  /* ---------------- 规格维度 ---------------- */

  const addDim = () => {
    if (specDims.length >= 3) {
      toast.warning('规格维度最多 3 个');
      return;
    }
    setSpecDims((prev) => [...prev, { key: nextFormKey('dim'), name: '', values: [] }]);
    clearError('dims');
  };

  const removeDim = (key: string) => {
    setSpecDims((prev) => prev.filter((dim) => dim.key !== key));
    clearErrorsWithPrefix(`dim.${key}.`);
    clearError('dims');
  };

  const updateDim = (key: string, patch: Partial<SpecDimState>) => {
    setSpecDims((prev) => prev.map((dim) => (dim.key === key ? { ...dim, ...patch } : dim)));
    clearErrorsWithPrefix(`dim.${key}.`);
    clearError('dims');
  };

  const clearSpecs = () => {
    setSpecDims([]);
    setSpecTemplateId(0);
    setSelectedTemplateKey('');
    clearErrorsWithPrefix('dim.');
    clearError('dims');
    toast.info('已清空规格维度，点击「生成 SKU 矩阵」可生成单个默认 SKU');
  };

  const handleLoadTemplate = () => {
    if (!selectedTemplateKey) {
      toast.warning('请先选择规格模板');
      return;
    }
    const template = templates.find((item) => String(item.id) === selectedTemplateKey);
    if (!template) {
      toast.error('规格模板不存在或已被删除');
      return;
    }
    setSpecDims(template.dimensions.map(specDimFromDto));
    setSpecTemplateId(template.id);
    clearErrorsWithPrefix('dim.');
    clearError('dims');
    toast.success(
      `已载入模板「${template.name}」${skus.length > 0 ? '，请点击「生成 SKU 矩阵」同步 SKU' : ''}`,
    );
  };

  const handleGenerateMatrix = () => {
    if (submitting) return;
    const { dims, errors: dimErrors } = normalizeSpecDims(specDims);
    if (Object.keys(dimErrors).length > 0) {
      setErrors((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next)) {
          if (key.startsWith('dim.') || key === 'dims') delete next[key];
        }
        return { ...next, ...dimErrors };
      });
      setSubmitError(null);
      toast.error(Object.values(dimErrors)[0] ?? '请先完善规格维度');
      return;
    }

    // 写回规范化后的维度（去除首尾空格与重复值）
    setSpecDims((prev) =>
      prev.map((dim, index) => ({
        ...dim,
        name: dims[index]?.name ?? dim.name,
        values: dims[index]?.values ?? [],
      })),
    );

    const result = generateSkuMatrix(skus, dims, { weight: form.weight.trim() || '0' });
    setSkus(result.rows);
    clearErrorsWithPrefix('sku.');
    clearErrorsWithPrefix('dim.');
    clearErrorsWithPrefix('spec');
    clearError('skus');

    if (result.created === 0 && result.dropped === 0) {
      toast.success(`SKU 已与当前规格同步，共 ${result.rows.length} 个`);
    } else if (result.dropped > 0) {
      toast.warning(
        `已生成 ${result.rows.length} 个 SKU（保留已填 ${result.kept} 个，新增 ${result.created} 个，移除 ${result.dropped} 个不匹配的旧 SKU）`,
      );
    } else {
      toast.success(
        `已生成 ${result.rows.length} 个 SKU（新增 ${result.created} 个，保留已填 ${result.kept} 个）`,
      );
    }
  };

  const handleAddSku = () => {
    if (submitting) return;
    const nextSort = String(skus.length + 1);
    if (specDims.length > 0) {
      const { dims, errors: dimErrors } = normalizeSpecDims(specDims);
      if (Object.keys(dimErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...dimErrors }));
        toast.error(Object.values(dimErrors)[0] ?? '请先完善规格维度');
        return;
      }
      const combo = findNextUnusedCombo(skus, dims);
      if (!combo) {
        toast.info('当前规格组合已全部生成，请直接编辑现有 SKU');
        return;
      }
      const name = dims.map((dim) => combo[dim.name] ?? '').join(' ').trim();
      const row = createSkuRow({
        specValues: combo,
        name,
        autoName: true,
        weight: form.weight.trim() || '0',
        sort: nextSort,
      });
      setSkus((prev) => [...prev, row]);
      clearError('skus');
      return;
    }
    const row = createSkuRow({
      weight: form.weight.trim() || '0',
      sort: nextSort,
    });
    setSkus((prev) => [...prev, row]);
    clearError('skus');
  };

  const handleSkuChange = (key: string, patch: Partial<SkuRowState>) => {
    setSkus((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const field of Object.keys(patch)) {
        const errKey = `sku.${key}.${field}`;
        if (errKey in next) {
          delete next[errKey];
          changed = true;
        }
      }
      if (`sku.${key}.spec` in next) {
        delete next[`sku.${key}.spec`];
        changed = true;
      }
      return changed ? next : prev;
    });
  };

  const handleRemoveSku = (key: string) => {
    setSkus((prev) => prev.filter((row) => row.key !== key));
    clearErrorsWithPrefix(`sku.${key}.`);
    clearError(`sku.${key}.spec`);
  };

  /* ---------------- 校验与保存 ---------------- */

  const buildPayload = (): { errors: Record<string, string>; payload: ProductSaveRequest | null } => {
    const nextErrors: Record<string, string> = {};
    const put = (key: string, message: string) => {
      if (!nextErrors[key]) nextErrors[key] = message;
    };

    const name = form.name.trim();
    if (!name) put('basic.name', '请输入商品名称');
    else if (name.length > 128) put('basic.name', '商品名称不能超过 128 个字符');

    const subtitle = form.subtitle.trim();
    if (subtitle.length > 255) put('basic.subtitle', '副标题不能超过 255 个字符');

    if (form.categoryId === '') {
      put('basic.categoryId', '请选择商品类目');
    } else {
      const category = categoryMap.get(form.categoryId);
      if (!category) put('basic.categoryId', '所选类目不存在，请重新选择');
      else if (category.level !== 3) put('basic.categoryId', '商品只能选择三级类目');
    }

    if (form.brandId === '') {
      put('basic.brandId', '请选择品牌');
    } else if (!brandOptions.some((option) => option.value === form.brandId)) {
      put('basic.brandId', '所选品牌不存在，请重新选择');
    }

    const unit = form.unit.trim();
    if (unit.length > 16) put('basic.unit', '计量单位不能超过 16 个字符');

    const weightText = form.weight.trim();
    if (weightText && !isValidWeightInput(weightText)) {
      put('basic.weight', '重量需为 0~9999999.999 的数字，最多 3 位小数');
    }

    const mainImage = form.mainImage.trim();
    if (!mainImage) put('basic.mainImage', '请上传商品主图');
    else if (mainImage.length > 512) put('basic.mainImage', '主图地址长度不能超过 512 个字符');

    const videoUrl = form.videoUrl.trim();
    if (videoUrl.length > 512) put('basic.videoUrl', '视频地址长度不能超过 512 个字符');

    const serviceTags = form.serviceTags.map((tag) => tag.trim()).filter(Boolean);
    if (serviceTags.length > 10) put('basic.serviceTags', '服务标签最多 10 个');
    if (serviceTags.some((tag) => tag.length > 32)) {
      put('basic.serviceTags', '单个服务标签不能超过 32 个字符');
    }

    const sortValue = parseNonNegativeInt(form.sort, 999_999_999);
    if (sortValue === null) put('basic.sort', '排序需为非负整数');

    const cleanedDetailImages = detailImages.map((url) => url.trim()).filter(Boolean);
    if (cleanedDetailImages.some((url) => url.length > 512)) {
      put('detail.images', '详情图片地址长度不能超过 512 个字符');
    }

    // 规格维度
    const { dims, errors: dimErrors } = normalizeSpecDims(specDims);
    for (const [key, message] of Object.entries(dimErrors)) put(key, message);
    const dimsValid = Object.keys(dimErrors).length === 0;

    // 类目属性
    const attributesPayload: Array<{ attributeId: number; value: string }> = [];
    if (form.categoryId !== '') {
      const attrsData = attrsQuery.data;
      if (!attrsData) {
        put(
          'attributes',
          attrsQuery.isError
            ? '属性数据加载失败，请先重试加载属性后再保存'
            : '属性数据加载中，请稍候再保存',
        );
      } else {
        for (const attr of attrsData) {
          const values = (attrValues[attr.id] ?? []).map((value) => value.trim()).filter(Boolean);
          const picked = attr.inputType === 1 ? values : values.slice(0, 1);
          for (const value of picked) {
            if (value.length > 255) {
              put('attributes', `属性「${attr.name}」的值长度不能超过 255 个字符`);
              continue;
            }
            attributesPayload.push({ attributeId: attr.id, value });
          }
        }
      }
    }

    // SKU 列表
    if (skus.length === 0) put('skus', '请至少添加一个 SKU');

    if (dimsValid && skus.length > 0) {
      skus.forEach((row) => {
        if (dims.length === 0) {
          if (Object.keys(row.specValues).length > 0) {
            put(`sku.${row.key}.spec`, '规格值尚未同步，请点击「生成 SKU 矩阵」');
          }
          return;
        }
        const keys = Object.keys(row.specValues);
        const consistent =
          keys.length === dims.length &&
          dims.every(
            (dim) => row.specValues[dim.name] !== undefined && dim.values.includes(row.specValues[dim.name]!),
          );
        if (!consistent) {
          put(`sku.${row.key}.spec`, '规格值与当前规格维度不一致，请重新生成 SKU 矩阵');
        }
      });
    }

    const codeCounts = new Map<string, number>();
    for (const row of skus) {
      const code = row.skuCode.trim().toLowerCase();
      if (code) codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
    }

    let enabledCount = 0;
    const payloadSkus: SkuSaveInput[] = [];
    skus.forEach((row) => {
      const prefix = `sku.${row.key}`;
      const skuCode = row.skuCode.trim();
      if (!skuCode) put(`${prefix}.skuCode`, '请输入 SKU 编码');
      else if (skuCode.length > 64) put(`${prefix}.skuCode`, 'SKU 编码不能超过 64 个字符');
      else if ((codeCounts.get(skuCode.toLowerCase()) ?? 0) > 1) {
        put(`${prefix}.skuCode`, 'SKU 编码重复');
      }

      const manualName = row.name.trim();
      const specName = Object.values(row.specValues).join(' ').trim();
      const finalName = (manualName || specName || skuCode).slice(0, 128);
      if (manualName && manualName.length > 128) {
        put(`${prefix}.name`, 'SKU 名称不能超过 128 个字符');
      } else if (!manualName && !specName) {
        put(`${prefix}.name`, '请输入 SKU 名称');
      }

      const priceText = row.price.trim();
      if (!priceText) put(`${prefix}.price`, '请输入售价');
      else if (!isValidMoneyInput(priceText, false)) {
        put(`${prefix}.price`, '售价需为大于 0 的金额，最多 2 位小数');
      }

      const optionalMoney: Array<{
        field: 'marketPrice' | 'memberPrice' | 'costPrice';
        label: string;
      }> = [
        { field: 'marketPrice', label: '划线价' },
        { field: 'memberPrice', label: '会员价' },
        { field: 'costPrice', label: '成本价' },
      ];
      for (const item of optionalMoney) {
        const raw = row[item.field].trim();
        if (raw && !isValidMoneyInput(raw, true)) {
          put(`${prefix}.${item.field}`, `${item.label}需为非负金额，最多 2 位小数`);
        }
      }

      const skuWeight = row.weight.trim();
      if (skuWeight && !isValidWeightInput(skuWeight)) {
        put(`${prefix}.weight`, '重量需为 0~9999999.999，最多 3 位小数');
      }
      if (row.barcode.trim().length > 64) put(`${prefix}.barcode`, '条形码不能超过 64 个字符');
      if (row.imageUrl.trim().length > 512) {
        put(`${prefix}.imageUrl`, '图片地址不能超过 512 个字符');
      }

      const limitValue = parseNonNegativeInt(row.perUserLimit, 999_999_999);
      if (limitValue === null) put(`${prefix}.perUserLimit`, '限购需为非负整数');
      const sortRowValue = parseNonNegativeInt(row.sort, 999_999_999);
      if (sortRowValue === null) put(`${prefix}.sort`, '排序需为非负整数');

      let initialStock = 0;
      if (!row.id) {
        const stockValue = parseNonNegativeInt(row.initialStock, 999_999_999);
        if (stockValue === null) put(`${prefix}.initialStock`, '初始库存需为非负整数');
        else initialStock = stockValue;
      }

      if (row.status === 1) enabledCount += 1;

      payloadSkus.push({
        ...(row.id ? { id: row.id } : {}),
        skuCode,
        name: finalName,
        specValues: { ...row.specValues },
        price: priceText,
        marketPrice: row.marketPrice.trim(),
        memberPrice: row.memberPrice.trim(),
        costPrice: row.costPrice.trim(),
        weight: skuWeight || weightText || '0',
        barcode: row.barcode.trim(),
        imageUrl: row.imageUrl.trim(),
        perUserLimit: limitValue ?? 0,
        status: row.status,
        sort: sortRowValue ?? 0,
        initialStock,
      });
    });

    if (form.status === 1 && enabledCount === 0) {
      put('skus', '上架商品需至少一个启用的 SKU');
    }

    if (Object.keys(nextErrors).length > 0) {
      return { errors: nextErrors, payload: null };
    }

    const payload: ProductSaveRequest = {
      name,
      subtitle,
      categoryId: Number(form.categoryId),
      brandId: Number(form.brandId),
      unit: unit || '件',
      weight: weightText || '0',
      mainImage,
      videoUrl,
      serviceTags,
      detailHtml,
      detailImages: cleanedDetailImages,
      isNew: form.isNew,
      isHot: form.isHot,
      isRecommend: form.isRecommend,
      sort: sortValue ?? 0,
      status: form.status,
      specTemplateId,
      specs: dims,
      skus: payloadSkus,
      attributes: attributesPayload,
    };
    return { errors: nextErrors, payload };
  };

  const scrollToSummary = () => {
    window.setTimeout(() => {
      summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitError(null);
    const { errors: nextErrors, payload } = buildPayload();
    setErrors(nextErrors);
    if (!payload) {
      const messages = Array.from(new Set(Object.values(nextErrors)));
      const count = Object.keys(nextErrors).length;
      toast.error(count === 1 ? (messages[0] ?? '请检查表单') : `表单有 ${count} 项待修正，请检查标红项`);
      scrollToSummary();
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'edit' && product) {
        await apiCall(
          adminClient.PUT('/api/admin/products/{id}', {
            params: { path: { id: product.id } },
            body: payload,
          }),
        );
        toast.success('商品已更新');
      } else {
        const created = await apiCall(adminClient.POST('/api/admin/products', { body: payload }));
        toast.success(`商品「${created.name}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      navigate('/products/list');
    } catch (error) {
      const message = getErrorMessage(
        error,
        mode === 'edit' ? '保存商品失败，请稍后重试' : '创建商品失败，请稍后重试',
      );
      setSubmitError(message);
      toast.error(message);
      scrollToSummary();
    } finally {
      setSubmitting(false);
    }
  };

  const err = (key: string) => errors[key];

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === 'edit' ? '编辑商品' : '新增商品'}
        description={
          mode === 'edit' && product
            ? `正在编辑「${product.name}」 · 商品编号 ${product.productNo}${product.createdAt ? ` · 创建于 ${formatDateTimeSafe(product.createdAt)}` : ''}`
            : '填写基础信息、规格 SKU、属性与详情；保存后可在商品列表中上架'
        }
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              disabled={submitting}
              onClick={() => navigate('/products/list')}
            >
              返回列表
            </Button>
            <Button
              leftIcon={<Icon name="check" size={15} />}
              loading={submitting}
              onClick={() => void handleSubmit()}
            >
              {mode === 'edit' ? '保存修改' : '保存商品'}
            </Button>
          </>
        }
      />

      {errorCount > 0 || submitError ? (
        <div
          ref={summaryRef}
          role="alert"
          className="rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700"
        >
          <div className="flex items-start gap-2">
            <Icon name="alert-circle" size={18} className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {submitError ? '保存失败' : `请修正以下 ${errorCount} 项问题后再保存`}
              </p>
              {submitError ? <p className="mt-1 break-words">{submitError}</p> : null}
              {errorMessages.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5">
                  {errorMessages.slice(0, 8).map((message, index) => (
                    <li key={`${message}-${index}`} className="break-words">
                      {message}
                    </li>
                  ))}
                  {errorMessages.length > 8 ? (
                    <li>…另有 {errorMessages.length - 8} 项，请查看下方标红字段</li>
                  ) : null}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* 基本信息 */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>基本信息</CardTitle>
            <CardDescription className="mt-1">
              商品名称、类目品牌、主图视频与展示标记
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField label="商品名称" required htmlFor="product-name" error={err('basic.name')}>
              <Input
                id="product-name"
                value={form.name}
                maxLength={128}
                placeholder="请输入商品名称"
                disabled={submitting}
                invalid={Boolean(err('basic.name'))}
                onChange={(event) => updateForm('name', event.target.value)}
              />
            </FormField>
            <FormField
              label="副标题"
              htmlFor="product-subtitle"
              error={err('basic.subtitle')}
              hint="展示在商品名称下方，突出核心卖点（选填）"
            >
              <Input
                id="product-subtitle"
                value={form.subtitle}
                maxLength={255}
                placeholder="如：徕卡光学镜头，骁龙8至尊版旗舰手机"
                disabled={submitting}
                invalid={Boolean(err('basic.subtitle'))}
                onChange={(event) => updateForm('subtitle', event.target.value)}
              />
            </FormField>
            <FormField
              label="商品类目"
              required
              htmlFor="product-category"
              error={err('basic.categoryId')}
              hint={
                <span>
                  商品只能挂载三级类目
                  {hasPerm('category:view') ? (
                    <>
                      ；
                      <Link
                        to="/products/categories"
                        className="text-brand-600 hover:text-brand-700 hover:underline"
                      >
                        去类目管理
                      </Link>
                    </>
                  ) : null}
                </span>
              }
            >
              <Select
                id="product-category"
                value={form.categoryId}
                options={categoryOptions}
                placeholder="请选择三级类目"
                disabled={submitting}
                invalid={Boolean(err('basic.categoryId'))}
                onChange={(event) => handleCategoryChange(event.target.value)}
              />
            </FormField>
            <FormField label="品牌" required htmlFor="product-brand" error={err('basic.brandId')}>
              <Select
                id="product-brand"
                value={form.brandId}
                options={brandOptions}
                placeholder="请选择品牌"
                disabled={submitting}
                invalid={Boolean(err('basic.brandId'))}
                onChange={(event) =>
                  updateForm('brandId', event.target.value ? Number(event.target.value) : '')
                }
              />
            </FormField>
            <FormField
              label="计量单位"
              htmlFor="product-unit"
              error={err('basic.unit')}
              hint="如：件、台、盒"
            >
              <Input
                id="product-unit"
                value={form.unit}
                maxLength={16}
                placeholder="件"
                disabled={submitting}
                invalid={Boolean(err('basic.unit'))}
                onChange={(event) => updateForm('unit', event.target.value)}
              />
            </FormField>
            <FormField
              label="商品重量 (kg)"
              htmlFor="product-weight"
              error={err('basic.weight')}
              hint="用于运费计算，最多 3 位小数"
            >
              <Input
                id="product-weight"
                value={form.weight}
                inputMode="decimal"
                placeholder="0.000"
                disabled={submitting}
                invalid={Boolean(err('basic.weight'))}
                onChange={(event) => updateForm('weight', event.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <FormField
              label="商品主图"
              required
              error={err('basic.mainImage')}
              hint="建议 800×800 以上 JPG/PNG/WebP，用于列表与详情首图"
            >
              <ImageUrlUpload
                value={form.mainImage ? [form.mainImage] : []}
                onChange={(urls) => updateForm('mainImage', urls[0] ?? '')}
                max={1}
                bizType="product"
                disabled={submitting}
                uploadText="上传主图"
                tip="单张不超过 5MB；悬停图片可删除重传"
              />
            </FormField>

            <div className="space-y-4">
              <FormField
                label="视频地址"
                htmlFor="product-video"
                error={err('basic.videoUrl')}
                hint="选填，填写视频直链地址（mp4 等）"
              >
                <Input
                  id="product-video"
                  value={form.videoUrl}
                  maxLength={512}
                  placeholder="https://..."
                  disabled={submitting}
                  invalid={Boolean(err('basic.videoUrl'))}
                  onChange={(event) => updateForm('videoUrl', event.target.value)}
                />
              </FormField>
              <FormField
                label="服务标签"
                error={err('basic.serviceTags')}
                hint="最多 10 个；含「包邮」时前台展示包邮标签"
              >
                <TagInput
                  value={form.serviceTags}
                  onChange={(values) => updateForm('serviceTags', values)}
                  placeholder="输入服务标签后按回车，如：7天无理由"
                  addLabel="添加"
                  maxCount={10}
                  maxLength={32}
                  suggestions={SERVICE_TAG_SUGGESTIONS}
                  disabled={submitting}
                  invalid={Boolean(err('basic.serviceTags'))}
                  ariaLabel="服务标签"
                />
              </FormField>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-ink-200 px-3.5 py-3 md:col-span-2">
              <FormField label="营销标记">
                <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <Switch
                    checked={form.isNew}
                    onCheckedChange={(checked) => updateForm('isNew', checked)}
                    disabled={submitting}
                    label="新品"
                    description="前台新品标签"
                  />
                  <Switch
                    checked={form.isHot}
                    onCheckedChange={(checked) => updateForm('isHot', checked)}
                    disabled={submitting}
                    label="热销"
                    description="前台热销标签"
                  />
                  <Switch
                    checked={form.isRecommend}
                    onCheckedChange={(checked) => updateForm('isRecommend', checked)}
                    disabled={submitting}
                    label="推荐"
                    description="首页推荐优先"
                  />
                </div>
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="排序" htmlFor="product-sort" error={err('basic.sort')}>
                <Input
                  id="product-sort"
                  value={form.sort}
                  inputMode="numeric"
                  maxLength={9}
                  placeholder="0"
                  disabled={submitting}
                  invalid={Boolean(err('basic.sort'))}
                  onChange={(event) => updateForm('sort', event.target.value)}
                />
              </FormField>
              <FormField
                label="状态"
                htmlFor="product-status"
                hint="上架需至少一个启用且售价大于 0 的 SKU"
              >
                <Select
                  id="product-status"
                  value={form.status}
                  disabled={submitting}
                  options={[
                    { value: 0, label: '下架' },
                    { value: 1, label: '上架' },
                  ]}
                  onChange={(event) => updateForm('status', Number(event.target.value) === 1 ? 1 : 0)}
                />
              </FormField>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 规格与 SKU */}
      <Card>
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>规格与 SKU</CardTitle>
            <CardDescription className="mt-1">
              最多 3 个规格维度；点击「生成 SKU 矩阵」按笛卡尔积生成，并保留规格组合相同的已填 SKU
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Tag tone="neutral" size="sm">
              {specDims.length}/3 维
            </Tag>
            <Tag tone="info" size="sm">
              {skus.length} 个 SKU
            </Tag>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-3.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <FormField
                label="从规格模板载入"
                htmlFor="product-spec-template"
                className="w-full sm:max-w-md"
                hint="载入后替换当前规格维度；已有 SKU 需点击「生成 SKU 矩阵」同步"
                error={templatesError ? `规格模板加载失败：${templatesError}` : undefined}
              >
                <Select
                  id="product-spec-template"
                  value={selectedTemplateKey}
                  options={templateOptions}
                  placeholder={
                    templatesLoading
                      ? '规格模板加载中…'
                      : templatesError
                        ? '规格模板加载失败'
                        : '选择规格模板（可选）'
                  }
                  disabled={submitting || templatesLoading || Boolean(templatesError)}
                  invalid={Boolean(templatesError)}
                  onChange={(event) => setSelectedTemplateKey(event.target.value)}
                />
              </FormField>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  leftIcon={<Icon name="layers" size={15} />}
                  disabled={
                    submitting || !selectedTemplateKey || templatesLoading || Boolean(templatesError)
                  }
                  onClick={handleLoadTemplate}
                >
                  载入模板
                </Button>
                {templatesError ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    leftIcon={<Icon name="refresh" size={15} />}
                    loading={templatesLoading}
                    onClick={onRetryTemplates}
                  >
                    重试
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-medium text-ink-800">规格维度</h4>
                <p className="mt-0.5 text-xs text-ink-500">
                  每个维度填写名称与规格值（1–10 个，输入后回车或失焦添加）；无规格商品可跳过，直接生成或新增单个 SKU
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="plus" size={14} />}
                  disabled={submitting || specDims.length >= 3}
                  onClick={addDim}
                >
                  添加维度
                </Button>
                {specDims.length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={submitting}
                    onClick={clearSpecs}
                  >
                    清空规格
                  </Button>
                ) : null}
              </div>
            </div>

            {specDims.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink-300 bg-ink-50/40 px-4 py-5 text-center text-xs leading-5 text-ink-500">
                尚未配置规格维度。可点击下方「生成 SKU 矩阵」创建单个默认 SKU，或添加规格维度（如 颜色 / 容量）。
              </div>
            ) : (
              <div className="space-y-3">
                {specDims.map((dim, index) => {
                  const nameError = err(`dim.${dim.key}.name`);
                  const valuesError = err(`dim.${dim.key}.values`);
                  return (
                    <div key={dim.key} className="rounded-xl border border-ink-200 p-3.5">
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-brand-50 text-[11px] text-brand-700">
                            {index + 1}
                          </span>
                          规格维度
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          leftIcon={<Icon name="trash" size={13} />}
                          disabled={submitting}
                          onClick={() => removeDim(dim.key)}
                        >
                          移除
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_minmax(0,1fr)]">
                        <FormField
                          label="维度名称"
                          required
                          htmlFor={`product-dim-name-${dim.key}`}
                          error={nameError}
                        >
                          <Input
                            id={`product-dim-name-${dim.key}`}
                            size="sm"
                            value={dim.name}
                            maxLength={64}
                            placeholder="如：颜色"
                            disabled={submitting}
                            invalid={Boolean(nameError)}
                            onChange={(event) => updateDim(dim.key, { name: event.target.value })}
                          />
                        </FormField>
                        <FormField
                          label="规格值"
                          required
                          error={valuesError}
                          hint="最多 10 个，单个值不超过 64 字；按添加顺序生成 SKU"
                        >
                          <TagInput
                            value={dim.values}
                            onChange={(values) => updateDim(dim.key, { values })}
                            placeholder="输入规格值后按回车，如：黑色"
                            addLabel="添加"
                            maxCount={10}
                            maxLength={64}
                            disabled={submitting}
                            invalid={Boolean(valuesError)}
                            ariaLabel={`${dim.name || `维度 ${index + 1}`} 的规格值`}
                          />
                        </FormField>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {err('dims') ? (
              <p role="alert" className="mt-1.5 text-xs leading-4 text-danger-600">
                {err('dims')}
              </p>
            ) : null}

            {specMismatch ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs text-warning-700">
                <span className="flex items-center gap-1.5">
                  <Icon name="alert-circle" size={14} className="shrink-0" />
                  规格维度已变更，当前 SKU 规格值尚未同步；生成矩阵会保留规格组合相同的已填 SKU。
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submitting}
                  onClick={handleGenerateMatrix}
                >
                  立即同步
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-4">
            <div>
              <h4 className="text-sm font-medium text-ink-800">SKU 列表</h4>
              <p className="mt-0.5 text-xs text-ink-500">
                {mode === 'edit'
                  ? '已有 SKU 的库存为只读，如需调整请前往库存管理；新增 SKU 可填写初始库存。'
                  : '新增 SKU 可填写初始库存；SKU 编码需全局唯一，售价必须大于 0。'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="layers" size={14} />}
                disabled={submitting}
                onClick={handleGenerateMatrix}
              >
                生成 SKU 矩阵
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="plus" size={14} />}
                disabled={submitting}
                onClick={handleAddSku}
              >
                新增 SKU
              </Button>
            </div>
          </div>

          {err('skus') ? (
            <p
              role="alert"
              className="flex items-center gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
            >
              <Icon name="alert-circle" size={14} className="shrink-0" />
              {err('skus')}
            </p>
          ) : null}

          <SkuTable
            rows={skus}
            errors={errors}
            onChange={handleSkuChange}
            onRemove={handleRemoveSku}
          />
        </CardContent>
      </Card>

      {/* 属性 */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>商品属性</CardTitle>
            <CardDescription className="mt-1">
              按所选类目的属性定义填写，用于商品参数展示与前台筛选
            </CardDescription>
          </div>
          {categorySelected && attrsQuery.data ? (
            <Tag tone="neutral" size="sm">
              {attrsQuery.data.length} 个属性
            </Tag>
          ) : null}
        </CardHeader>
        <CardContent>
          <ProductAttributesEditor
            categorySelected={categorySelected}
            attributes={attrsQuery.data}
            loading={
              categorySelected &&
              (attrsQuery.isLoading || (attrsQuery.isPending && attrsQuery.fetchStatus !== 'idle'))
            }
            errorMessage={
              attrsQuery.isError && !attrsQuery.data
                ? getErrorMessage(attrsQuery.error, '属性加载失败，请稍后重试')
                : null
            }
            onRetry={() => void attrsQuery.refetch()}
            retrying={attrsQuery.isFetching}
            values={attrValues}
            onChange={handleAttrChange}
          />
          {err('attributes') ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
            >
              <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
              <span className="break-words">{err('attributes')}</span>
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* 详情 */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>商品详情</CardTitle>
            <CardDescription className="mt-1">
              编辑商品详情 HTML 与详情图，保存后在前台商品详情页展示
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <Tabs items={DETAIL_TABS} defaultValue="edit" variant="line" size="sm" listClassName="pb-px">
            {(active) =>
              active === 'edit' ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label htmlFor="product-detail-html" className="text-sm font-medium text-ink-800">
                      详情 HTML
                    </label>
                    <span className="text-xs text-ink-400">{detailHtml.length} 字符</span>
                  </div>
                  <Textarea
                    id="product-detail-html"
                    rows={10}
                    value={detailHtml}
                    placeholder="<h2>商品卖点</h2><p>...</p>"
                    disabled={submitting}
                    className="font-mono text-xs leading-5"
                    onChange={(event) => setDetailHtml(event.target.value)}
                  />
                  <p className="mt-1.5 text-xs leading-4 text-ink-500">
                    支持常用 HTML 标签（标题、段落、图片、列表等）；预览在沙箱中渲染，不执行脚本。
                  </p>
                </div>
              ) : detailHtml.trim() ? (
                <iframe
                  title="商品详情预览"
                  sandbox=""
                  srcDoc={buildPreviewDoc(detailHtml)}
                  className="h-96 w-full rounded-xl border border-ink-200 bg-white"
                />
              ) : (
                <Empty
                  size="sm"
                  icon="file-text"
                  title="暂无详情内容"
                  description="切换到「HTML 编辑」填写商品详情后再预览"
                />
              )
            }
          </Tabs>

          <FormField
            label="详情图片"
            error={err('detail.images')}
            hint="最多 9 张，建议宽度 750px；用于详情页图文展示"
          >
            <ImageUrlUpload
              value={detailImages}
              onChange={(urls) => {
                setDetailImages(urls);
                clearError('detail.images');
              }}
              max={9}
              bizType="product"
              disabled={submitting}
              uploadText="上传详情图"
              tip="支持 JPG/PNG/WebP，单张不超过 5MB，最多 9 张"
            />
          </FormField>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-ink-200/80 bg-surface p-4 shadow-card">
        <Button
          variant="outline"
          size="md"
          disabled={submitting}
          onClick={() => navigate('/products/list')}
        >
          取消
        </Button>
        <Button
          size="md"
          leftIcon={<Icon name="check" size={15} />}
          loading={submitting}
          onClick={() => void handleSubmit()}
        >
          {mode === 'edit' ? '保存修改' : '保存商品'}
        </Button>
      </div>
    </div>
  );
}

export default ProductEditForm;
