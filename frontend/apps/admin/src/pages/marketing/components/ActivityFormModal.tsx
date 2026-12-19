import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { formatDateTime, formatMoney } from '@sylvie/shared';
import {
  adminClient,
  apiCall,
  getApiErrorCode,
  getErrorMessage,
} from '@/lib/api';
import { ImageUrlUpload } from '@/components/ImageUrlUpload';
import {
  ACTIVITY_SCOPE_OPTIONS,
  ACTIVITY_STATUS_FORM_OPTIONS,
  ACTIVITY_TYPE_FORM_OPTIONS,
  FormErrorAlert,
  FormSection,
  decimalOrZero,
  isPositiveDecimal,
  isoToLocalInput,
  localInputToIso,
  normalizeMoneyInput,
  normalizeOptionalNonNegativeInt,
} from './shared';
import {
  ActivityItemsEditor,
  type ActivityItemDraft,
  type ActivityItemErrorsMap,
  type ActivityItemFieldErrors,
} from './ActivityItemsEditor';
import { ActivityRuleEditor } from './ActivityRuleEditor';

type ActivityAdminDetailDto = components['schemas']['ActivityAdminDetailDto'];
type ActivitySaveRequest = components['schemas']['ActivitySaveRequest'];
type ActivityItemSaveInput = components['schemas']['ActivityItemSaveInput'];

/** 活动冲突业务码（ACTIVITY_CONFLICT）：同 SKU 在重叠时间段已参与其它单品活动 */
const ACTIVITY_CONFLICT_CODE = 70012;

type ActivityTypeValue = '0' | '1' | '2' | '3' | '4';
type ActivityScopeValue = '0' | '1' | '2';
type ActivityStatusValue = '0' | '1';

interface ActivityFormState {
  name: string;
  type: ActivityTypeValue;
  startAt: string;
  endAt: string;
  description: string;
  limitPerUser: string;
  scopeType: ActivityScopeValue;
  coverUrl: string;
  sort: string;
  status: ActivityStatusValue;
  ruleJson: string;
  items: ActivityItemDraft[];
}

interface ActivityErrors {
  name?: string;
  startAt?: string;
  endAt?: string;
  description?: string;
  limitPerUser?: string;
  sort?: string;
  coverUrl?: string;
  ruleJson?: string;
  items?: string;
  itemErrors?: ActivityItemErrorsMap;
}

const RULE_EXAMPLES: Record<'1' | '2', string> = {
  '1': '[{"threshold":300,"discount":40}]',
  '2': '[{"threshold":300,"gift":"定制帆布袋","quantity":1}]',
};

function defaultLocalRange(): { startAt: string; endAt: string } {
  return {
    startAt: isoToLocalInput(new Date().toISOString()),
    endAt: isoToLocalInput(new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString()),
  };
}

function toFormState(detail: ActivityAdminDetailDto | null): ActivityFormState {
  if (!detail) {
    const range = defaultLocalRange();
    return {
      name: '',
      type: '0',
      startAt: range.startAt,
      endAt: range.endAt,
      description: '',
      limitPerUser: '0',
      scopeType: '0',
      coverUrl: '',
      sort: '0',
      status: '0',
      ruleJson: '',
      items: [],
    };
  }
  return {
    name: detail.name,
    type: String(detail.type) as ActivityTypeValue,
    startAt: isoToLocalInput(detail.startAt),
    endAt: isoToLocalInput(detail.endAt),
    description: detail.description,
    limitPerUser: String(detail.limitPerUser),
    scopeType: String(detail.scopeType) as ActivityScopeValue,
    coverUrl: detail.coverUrl,
    sort: String(detail.sort),
    status: detail.status === 1 ? '1' : '0',
    ruleJson: detail.ruleJson ?? '',
    items: detail.items.map((item) => ({
      key: `edit-${item.skuId}`,
      productId: item.productId,
      productName: item.productName || `商品 #${item.productId}`,
      skuId: item.skuId,
      skuName: item.skuName,
      skuCode: item.skuCode,
      originalPrice: item.originalPrice,
      activityPrice: item.activityPrice,
      activityStock: String(item.activityStock),
      limitPerUser: String(item.limitPerUser),
      sort: String(item.sort),
      soldCount: item.soldCount,
      lockedCount: item.lockedCount,
    })),
  };
}

