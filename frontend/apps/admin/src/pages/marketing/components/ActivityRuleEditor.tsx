import { useEffect, useRef, useState } from 'react';
import { Button, Icon, Input, Textarea } from '@sylvie/ui';

interface LadderRow {
  id: string;
  threshold: string;
  discount: string;
}

let ladderRowSequence = 0;
function nextRowId(): string {
  ladderRowSequence += 1;
  return `ladder-row-${Date.now()}-${ladderRowSequence}`;
}

const THRESHOLD_DISCOUNT_EXAMPLE = '[{"threshold":300,"discount":40},{"threshold":600,"discount":100}]';
const GIFT_EXAMPLE =
  '[{"threshold":300,"gift":"定制帆布袋","quantity":1},{"threshold":600,"gift":"品牌保温杯","quantity":1}]';
const LADDER_SYNC_WARNING =
  '当前 JSON 不是满减阶梯数组（应为 [{ "threshold": 满额, "discount": 减额 }]），阶梯编辑器已暂停同步，请修正下方 JSON 或填入示例。';

function parseLadder(json: string): LadderRow[] | null {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return null;
    const rows: LadderRow[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const record = entry as Record<string, unknown>;
      const threshold = record.threshold;
      const discount = record.discount;
      if (typeof threshold !== 'number' && typeof threshold !== 'string') return null;
      if (typeof discount !== 'number' && typeof discount !== 'string') return null;
      rows.push({ id: nextRowId(), threshold: String(threshold), discount: String(discount) });
    }
    return rows;
  } catch {
    return null;
  }
}

