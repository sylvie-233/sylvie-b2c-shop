import { useState } from 'react';
import {
  Button,
  FormField,
  Modal,
  Radio,
  StatusBadge,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { getErrorMessage } from '@/lib/api';
import { channelLabel, channelTone } from '../financeMeta';
import type { DiffDto } from '../types';
import { handleDiff } from './api';
import { DIFF_STATUS, diffTypeLabel, diffTypeTone } from './constants';

const REMARK_MAX_LENGTH = 255;

export interface DiffHandleModalProps {
  diff: DiffDto;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

/** 处理对账差异弹窗：选择已处理/已忽略并填写处理备注（必填）。 */
export function DiffHandleModal({ diff, onClose, onSuccess }: DiffHandleModalProps) {
  const toast = useToast();
  const [resultStatus, setResultStatus] = useState<'1' | '2'>(
    diff.status === 2 ? '2' : '1',
  );
  const [remark, setRemark] = useState(diff.handleRemark ?? '');
  const [remarkError, setRemarkError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    const trimmed = remark.trim();
    if (!trimmed) {
      setRemarkError('请填写处理备注');
      return;
    }
    if (trimmed.length > REMARK_MAX_LENGTH) {
      setRemarkError(`处理备注不能超过 ${REMARK_MAX_LENGTH} 字`);
      return;
    }

    const statusValue: 1 | 2 = resultStatus === '2' ? 2 : 1;
    setSubmitting(true);
    try {
      const updated = await handleDiff(diff.id, statusValue, trimmed);
      toast.success(
        updated.status === 2 ? '对账差异已标记为已忽略' : '对账差异已标记为已处理',
      );
      await onSuccess();
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, '处理对账差异失败，请稍后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const infoItems = [
    {
      label: '渠道',
      value: (
        <Tag tone={channelTone(diff.channel)} variant="soft" size="sm">
          {channelLabel(diff.channel)}
        </Tag>
      ),
    },
    {
      label: '当前状态',
      value: <StatusBadge map={DIFF_STATUS} value={diff.status} size="sm" />,
    },
    {
      label: '渠道交易号',
      value: diff.channelTradeNo ? (
        <span className="font-mono text-xs break-all text-ink-800">{diff.channelTradeNo}</span>
      ) : (
        '—'
      ),
    },
    {
      label: '支付单号',
      value: diff.paymentNo ? (
        <span className="font-mono text-xs break-all text-ink-800">{diff.paymentNo}</span>
      ) : (
        '—'
      ),
    },
    {
      label: '系统金额',
      value: <span className="tabular-nums">{formatMoney(diff.systemAmount)}</span>,
    },
    {
      label: '渠道金额',
      value: <span className="tabular-nums">{formatMoney(diff.channelAmount)}</span>,
    },
  ];

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      title="处理对账差异"
      description={`账单 #${diff.billId} · ${diffTypeLabel(diff.diffType, diff.diffTypeText)}`}
      size="md"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button type="submit" form="diff-handle-form" size="md" loading={submitting}>
            确认提交
          </Button>
        </>
      }
    >
      <form
        id="diff-handle-form"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
        className="space-y-4"
      >
        <div className="rounded-xl border border-ink-100 bg-ink-50/60 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Tag tone={diffTypeTone(diff.diffType)} variant="soft" size="sm">
              {diffTypeLabel(diff.diffType, diff.diffTypeText)}
            </Tag>
            <span className="text-xs text-ink-500">差异 ID #{diff.id}</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {infoItems.map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-xs text-ink-500">{item.label}</dt>
                <dd className="mt-0.5 text-ink-900">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <FormField label="处理结果" required htmlFor="diff-handle-status">
          <div
            id="diff-handle-status"
            role="radiogroup"
            aria-label="处理结果"
            className="flex flex-wrap gap-x-6 gap-y-2 pt-1"
          >
            <Radio
              name="diff-handle-result"
              value="1"
              checked={resultStatus === '1'}
              disabled={submitting}
              onChange={() => setResultStatus('1')}
              label="已处理"
              description="已核实并完成调账或线下处理"
            />
            <Radio
              name="diff-handle-result"
              value="2"
              checked={resultStatus === '2'}
              disabled={submitting}
              onChange={() => setResultStatus('2')}
              label="已忽略"
              description="确认无需处理，仅留档记录"
            />
          </div>
        </FormField>

        <FormField
          label="处理备注"
          required
          htmlFor="diff-handle-remark"
          error={remarkError}
          hint={`最多 ${REMARK_MAX_LENGTH} 字，将记录到差异处理信息中`}
        >
          <Textarea
            id="diff-handle-remark"
            rows={4}
            maxLength={REMARK_MAX_LENGTH}
            value={remark}
            invalid={Boolean(remarkError)}
            disabled={submitting}
            placeholder="请填写处理说明，例如：已联系渠道核对，确认补单处理"
            onChange={(event) => {
              setRemark(event.target.value);
              if (remarkError) setRemarkError(undefined);
            }}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export default DiffHandleModal;
