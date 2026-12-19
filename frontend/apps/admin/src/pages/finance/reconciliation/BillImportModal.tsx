import { useMemo, useState, type ChangeEvent } from 'react';
import {
  Button,
  DataTable,
  FormField,
  Icon,
  Input,
  Modal,
  Select,
  StatusBadge,
  Tag,
  Textarea,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatMoney } from '@sylvie/shared';
import { getErrorMessage } from '@/lib/api';
import { IMPORT_CHANNEL_OPTIONS, channelLabel, shanghaiDateValue } from '../financeMeta';
import type { BillImportRequest, BillImportResult, DiffDto } from '../types';
import { importBill } from './api';
import { BILL_STATUS, DIFF_STATUS, diffTypeLabel, diffTypeTone } from './constants';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_DATA_ROWS = 5000;
const MAX_PREVIEW_LINES = 5001;
const PREVIEW_LIMIT = 20;

export interface BillImportModalProps {
  open: boolean;
  onClose: () => void;
  /** 导入成功后回调（用于失效对账单/差异列表缓存） */
  onImported?: (result: BillImportResult) => void;
  /** 导入结果中的「查看差异处理」入口 */
  onViewDiffs?: (billId: number) => void;
}

interface ImportFormErrors {
  channel?: string;
  billDate?: string;
  content?: string;
}

const previewColumns: DataTableColumn<DiffDto>[] = [
  {
    key: 'diffType',
    title: '差异类型',
    render: (row) => (
      <Tag tone={diffTypeTone(row.diffType)} variant="soft" size="sm">
        {diffTypeLabel(row.diffType, row.diffTypeText)}
      </Tag>
    ),
  },
  {
    key: 'channelTradeNo',
    title: '渠道交易号',
    render: (row) =>
      row.channelTradeNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-700">
          {row.channelTradeNo}
        </span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'paymentNo',
    title: '支付单号',
    render: (row) =>
      row.paymentNo ? (
        <span className="font-mono text-xs whitespace-nowrap text-ink-700">{row.paymentNo}</span>
      ) : (
        <span className="text-ink-400">—</span>
      ),
  },
  {
    key: 'systemAmount',
    title: '系统金额',
    align: 'right',
    render: (row) => <span className="whitespace-nowrap tabular-nums">{formatMoney(row.systemAmount)}</span>,
  },
  {
    key: 'channelAmount',
    title: '渠道金额',
    align: 'right',
    render: (row) => (
      <span className="whitespace-nowrap tabular-nums">{formatMoney(row.channelAmount)}</span>
    ),
  },
  {
    key: 'status',
    title: '状态',
    render: (row) => <StatusBadge map={DIFF_STATUS} value={row.status} size="sm" />,
  },
];