function toRuleNumber(raw: string): number | string {
  const trimmed = raw.trim();
  if (trimmed === '') return 0;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

function serializeLadder(rows: LadderRow[]): string {
  return JSON.stringify(
    rows.map((row) => ({
      threshold: toRuleNumber(row.threshold),
      discount: toRuleNumber(row.discount),
    })),
  );
}

export interface ActivityRuleEditorProps {
  type: 1 | 2;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/**
 * 活动规则编辑器：
 * - 满减（type=1）：阶梯编辑器（满 X 减 Y）+ JSON 文本框双向同步
 * - 满赠（type=2）：JSON 文本框 + 示例
 */
export function ActivityRuleEditor({ type, value, onChange, error }: ActivityRuleEditorProps) {
  const [rows, setRows] = useState<LadderRow[]>(() => {
    if (type !== 1 || !value.trim()) return [];
    return parseLadder(value) ?? [];
  });
  const [syncWarning, setSyncWarning] = useState<string | null>(() => {
    if (type !== 1 || !value.trim()) return null;
    return parseLadder(value) === null ? LADDER_SYNC_WARNING : null;
  });
  const lastEmittedRef = useRef(value);

  // 外部 value 变化（例如切换活动类型/重新填充）时同步阶梯编辑器
  useEffect(() => {
    if (type !== 1) return;
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    if (!value.trim()) {
      setRows([]);
      setSyncWarning(null);
      return;
    }
    const parsed = parseLadder(value);
    if (parsed) {
      setRows(parsed);
      setSyncWarning(null);
    } else {
      setSyncWarning(LADDER_SYNC_WARNING);
    }
  }, [value, type]);

  const handleTextareaChange = (text: string) => {
    lastEmittedRef.current = text;
    onChange(text);
    if (type !== 1) return;
    if (!text.trim()) {
      setRows([]);
      setSyncWarning(null);
      return;
    }
    const parsed = parseLadder(text);
    if (parsed) {
      setRows(parsed);
      setSyncWarning(null);
    } else {
      setSyncWarning(LADDER_SYNC_WARNING);
    }
  };

  const updateRows = (next: LadderRow[]) => {
    setRows(next);
    const nextJson = serializeLadder(next);
    lastEmittedRef.current = nextJson;
    onChange(nextJson);
    setSyncWarning(null);
  };

  const addRow = () => {
    updateRows([...rows, { id: nextRowId(), threshold: '', discount: '' }]);
  };

  const updateRow = (id: string, patch: Partial<LadderRow>) => {
    updateRows(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeRow = (id: string) => {
    updateRows(rows.filter((row) => row.id !== id));
  };

  const applyExample = () => {
    const example = type === 1 ? THRESHOLD_DISCOUNT_EXAMPLE : GIFT_EXAMPLE;
    lastEmittedRef.current = example;
    onChange(example);
    if (type === 1) {
      setRows(parseLadder(example) ?? []);
      setSyncWarning(null);
    }
  };

  if (type === 2) {
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs leading-5 text-ink-500">
            满赠规则须为合法 JSON 数组或对象，可自定义满额门槛与赠品说明（如{' '}
            <code className="rounded bg-ink-100 px-1 font-mono text-[11px] text-ink-700">
              {'[{"threshold":300,"gift":"定制帆布袋","quantity":1}]'}
            </code>
            ）。
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<Icon name="sparkles" size={13} />}
            onClick={applyExample}
          >
            填入示例
          </Button>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="activity-rule-json" className="text-xs font-medium text-ink-700">
            满赠规则 JSON <span className="text-danger-500">*</span>
          </label>
          <Textarea
            id="activity-rule-json"
            rows={6}
            value={value}
            invalid={Boolean(error)}
            placeholder={GIFT_EXAMPLE}
            className="font-mono text-xs leading-5"
            onChange={(event) => handleTextareaChange(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="text-xs leading-4 text-danger-600">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const ladderDisabled = Boolean(syncWarning);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs leading-5 text-ink-500">
          阶梯编辑器：每档设置「满 X 元减 Y 元」，与下方 JSON 双向同步；下单时按满足的最高档位优惠。
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          leftIcon={<Icon name="sparkles" size={13} />}
          onClick={applyExample}
        >
          填入示例
        </Button>
      </div>

      {syncWarning ? (
        <div
          role="status"
          className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs leading-5 text-warning-700"
        >
          {syncWarning}
        </div>
      ) : null}

      <div className="space-y-2 rounded-xl border border-ink-200 bg-surface p-3">
        {rows.length === 0 ? (
          <p className="py-1.5 text-center text-xs text-ink-500">
            暂未配置满减阶梯，点击下方「添加一档」开始配置
          </p>
        ) : (
          rows.map((row, index) => (
            <div key={row.id} className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-14 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-xs font-medium text-ink-600">
                第 {index + 1} 档
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-500">满</span>
                <div className="w-24 shrink-0">
                  <Input
                    size="sm"
                    value={row.threshold}
                    disabled={ladderDisabled}
                    inputMode="decimal"
                    placeholder="300"
                    aria-label={`第 ${index + 1} 档满额`}
                    onChange={(event) => updateRow(row.id, { threshold: event.target.value })}
                  />
                </div>
                <span className="text-xs text-ink-500">减</span>
                <div className="w-24 shrink-0">
                  <Input
                    size="sm"
                    value={row.discount}
                    disabled={ladderDisabled}
                    inputMode="decimal"
                    placeholder="40"
                    aria-label={`第 ${index + 1} 档减额`}
                    onChange={(event) => updateRow(row.id, { discount: event.target.value })}
                  />
                </div>
                <span className="text-xs text-ink-500">元</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger-600 hover:bg-danger-50"
                disabled={ladderDisabled}
                leftIcon={<Icon name="trash" size={13} />}
                onClick={() => removeRow(row.id)}
              >
                删除
              </Button>
            </div>
          ))
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={ladderDisabled}
          leftIcon={<Icon name="plus" size={14} />}
          onClick={addRow}
        >
          添加一档
        </Button>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="activity-rule-json" className="text-xs font-medium text-ink-700">
          满减规则 JSON（数组，每项含 threshold / discount）{' '}
          <span className="text-danger-500">*</span>
        </label>
        <Textarea
          id="activity-rule-json"
          rows={4}
          value={value}
          invalid={Boolean(error)}
          placeholder={THRESHOLD_DISCOUNT_EXAMPLE}
          className="font-mono text-xs leading-5"
          onChange={(event) => handleTextareaChange(event.target.value)}
        />
        <p className="text-[11px] leading-4 text-ink-400">
          示例：{THRESHOLD_DISCOUNT_EXAMPLE}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-xs leading-4 text-danger-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default ActivityRuleEditor;