function isPositiveRuleNumber(raw: unknown): boolean {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return false;
    return decimalOrZero(trimmed).gt(0);
  }
  return false;
}

function validateActivityForm(
  form: ActivityFormState,
): { errors: ActivityErrors; payload?: ActivitySaveRequest } {
  const errors: ActivityErrors = {};

  const name = form.name.trim();
  if (!name) errors.name = '请输入活动名称';
  else if (name.length > 64) errors.name = '活动名称不能超过 64 个字符';

  const startIso = localInputToIso(form.startAt);
  const endIso = localInputToIso(form.endAt);
  if (!form.startAt.trim()) errors.startAt = '请选择活动开始时间';
  else if (!startIso) errors.startAt = '开始时间格式不正确';
  if (!form.endAt.trim()) errors.endAt = '请选择活动结束时间';
  else if (!endIso) errors.endAt = '结束时间格式不正确';
  if (form.startAt.trim() && form.endAt.trim() && form.startAt >= form.endAt) {
    errors.endAt = '结束时间必须晚于开始时间';
  }

  const description = form.description.trim();
  if (description.length > 255) errors.description = '活动说明不能超过 255 个字符';

  const limitPerUser = normalizeOptionalNonNegativeInt(form.limitPerUser);
  if (limitPerUser === null) {
    errors.limitPerUser = '请输入不小于 0 的整数（0 表示不限）';
  }

  const sort = normalizeOptionalNonNegativeInt(form.sort);
  if (sort === null) errors.sort = '请输入不小于 0 的整数';

  const coverUrl = form.coverUrl.trim();
  if (coverUrl.length > 512) errors.coverUrl = '封面地址长度不能超过 512 个字符';

  const typeNum = Number(form.type) as 0 | 1 | 2 | 3 | 4;
  const scopeNum = Number(form.scopeType) as 0 | 1 | 2;
  const statusNum = Number(form.status) as 0 | 1;
  const isItemType = typeNum === 0 || typeNum === 3 || typeNum === 4;

  let ruleJson = '';
  const itemErrors: ActivityItemErrorsMap = {};
  const payloadItems: ActivityItemSaveInput[] = [];

  if (isItemType) {
    if (form.items.length === 0) {
      errors.items = '单品活动至少需要添加一个活动商品';
    } else {
      const seenSkuIds = new Set<number>();
      form.items.forEach((item) => {
        const rowErrors: ActivityItemFieldErrors = {};
        if (seenSkuIds.has(item.skuId)) {
          rowErrors.activityPrice = '同一 SKU 不能重复添加';
        }
        seenSkuIds.add(item.skuId);

        const normalizedPrice = item.activityPrice.trim()
          ? normalizeMoneyInput(item.activityPrice)
          : null;
        if (!item.activityPrice.trim()) {
          rowErrors.activityPrice = '请输入活动价';
        } else if (normalizedPrice === null || !isPositiveDecimal(normalizedPrice)) {
          rowErrors.activityPrice = '活动价必须为大于 0 的金额（最多两位小数）';
        } else if (decimalOrZero(normalizedPrice).gte(decimalOrZero(item.originalPrice))) {
          rowErrors.activityPrice = `活动价必须低于原价 ${formatMoney(item.originalPrice)}`;
        }

        const activityStock = normalizeOptionalNonNegativeInt(item.activityStock);
        if (activityStock === null) {
          rowErrors.activityStock = '请输入不小于 0 的整数';
        } else if (
          activityStock > 0 &&
          activityStock < item.soldCount + item.lockedCount
        ) {
          rowErrors.activityStock = `不能低于已售与锁定之和（${item.soldCount + item.lockedCount}）`;
        }

        const rowLimit = normalizeOptionalNonNegativeInt(item.limitPerUser);
        if (rowLimit === null) rowErrors.limitPerUser = '请输入不小于 0 的整数';

        const rowSort = normalizeOptionalNonNegativeInt(item.sort);
        if (rowSort === null) rowErrors.sort = '请输入不小于 0 的整数';

        if (Object.keys(rowErrors).length > 0) {
          itemErrors[item.key] = rowErrors;
        }

        if (
          normalizedPrice &&
          isPositiveDecimal(normalizedPrice) &&
          activityStock !== null &&
          rowLimit !== null &&
          rowSort !== null
        ) {
          payloadItems.push({
            productId: item.productId,
            skuId: item.skuId,
            activityPrice: normalizedPrice,
            activityStock,
            limitPerUser: rowLimit,
            sort: rowSort,
          });
        }
      });

      if (Object.keys(itemErrors).length > 0) {
        errors.itemErrors = itemErrors;
        errors.items = '请修正活动商品列表中的填写错误';
      }
    }
  } else {
    const raw = form.ruleJson.trim();
    if (!raw) {
      errors.ruleJson =
        typeNum === 1
          ? '请填写满减规则（或点击「填入示例」）'
          : '请填写满赠规则（或点击「填入示例」）';
    } else {
      let parseOk = true;
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parseOk = false;
      }
      if (!parseOk) {
        errors.ruleJson = '规则配置不是合法的 JSON，请检查括号、引号与逗号';
      } else if (typeNum === 1) {
        if (!Array.isArray(parsed)) {
          errors.ruleJson = '满减规则必须为 JSON 数组，例如 [{"threshold":300,"discount":40}]';
        } else if (parsed.length === 0) {
          errors.ruleJson = '满减规则至少需要配置一档';
        } else {
          for (let index = 0; index < parsed.length; index += 1) {
            const entry = parsed[index];
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
              errors.ruleJson = `第 ${index + 1} 档规则格式不正确，应为 {"threshold":满额,"discount":减额}`;
              break;
            }
            const record = entry as Record<string, unknown>;
            if (
              !isPositiveRuleNumber(record.threshold) ||
              !isPositiveRuleNumber(record.discount)
            ) {
              errors.ruleJson = `第 ${index + 1} 档的满额门槛与立减金额必须大于 0`;
              break;
            }
          }
        }
      } else if (Array.isArray(parsed)) {
        if (parsed.length === 0) {
          errors.ruleJson = '满赠规则数组不能为空，请至少配置一档';
        }
      } else if (!parsed || typeof parsed !== 'object') {
        errors.ruleJson = '满赠规则必须为 JSON 数组或对象';
      }
      if (!errors.ruleJson) ruleJson = raw;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors };
  }

  const payload: ActivitySaveRequest = {
    name,
    type: typeNum,
    startAt: startIso ?? '',
    endAt: endIso ?? '',
    description,
    ruleJson: isItemType ? '' : ruleJson,
    limitPerUser: limitPerUser ?? 0,
    scopeType: scopeNum,
    coverUrl,
    sort: sort ?? 0,
    status: statusNum,
    items: isItemType ? payloadItems : [],
  };
  return { errors, payload };
}