function ResultSummary({ result }: { result: BillImportResult }) {
  const { bill } = result;
  return (
    <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-900">对账单 {bill.billNo}</p>
          <p className="mt-0.5 text-xs text-ink-500">
            {channelLabel(bill.channel)} · 账单日期 {bill.billDate}
          </p>
        </div>
        <StatusBadge map={BILL_STATUS} value={bill.status} size="sm" />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-ink-500">总笔数</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink-900 tabular-nums">
            {bill.totalCount.toLocaleString('zh-CN')}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">总金额</dt>
          <dd className="mt-0.5 text-base font-semibold text-ink-900 tabular-nums">
            {formatMoney(bill.totalAmount)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">匹配笔数</dt>
          <dd className="mt-0.5 text-base font-semibold text-success-700 tabular-nums">
            {bill.matchedCount.toLocaleString('zh-CN')}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">差异笔数</dt>
          <dd
            className={
              bill.diffCount > 0
                ? 'mt-0.5 text-base font-semibold text-danger-600 tabular-nums'
                : 'mt-0.5 text-base font-semibold text-ink-900 tabular-nums'
            }
          >
            {bill.diffCount.toLocaleString('zh-CN')}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** 导入对账单弹窗：支持选择 CSV 文件读取文本或直接粘贴，成功后展示对账单摘要与差异预览。 */
export function BillImportModal({
  open,
  onClose,
  onImported,
  onViewDiffs,
}: BillImportModalProps) {
  const toast = useToast();
  const [channel, setChannel] = useState('');
  const [billDate, setBillDate] = useState(() => shanghaiDateValue(0));
  const [fileName, setFileName] = useState('');
  const [content, setContent] = useState('');
  const [errors, setErrors] = useState<ImportFormErrors>({});
  const [readingFile, setReadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BillImportResult | null>(null);

  const lineCount = useMemo(
    () => content.split(/\r?\n/).filter((line) => line.trim().length > 0).length,
    [content],
  );

  const resetForm = () => {
    setChannel('');
    setBillDate(shanghaiDateValue(0));
    setFileName('');
    setContent('');
    setErrors({});
    setResult(null);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('CSV 文件不能超过 5MB');
      input.value = '';
      return;
    }
    setReadingFile(true);
    try {
      const text = await file.text();
      setContent(text.replace(/^\uFEFF/, ''));
      setFileName(file.name);
      setErrors((prev) => ({ ...prev, content: undefined }));
      setResult(null);
      toast.info(`已读取文件 ${file.name}`);
    } catch {
      toast.error('读取文件失败，请确认文件为 UTF-8 编码的 CSV，或直接粘贴文本');
    } finally {
      setReadingFile(false);
      input.value = '';
    }
  };

  const validate = (): boolean => {
    const next: ImportFormErrors = {};
    if (channel !== '1' && channel !== '2') {
      next.channel = '请选择对账渠道';
    }
    const dateText = billDate.trim();
    if (!dateText) {
      next.billDate = '请选择账单日期';
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
      next.billDate = '账单日期格式应为 yyyy-MM-dd';
    }
    const text = content.replace(/^\uFEFF/, '').trim();
    if (!text) {
      next.content = '请上传 CSV 文件或粘贴对账单文本';
    } else if (lineCount > MAX_PREVIEW_LINES) {
      next.content = `账单明细不能超过 ${MAX_DATA_ROWS} 行`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (submitting || readingFile) return;
    if (!validate()) return;

    const payload: BillImportRequest = {
      channel: channel === '2' ? 2 : 1,
      billDate: billDate.trim(),
      content: content.replace(/^\uFEFF/, '').trim(),
    };
    const trimmedName = fileName.trim();
    if (trimmedName) payload.fileName = trimmedName;

    setSubmitting(true);
    try {
      const imported = await importBill(payload);
      setResult(imported);
      onImported?.(imported);
      toast.success(
        `对账单导入成功：匹配 ${imported.bill.matchedCount} 笔，差异 ${imported.bill.diffCount} 笔`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, '导入对账单失败，请检查文件格式后重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const previewDiffs = result ? result.diffs.slice(0, PREVIEW_LIMIT) : [];
  const footer = result ? (
    <>
      <Button variant="outline" size="md" onClick={resetForm}>
        再导入一份
      </Button>
      {onViewDiffs && result.bill.diffCount > 0 ? (
        <Button
          variant="outline"
          size="md"
          rightIcon={<Icon name="arrow-right" size={15} />}
          onClick={() => onViewDiffs(result.bill.id)}
        >
          查看差异处理
        </Button>
      ) : null}
      <Button size="md" onClick={onClose}>
        完成
      </Button>
    </>
  ) : (
    <>
      <Button variant="outline" size="md" onClick={handleClose} disabled={submitting}>
        取消
      </Button>
      <Button
        type="submit"
        form="bill-import-form"
        size="md"
        loading={submitting}
        disabled={readingFile}
        leftIcon={<Icon name="upload" size={15} />}
      >
        开始导入
      </Button>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={result ? '对账单导入结果' : '导入对账单'}
      description={
        result
          ? '已与系统支付/退款流水完成比对，可在差异处理中继续跟进'
          : '上传或粘贴渠道对账单 CSV，系统将与支付/退款流水比对并生成差异'
      }
      size="lg"
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      footer={footer}
    >
      {result ? (
        <div className="space-y-5">
          <ResultSummary result={result} />

          {result.diffs.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700">
              <Icon name="check-circle" size={16} className="shrink-0" />
              <span>未发现对账差异，账单流水与系统支付/退款流水完全一致。</span>
            </div>
          ) : (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-900">本次产生的差异</h3>
                <span className="text-xs text-ink-500">
                  共 {result.diffs.length} 条
                  {result.diffs.length > PREVIEW_LIMIT
                    ? `，展示前 ${PREVIEW_LIMIT} 条`
                    : ''}
                </span>
              </div>
              <DataTable
                columns={previewColumns}
                data={previewDiffs}
                rowKey="id"
                minWidth={680}
                showColumnSettings={false}
                skeletonRows={3}
                empty={
                  <div className="py-6 text-center text-sm text-ink-500">暂无差异明细</div>
                }
              />
              {result.diffs.length > PREVIEW_LIMIT ? (
                <p className="mt-2 text-xs text-ink-500">
                  其余 {result.diffs.length - PREVIEW_LIMIT} 条差异请前往「差异处理」页查看与处理。
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : (
        <form
          id="bill-import-form"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSubmit();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="对账渠道" required htmlFor="bill-import-channel" error={errors.channel}>
              <Select
                id="bill-import-channel"
                value={channel}
                options={IMPORT_CHANNEL_OPTIONS}
                invalid={Boolean(errors.channel)}
                disabled={submitting}
                onChange={(event) => {
                  setChannel(event.target.value);
                  setErrors((prev) => ({ ...prev, channel: undefined }));
                }}
              />
            </FormField>
            <FormField label="账单日期" required htmlFor="bill-import-date" error={errors.billDate}>
              <Input
                id="bill-import-date"
                type="date"
                value={billDate}
                invalid={Boolean(errors.billDate)}
                disabled={submitting}
                onChange={(event) => {
                  setBillDate(event.target.value);
                  setErrors((prev) => ({ ...prev, billDate: undefined }));
                }}
              />
            </FormField>
          </div>

          <FormField
            label="账单文件名"
            htmlFor="bill-import-filename"
            hint="可选；选择 CSV 文件后自动填充，留空时由后端按渠道与日期生成"
          >
            <Input
              id="bill-import-filename"
              value={fileName}
              maxLength={255}
              placeholder="例如 wechat_2026-12-19.csv"
              disabled={submitting}
              onChange={(event) => setFileName(event.target.value)}
            />
          </FormField>

          <FormField
            label="上传 CSV 文件"
            htmlFor="bill-import-file"
            hint="支持 UTF-8 编码的 CSV，文件大小不超过 5MB；读取后填入下方文本区，可继续编辑"
          >
            <div className="space-y-1.5">
              <input
                id="bill-import-file"
                type="file"
                accept=".csv,text/csv"
                disabled={submitting || readingFile}
                onChange={(event) => void handleFileChange(event)}
                className="block w-full cursor-pointer rounded-xl border border-ink-300 bg-surface text-sm text-ink-600 transition-colors file:mr-3 file:h-9 file:border-0 file:border-r file:border-ink-200 file:bg-ink-50 file:px-3 file:text-sm file:font-medium file:text-ink-700 hover:border-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500/25 disabled:cursor-not-allowed disabled:bg-ink-50"
              />
              {readingFile ? (
                <p className="text-xs text-ink-500" role="status">
                  正在读取文件…
                </p>
              ) : null}
            </div>
          </FormField>

          <FormField
            label="CSV 内容"
            required
            htmlFor="bill-import-content"
            error={errors.content}
            hint={`列格式：渠道交易号,支付单号,金额,类型(收款/退款),交易时间；已输入 ${lineCount} 行（上限 ${MAX_DATA_ROWS} 行）`}
          >
            <Textarea
              id="bill-import-content"
              rows={8}
              value={content}
              invalid={Boolean(errors.content)}
              disabled={submitting || readingFile}
              spellCheck={false}
              placeholder={
                '渠道交易号,支付单号,金额,类型(收款/退款),交易时间\n4200001234567890,PAY202612190001,199.00,收款,2026-12-19 10:30:00'
              }
              onChange={(event) => {
                setContent(event.target.value);
                setErrors((prev) => ({ ...prev, content: undefined }));
              }}
              className="font-mono text-xs"
            />
          </FormField>
        </form>
      )}
    </Modal>
  );
}

export default BillImportModal;
