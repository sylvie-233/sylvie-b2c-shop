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
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import {
  ENABLE_STATUS_FORM_OPTIONS,
  FLOOR_CONFIG_EXAMPLES,
  FLOOR_TYPE_FORM_OPTIONS,
  FLOOR_TYPE_HINTS,
  FormErrorAlert,
  FormSection,
  isoToLocalInput,
  parseJsonObject,
  prettyJson,
  validateOptionalTimeRange,
} from './shared';

type FloorDto = components['schemas']['FloorDto'];
type FloorSaveRequest = components['schemas']['FloorSaveRequest'];
type FloorTypeValue = '0' | '1' | '2' | '3' | '4';
type EnableStatusValue = '0' | '1';

interface FloorFormState {
  name: string;
  type: FloorTypeValue;
  sort: string;
  configJson: string;
  startAt: string;
  endAt: string;
  status: EnableStatusValue;
}

interface FloorErrors {
  name?: string;
  sort?: string;
  configJson?: string;
  startAt?: string;
  endAt?: string;
}

function toFormState(floor: FloorDto | null): FloorFormState {
  if (!floor) {
    return {
      name: '',
      type: '0',
      sort: '0',
      configJson: FLOOR_CONFIG_EXAMPLES[0] ?? '{\n  "position": 0\n}',
      startAt: '',
      endAt: '',
      status: '0',
    };
  }
  return {
    name: floor.name,
    type: String(floor.type) as FloorTypeValue,
    sort: String(floor.sort),
    configJson: floor.configJson,
    startAt: isoToLocalInput(floor.startAt),
    endAt: isoToLocalInput(floor.endAt),
    status: floor.status === 1 ? '1' : '0',
  };
}

export interface FloorFormModalProps {
  floor: FloorDto | null;
  onClose: () => void;
}