export interface ActivityFormModalProps {
  /** 传入则为编辑（需先拉取详情），null 为新增 */
  detail: ActivityAdminDetailDto | null;
  onClose: () => void;
}

/** 活动新增/编辑弹窗：基础信息、时间范围、活动商品编辑器与满减/满赠规则编辑器。 */
export function ActivityFormModal({ detail, onClose }: ActivityFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ActivityFormState>(() => toFormState(detail));
  const [errors, setErrors] = useState<ActivityErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof ActivityErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof ActivityFormState>(key: K, value: ActivityFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
    if (key === 'items' || key === 'startAt' || key === 'endAt' || key === 'type') {
      setConflictError(null);
    }
    if (key !== 'items') {
      clearError(key as keyof ActivityErrors);
    }
  };

  const handleItemsChange = (items: ActivityItemDraft[]) => {
    setForm((prev) => ({ ...prev, items }));
    setFormError(null);
    setConflictError(null);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.items;
      delete next.itemErrors;
      return next;
    });
  };

  const handleTypeChange = (value: string) => {
    const nextType = value as ActivityTypeValue;
    setForm((prev) => {
      let ruleJson = prev.ruleJson;
      if ((nextType === '1' || nextType === '2') && !ruleJson.trim()) {
        ruleJson = RULE_EXAMPLES[nextType];
      }
      return { ...prev, type: nextType, ruleJson };
    });
    setFormError(null);
    setConflictError(null);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.ruleJson;
      delete next.items;
      delete next.itemErrors;
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const { errors: nextErrors, payload } = validateActivityForm(form);
    setErrors(nextErrors);
    setConflictError(null);
    if (!payload) {
      setFormError(null);
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      if (detail) {
        await apiCall(
          adminClient.PUT('/api/admin/activities/{id}', {
            params: { path: { id: detail.id } },
            body: payload,
          }),
        );
        toast.success(`活动「${payload.name}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/activities', { body: payload }));
        toast.success(`活动「${payload.name}」已创建`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'activities'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'marketing', 'stats'] }),
      ]);
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, detail ? '更新活动失败' : '创建活动失败');
      if (getApiErrorCode(error) === ACTIVITY_CONFLICT_CODE) {
        setConflictError(message);
      } else {
        setFormError(message);
      }
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const isItemType = form.type === '0' || form.type === '3' || form.type === '4';
  const ruleType = form.type === '1' ? 1 : form.type === '2' ? 2 : null;

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="xl"
      title={detail ? `编辑活动 · ${detail.activityNo}` : '新增活动'}
      description={
        detail
          ? `创建于 ${formatDateTime(detail.createdAt)}；仅草稿或启用中的活动可编辑，修改商品项不可低于已售与锁定数量。`
          : '配置活动类型、时间、规则或活动商品；单品活动同一 SKU 在重叠时间仅可参与一个活动。'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="activity-form"
            loading={submitting}
            leftIcon={<Icon name={detail ? 'check' : 'plus'} size={15} />}
          >
            {detail ? '保存修改' : '创建活动'}
          </Button>
        </>
      }
    >
      <form id="activity-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {conflictError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-warning-300 bg-warning-50 px-3.5 py-3 text-sm text-warning-800"
          >
            <Icon name="alert-circle" size={18} className="mt-0.5 shrink-0" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">活动商品存在时间冲突（错误码 {ACTIVITY_CONFLICT_CODE}）</p>
              <p className="break-words">{conflictError}</p>
              <p className="text-xs leading-5 text-warning-700">
                同一 SKU 在重叠时间段内只能参与一个单品活动（限时折扣/秒杀/新人专享），请调整活动时间或移除冲突商品后重试。
              </p>
            </div>
          </div>
        ) : null}
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="基础信息" description="活动名称、类型与说明">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="活动名称"
              htmlFor="activity-name"
              required
              error={errors.name}
              className="sm:col-span-2"
            >
              <Input
                id="activity-name"
                value={form.name}
                maxLength={64}
                invalid={Boolean(errors.name)}
                placeholder="如：双旦焕新季 限时折扣"
                onChange={(event) => update('name', event.target.value)}
              />
            </FormField>

            <FormField label="活动类型" htmlFor="activity-type" required>
              <Select
                id="activity-type"
                options={ACTIVITY_TYPE_FORM_OPTIONS}
                value={form.type}
                onChange={(event) => handleTypeChange(event.target.value)}
              />
            </FormField>

            <FormField label="状态" htmlFor="activity-status" required>
              <Select
                id="activity-status"
                options={ACTIVITY_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) => update('status', event.target.value as ActivityStatusValue)}
              />
            </FormField>

            <FormField
              label="活动说明"
              htmlFor="activity-description"
              error={errors.description}
              hint="展示在前台活动详情，最多 255 字"
              className="sm:col-span-2"
            >
              <Textarea
                id="activity-description"
                rows={2}
                value={form.description}
                invalid={Boolean(errors.description)}
                placeholder="如：活动期间指定商品立减 100 元，数量有限先到先得"
                onChange={(event) => update('description', event.target.value)}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection title="时间与展示设置" description="活动起止时间、限购、封面与排序">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="开始时间"
              htmlFor="activity-start-at"
              required
              error={errors.startAt}
            >
              <Input
                id="activity-start-at"
                type="datetime-local"
                value={form.startAt}
                invalid={Boolean(errors.startAt)}
                onChange={(event) => update('startAt', event.target.value)}
              />
            </FormField>
            <FormField label="结束时间" htmlFor="activity-end-at" required error={errors.endAt}>
              <Input
                id="activity-end-at"
                type="datetime-local"
                value={form.endAt}
                invalid={Boolean(errors.endAt)}
                onChange={(event) => update('endAt', event.target.value)}
              />
            </FormField>

            <FormField
              label="每人限购"
              htmlFor="activity-limit"
              error={errors.limitPerUser}
              hint="0 表示不限；单品活动还会受商品项限购约束"
            >
              <Input
                id="activity-limit"
                value={form.limitPerUser}
                inputMode="numeric"
                invalid={Boolean(errors.limitPerUser)}
                placeholder="0"
                rightSlot={<span className="text-xs text-ink-500">件</span>}
                onChange={(event) => update('limitPerUser', event.target.value)}
              />
            </FormField>
            <FormField label="排序值" htmlFor="activity-sort" error={errors.sort} hint="数值越小越靠前">
              <Input
                id="activity-sort"
                value={form.sort}
                inputMode="numeric"
                invalid={Boolean(errors.sort)}
                placeholder="0"
                onChange={(event) => update('sort', event.target.value)}
              />
            </FormField>

            <FormField
              label="范围类型"
              htmlFor="activity-scope"
              hint="用于前台分类展示；实际参与商品由活动商品项或规则决定"
            >
              <Select
                id="activity-scope"
                options={ACTIVITY_SCOPE_OPTIONS}
                value={form.scopeType}
                onChange={(event) => update('scopeType', event.target.value as ActivityScopeValue)}
              />
            </FormField>

            <FormField
              label="活动封面"
              error={errors.coverUrl}
              className="sm:col-span-2"
            >
              <ImageUrlUpload
                value={form.coverUrl ? [form.coverUrl] : []}
                onChange={(urls) => update('coverUrl', urls[0] ?? '')}
                max={1}
                bizType="content"
                uploadText="上传封面"
                tip="用于前台活动列表/会场展示，建议 16:9；支持 JPG/PNG/WebP，单张不超过 5MB"
              />
            </FormField>
          </div>
        </FormSection>

        {isItemType ? (
          <FormSection
            title="活动商品设置"
            description="搜索商品并添加 SKU；活动价须大于 0 且低于原价，活动库存 / 限购为 0 表示不限"
          >
            <ActivityItemsEditor
              items={form.items}
              onChange={handleItemsChange}
              errors={errors.itemErrors ?? {}}
              error={errors.items}
            />
          </FormSection>
        ) : ruleType !== null ? (
          <FormSection
            title={ruleType === 1 ? '满减规则' : '满赠规则'}
            description={
              ruleType === 1
                ? '满减活动按订单金额达到最高档位减对应金额'
                : '满赠活动以 JSON 配置满额赠品或权益说明'
            }
          >
            <ActivityRuleEditor
              key={ruleType}
              type={ruleType}
              value={form.ruleJson}
              onChange={(value) => update('ruleJson', value)}
              error={errors.ruleJson}
            />
          </FormSection>
        ) : null}
      </form>
    </Modal>
  );
}

export default ActivityFormModal;
