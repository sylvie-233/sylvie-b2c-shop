import { useNavigate } from 'react-router';
import {
  Button,
  Checkbox,
  Empty,
  Icon,
  Input,
  Radio,
  Skeleton,
  Tag,
} from '@sylvie/ui';
import { useAdminPerm } from '@/lib/permissions';
import {
  ATTRIBUTE_INPUT_TYPE_LABEL,
  ATTRIBUTE_INPUT_TYPE_TONE,
  type CategoryAttributeDto,
} from './catalog';

export interface ProductAttributesEditorProps {
  categorySelected: boolean;
  attributes: CategoryAttributeDto[] | undefined;
  loading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  retrying?: boolean;
  values: Record<number, string[]>;
  onChange: (attributeId: number, values: string[]) => void;
}

function AttributesSkeleton() {
  return (
    <div className="divide-y divide-ink-100">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-5 w-16" radius="lg" />
            <Skeleton className="h-5 w-20" radius="lg" />
            <Skeleton className="h-5 w-16" radius="lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * 商品属性编辑区：按类目属性定义渲染单选（Radio）、多选（Checkbox）或自由输入（Input）。
 * 输出由父表单统一汇总为 [{ attributeId, value }]。
 */
export function ProductAttributesEditor({
  categorySelected,
  attributes,
  loading,
  errorMessage,
  onRetry,
  retrying = false,
  values,
  onChange,
}: ProductAttributesEditorProps) {
  const navigate = useNavigate();
  const { hasPerm } = useAdminPerm();

  if (!categorySelected) {
    return (
      <Empty
        size="sm"
        icon="sliders"
        title="请先选择商品类目"
        description="选择三级类目后将自动加载该类目的属性定义，用于参数展示与前台筛选"
      />
    );
  }

  if (loading) {
    return <AttributesSkeleton />;
  }

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon name="alert-circle" size={16} className="shrink-0" />
          <span className="break-words">属性加载失败：{errorMessage}</span>
        </span>
        <Button variant="outline" size="sm" loading={retrying} onClick={onRetry}>
          重试
        </Button>
      </div>
    );
  }

  if (!attributes || attributes.length === 0) {
    return (
      <Empty
        size="sm"
        icon="sliders"
        title="该类目暂未配置属性"
        description="可在属性管理中为该类目添加属性，编辑商品时即可填写参数值"
        action={
          hasPerm('attribute:view') ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="sliders" size={14} />}
              onClick={() => navigate('/products/attributes')}
            >
              前往属性管理
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="divide-y divide-ink-100">
      {attributes.map((attr) => {
        const current = values[attr.id] ?? [];
        const definedOptions = attr.values.map((item) => item.value);
        const historicalOptions = current.filter((value) => !definedOptions.includes(value));
        const allOptions = [...definedOptions, ...historicalOptions];
        const metaText = [
          ATTRIBUTE_INPUT_TYPE_LABEL[attr.inputType] ?? '未知方式',
          attr.isFilter ? '可筛选' : null,
          attr.isParam ? '参数展示' : null,
          attr.status === 1 ? '已停用' : null,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <div
            key={attr.id}
            className="grid grid-cols-1 gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium text-ink-800">{attr.name}</span>
                <Tag
                  tone={ATTRIBUTE_INPUT_TYPE_TONE[attr.inputType] ?? 'neutral'}
                  size="sm"
                >
                  {ATTRIBUTE_INPUT_TYPE_LABEL[attr.inputType] ?? '未知'}
                </Tag>
                {attr.status === 1 ? (
                  <Tag tone="neutral" variant="outline" size="sm">
                    停用
                  </Tag>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] leading-4 text-ink-400">{metaText}</p>
            </div>

            <div className="min-w-0 pt-0.5">
              {attr.inputType === 0 ? (
                <div
                  role="radiogroup"
                  aria-label={attr.name}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2"
                >
                  <Radio
                    name={`product-attr-${attr.id}`}
                    value=""
                    checked={current.length === 0}
                    onChange={() => onChange(attr.id, [])}
                    label={<span className="text-ink-500">不设置</span>}
                  />
                  {allOptions.map((option) => {
                    const isHistorical = historicalOptions.includes(option);
                    return (
                      <Radio
                        key={option}
                        name={`product-attr-${attr.id}`}
                        value={option}
                        checked={current[0] === option}
                        onChange={() => onChange(attr.id, [option])}
                        label={
                          isHistorical ? (
                            <span>
                              {option}
                              <span className="ml-1 text-[11px] text-ink-400">（历史值）</span>
                            </span>
                          ) : (
                            option
                          )
                        }
                      />
                    );
                  })}
                </div>
              ) : null}

              {attr.inputType === 1 ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {allOptions.map((option) => {
                    const checked = current.includes(option);
                    const isHistorical = historicalOptions.includes(option);
                    return (
                      <Checkbox
                        key={option}
                        checked={checked}
                        onChange={() =>
                          onChange(
                            attr.id,
                            checked
                              ? current.filter((value) => value !== option)
                              : [...current, option],
                          )
                        }
                        label={
                          isHistorical ? (
                            <span>
                              {option}
                              <span className="ml-1 text-[11px] text-ink-400">（历史值）</span>
                            </span>
                          ) : (
                            option
                          )
                        }
                      />
                    );
                  })}
                </div>
              ) : null}

              {attr.inputType === 2 ? (
                <Input
                  value={current[0] ?? ''}
                  maxLength={255}
                  placeholder={`请输入${attr.name}`}
                  aria-label={attr.name}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChange(attr.id, value ? [value] : []);
                  }}
                />
              ) : null}

              {attr.inputType !== 2 && allOptions.length === 0 ? (
                <p className="mt-1.5 text-xs text-ink-400">
                  该属性未配置可选值，请先在属性管理中补充可选值
                </p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ProductAttributesEditor;