/** 首页楼层新增/编辑弹窗：JSON 配置示例、格式化与 JSON 对象校验。 */
export function FloorFormModal({ floor, onClose }: FloorFormModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FloorFormState>(() => toFormState(floor));
  const [errors, setErrors] = useState<FloorErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof FloorErrors) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const update = <K extends keyof FloorFormState>(key: K, value: FloorFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const handleTypeChange = (value: string) => {
    const nextType = Number(value) as 0 | 1 | 2 | 3 | 4;
    setForm((prev) => {
      const prevExample = FLOOR_CONFIG_EXAMPLES[Number(prev.type)];
      const shouldReplace = !prev.configJson.trim() || prev.configJson === prevExample;
      return {
        ...prev,
        type: value as FloorTypeValue,
        configJson: shouldReplace
          ? (FLOOR_CONFIG_EXAMPLES[nextType] ?? prev.configJson)
          : prev.configJson,
      };
    });
    clearError('configJson');
    setConfigNotice(null);
    setFormError(null);
  };

  const handleFillExample = () => {
    const example = FLOOR_CONFIG_EXAMPLES[Number(form.type)] ?? '{}';
    setForm((prev) => ({ ...prev, configJson: example }));
    clearError('configJson');
    setConfigNotice('已填入当前楼层类型的配置示例，可按需修改');
    setFormError(null);
  };

  const handleFormatConfig = () => {
    const result = parseJsonObject(form.configJson);
    if (result.error) {
      setErrors((prev) => ({ ...prev, configJson: result.error }));
      setConfigNotice(null);
      return;
    }
    const formatted = prettyJson(form.configJson);
    if (formatted) {
      setForm((prev) => ({ ...prev, configJson: formatted }));
    }
    clearError('configJson');
    setConfigNotice('JSON 格式校验通过，已格式化');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: FloorErrors = {};
    const name = form.name.trim();
    if (!name) nextErrors.name = '请输入楼层名称';
    else if (name.length > 64) nextErrors.name = '楼层名称不能超过 64 个字符';

    let sort = 0;
    if (!/^\d+$/.test(form.sort.trim())) {
      nextErrors.sort = '请输入不小于 0 的整数';
    } else {
      sort = Number(form.sort.trim());
      if (!Number.isSafeInteger(sort)) nextErrors.sort = '排序值过大';
    }

    const configResult = parseJsonObject(form.configJson);
    if (configResult.error) nextErrors.configJson = configResult.error;

    const timeResult = validateOptionalTimeRange(
      form.startAt,
      form.endAt,
      '生效开始时间格式不正确',
      '生效结束时间格式不正确',
    );
    if (timeResult.startError) nextErrors.startAt = timeResult.startError;
    if (timeResult.endError) nextErrors.endAt = timeResult.endError;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError(null);
      return;
    }

    const payload: FloorSaveRequest = {
      name,
      type: Number(form.type) as 0 | 1 | 2 | 3 | 4,
      sort,
      configJson: form.configJson.trim(),
      startAt: timeResult.startIso,
      endAt: timeResult.endIso,
      status: Number(form.status) as 0 | 1,
    };

    setFormError(null);
    setSubmitting(true);
    try {
      if (floor) {
        await apiCall(
          adminClient.PUT('/api/admin/floors/{id}', {
            params: { path: { id: floor.id } },
            body: payload,
          }),
        );
        toast.success(`楼层「${payload.name}」已更新`);
      } else {
        await apiCall(adminClient.POST('/api/admin/floors', { body: payload }));
        toast.success(`楼层「${payload.name}」已创建`);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin', 'floors'] });
      onClose();
    } catch (error) {
      const message = getErrorMessage(error, floor ? '更新楼层失败' : '创建楼层失败');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const floorTypeHint = FLOOR_TYPE_HINTS[Number(form.type)] ?? '';

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="xl"
      title={floor ? `编辑楼层 · ${floor.name}` : '新建楼层'}
      description={
        floor
          ? '修改楼层名称、类型、排期与 JSON 配置；启用楼层总数最多 12 个。'
          : '配置首页楼层；configJson 必须为合法 JSON 对象，启用楼层总数最多 12 个。'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            type="submit"
            form="floor-form"
            loading={submitting}
            leftIcon={<Icon name={floor ? 'check' : 'plus'} size={15} />}
          >
            {floor ? '保存修改' : '创建楼层'}
          </Button>
        </>
      }
    >
      <form id="floor-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError ? <FormErrorAlert message={formError} /> : null}

        <FormSection title="基础信息" description="名称、类型、排序与启停状态">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="楼层名称"
              htmlFor="floor-name"
              required
              error={errors.name}
              className="sm:col-span-2"
            >
              <Input
                id="floor-name"
                value={form.name}
                maxLength={64}
                invalid={Boolean(errors.name)}
                placeholder="如：商品瀑布-热销"
                onChange={(event) => {
                  update('name', event.target.value);
                  clearError('name');
                }}
              />
            </FormField>

            <FormField label="楼层类型" htmlFor="floor-type" required>
              <Select
                id="floor-type"
                options={FLOOR_TYPE_FORM_OPTIONS}
                value={form.type}
                onChange={(event) => handleTypeChange(event.target.value)}
              />
            </FormField>

            <FormField
              label="排序值"
              htmlFor="floor-sort"
              required
              error={errors.sort}
              hint="数值越小越靠前，也可在列表中上移/下移"
            >
              <Input
                id="floor-sort"
                value={form.sort}
                inputMode="numeric"
                invalid={Boolean(errors.sort)}
                placeholder="0"
                onChange={(event) => {
                  update('sort', event.target.value);
                  clearError('sort');
                }}
              />
            </FormField>

            <FormField label="状态" htmlFor="floor-status" required>
              <Select
                id="floor-status"
                options={ENABLE_STATUS_FORM_OPTIONS}
                value={form.status}
                onChange={(event) =>
                  update('status', event.target.value as EnableStatusValue)
                }
              />
            </FormField>

            <div className="hidden sm:block" aria-hidden="true" />

            <FormField
              label="生效开始时间"
              htmlFor="floor-start-at"
              error={errors.startAt}
              hint="留空表示立即生效"
            >
              <Input
                id="floor-start-at"
                type="datetime-local"
                value={form.startAt}
                invalid={Boolean(errors.startAt)}
                onChange={(event) => {
                  update('startAt', event.target.value);
                  clearError('startAt');
                  clearError('endAt');
                }}
              />
            </FormField>
            <FormField
              label="生效结束时间"
              htmlFor="floor-end-at"
              error={errors.endAt}
              hint="留空表示长期有效"
            >
              <Input
                id="floor-end-at"
                type="datetime-local"
                value={form.endAt}
                invalid={Boolean(errors.endAt)}
                onChange={(event) => {
                  update('endAt', event.target.value);
                  clearError('endAt');
                }}
              />
            </FormField>
          </div>
        </FormSection>

        <FormSection
          title="楼层配置（configJson）"
          description={floorTypeHint}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-700">
                配置内容 <span className="text-danger-500">*</span>
                <span className="ml-1.5 font-normal text-ink-400">
                  必须为 JSON 对象，前台首页按此配置渲染
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="sparkles" size={13} />}
                  onClick={handleFillExample}
                >
                  填入示例
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  leftIcon={<Icon name="file-check" size={13} />}
                  onClick={handleFormatConfig}
                >
                  校验并格式化
                </Button>
              </div>
            </div>
            <Textarea
              id="floor-config-json"
              rows={12}
              value={form.configJson}
              invalid={Boolean(errors.configJson)}
              spellCheck={false}
              className="font-mono text-xs leading-5"
              placeholder={FLOOR_CONFIG_EXAMPLES[Number(form.type)]}
              onChange={(event) => {
                update('configJson', event.target.value);
                clearError('configJson');
                setConfigNotice(null);
              }}
            />
            {errors.configJson ? (
              <p role="alert" className="text-xs leading-4 text-danger-600">
                {errors.configJson}
              </p>
            ) : configNotice ? (
              <p className="flex items-center gap-1 text-xs leading-4 text-success-700">
                <Icon name="check-circle" size={13} />
                {configNotice}
              </p>
            ) : null}
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}

export default FloorFormModal;
