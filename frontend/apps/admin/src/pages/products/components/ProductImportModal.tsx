import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Button, Icon, Modal, Textarea, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { downloadWithAuth } from '@/lib/download';
import { PRODUCT_IMPORT_MAX_ROWS, type ImportResult } from './catalog';

export interface ProductImportModalProps {
  /** 导入成功至少一行后的回调（用于刷新列表） */
  onImported: () => void;
  onClose: () => void;
}

const TEMPLATE_PATH = '/api/admin/products/import-template';
const TEMPLATE_FILE_NAME = '商品导入模板.csv';
const MAX_FILE_MB = 5;

const COLUMN_HINT =
  '列顺序：商品标识, 商品名称, 副标题, 类目ID, 品牌ID, 主图, SKU编码, 规格值（格式 颜色:黑色|容量:256GB）, 售价, 划线价, 成本价, 重量(kg), 初始库存';

function countDataRows(text: string): number {
  const rows = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (rows.length === 0) return 0;
  if (rows[0]!.trim().startsWith('商品标识')) return rows.length - 1;
  return rows.length;
}

/** 读取上传文件文本：优先 UTF-8，含替换符时回退 GBK（兼容 Excel 另存为 CSV）。 */
async function readCsvFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buffer);
  if (text.includes('\uFFFD')) {
    try {
      const gbk = new TextDecoder('gbk').decode(buffer);
      if (!gbk.includes('\uFFFD')) text = gbk;
    } catch {
      // 浏览器不支持 GBK 解码时保留 UTF-8 结果
    }
  }
  return text;
}

/** 批量导入商品弹窗：支持下载模板、读取 CSV 文件或粘贴文本，展示成功/失败统计与错误行。 */
export function ProductImportModal({ onImported, onClose }: ProductImportModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const dataRowCount = useMemo(() => countDataRows(content), [content]);

  const handleClose = () => {
    if (importing) return;
    onClose();
  };

  const handleDownloadTemplate = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadWithAuth(TEMPLATE_PATH, TEMPLATE_FILE_NAME);
    } catch (err) {
      toast.error(getErrorMessage(err, '模板下载失败，请稍后重试'));
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      const message = `文件大小不能超过 ${MAX_FILE_MB}MB`;
      setError(message);
      toast.error(message);
      return;
    }
    setReading(true);
    setError(null);
    setResult(null);
    try {
      const text = await readCsvFile(file);
      setContent(text);
      setFileName(file.name);
      const rows = countDataRows(text);
      toast.info(`已读取「${file.name}」，识别到 ${rows} 行数据`);
    } catch (err) {
      const message = getErrorMessage(err, '读取文件失败，请重试');
      setError(message);
      toast.error(message);
    } finally {
      setReading(false);
    }
  };

  const resetForAnother = () => {
    setContent('');
    setFileName('');
    setError(null);
    setResult(null);
  };

  const handleImport = async () => {
    if (importing) return;
    if (!content.trim()) {
      const message = '请选择 CSV 文件或粘贴导入内容';
      setError(message);
      toast.error(message);
      return;
    }
    const rows = countDataRows(content);
    if (rows > PRODUCT_IMPORT_MAX_ROWS) {
      const message = `单次最多导入 ${PRODUCT_IMPORT_MAX_ROWS} 行数据（当前识别 ${rows} 行），请拆分后重试`;
      setError(message);
      toast.error(message);
      return;
    }

    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiCall<ImportResult>(
        adminClient.POST('/api/admin/products/import', { body: { content } }),
      );
      setResult(data);
      if (data.successRows > 0) onImported();
      if (data.failRows === 0 && data.successRows > 0) {
        toast.success(`导入成功，共 ${data.successRows} 行`);
      } else if (data.successRows > 0) {
        toast.warning(`导入完成：成功 ${data.successRows} 行，失败 ${data.failRows} 行`);
      } else {
        toast.error(`导入失败，共 ${data.failRows} 行未导入，请查看失败明细`);
      }
    } catch (err) {
      const message = getErrorMessage(err, '商品导入失败，请稍后重试');
      setError(message);
      toast.error(message);
    } finally {
      setImporting(false);
    }
  };

  const footer = result ? (
    <>
      <Button variant="outline" size="md" onClick={resetForAnother}>
        继续导入
      </Button>
      <Button size="md" onClick={handleClose}>
        完成
      </Button>
    </>
  ) : (
    <>
      <Button variant="outline" size="md" onClick={handleClose} disabled={importing || reading}>
        取消
      </Button>
      <Button
        size="md"
        leftIcon={<Icon name="upload" size={15} />}
        loading={importing}
        disabled={reading || downloading}
        onClick={() => void handleImport()}
      >
        开始导入
      </Button>
    </>
  );

  return (
    <Modal
      open
      onClose={handleClose}
      title="批量导入商品"
      description="支持下载模板填写后上传 CSV，或直接粘贴 CSV 文本；导入成功的商品默认为下架状态。"
      size="lg"
      closeOnOverlayClick={!importing}
      closeOnEscape={!importing}
      footer={footer}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-ink-200 bg-ink-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="download" size={14} />}
                loading={downloading}
                onClick={() => void handleDownloadTemplate()}
              >
                下载模板
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Icon name="upload" size={14} />}
                loading={reading}
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
              >
                选择 CSV 文件
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                tabIndex={-1}
                aria-label="选择商品导入 CSV 文件"
                className="sr-only"
                onChange={(event) => void handleFileChange(event)}
              />
            </div>
            <span className="text-xs text-ink-500">
              {fileName ? `已选择：${fileName}` : '支持 UTF-8 / GBK 编码 CSV'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-ink-500">{COLUMN_HINT}</p>
          <p className="mt-1 text-xs leading-5 text-ink-500">
            同一商品标识的多行将合并为同一商品下的多个 SKU；单次最多 {PRODUCT_IMPORT_MAX_ROWS} 行数据，文件不超过{' '}
            {MAX_FILE_MB}MB。
          </p>
        </div>

        {!result ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="product-import-content" className="text-sm font-medium text-ink-800">
                  CSV 内容
                </label>
                <span className="text-xs text-ink-500">
                  已识别 {dataRowCount} 行数据
                  {dataRowCount > PRODUCT_IMPORT_MAX_ROWS
                    ? `（超过上限 ${PRODUCT_IMPORT_MAX_ROWS} 行）`
                    : ''}
                </span>
              </div>
              <Textarea
                id="product-import-content"
                rows={9}
                value={content}
                readOnly={importing}
                placeholder="可直接粘贴 CSV 文本（含表头或不含表头均可），也可点击上方「选择 CSV 文件」自动读取。"
                className="font-mono text-xs leading-5"
                onChange={(event) => {
                  setContent(event.target.value);
                  setFileName('');
                  if (error) setError(null);
                }}
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700"
              >
                <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
                <span className="break-words">{error}</span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-ink-200 bg-surface px-3 py-2.5 text-center">
                <p className="text-xs text-ink-500">总数据行</p>
                <p className="mt-1 text-xl font-semibold text-ink-900 tabular-nums">
                  {result.totalRows}
                </p>
              </div>
              <div className="rounded-xl border border-success-200 bg-success-50 px-3 py-2.5 text-center">
                <p className="text-xs text-success-700">成功导入</p>
                <p className="mt-1 text-xl font-semibold text-success-700 tabular-nums">
                  {result.successRows}
                </p>
              </div>
              <div
                className={
                  result.failRows > 0
                    ? 'rounded-xl border border-danger-200 bg-danger-50 px-3 py-2.5 text-center'
                    : 'rounded-xl border border-ink-200 bg-surface px-3 py-2.5 text-center'
                }
              >
                <p className={result.failRows > 0 ? 'text-xs text-danger-700' : 'text-xs text-ink-500'}>
                  失败行数
                </p>
                <p
                  className={
                    result.failRows > 0
                      ? 'mt-1 text-xl font-semibold text-danger-700 tabular-nums'
                      : 'mt-1 text-xl font-semibold text-ink-900 tabular-nums'
                  }
                >
                  {result.failRows}
                </p>
              </div>
            </div>

            {result.failRows === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-success-200 bg-success-50 px-3.5 py-2.5 text-sm text-success-700">
                <Icon name="check-circle" size={16} className="shrink-0" />
                全部数据行导入成功，商品已创建为下架状态，可在列表中编辑并上架。
              </div>
            ) : (
              <div>
                <p className="mb-2 text-sm font-medium text-ink-800">
                  失败明细
                  {result.successRows > 0
                    ? `（成功 ${result.successRows} 行已入库，仅展示失败 ${result.errors.length} 条）`
                    : `（共 ${result.errors.length} 条）`}
                </p>
                {result.errors.length === 0 ? (
                  <p className="rounded-xl border border-ink-200 bg-ink-50 px-3 py-2 text-sm text-ink-500">
                    未返回具体失败行，请检查导入内容格式后重试。
                  </p>
                ) : (
                  <div className="max-h-60 overflow-auto rounded-xl border border-ink-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-ink-50 text-ink-500">
                        <tr>
                          <th scope="col" className="w-16 border-b border-ink-200 px-3 py-2 font-medium">
                            行号
                          </th>
                          <th scope="col" className="w-40 border-b border-ink-200 px-3 py-2 font-medium">
                            SKU 编码
                          </th>
                          <th scope="col" className="border-b border-ink-200 px-3 py-2 font-medium">
                            失败原因
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.errors.map((item, index) => (
                          <tr
                            key={`${item.row}-${item.skuCode}-${index}`}
                            className="border-b border-ink-100 last:border-0"
                          >
                            <td className="px-3 py-2 text-ink-600 tabular-nums">{item.row}</td>
                            <td className="px-3 py-2 font-mono text-ink-700">
                              {item.skuCode || '—'}
                            </td>
                            <td className="px-3 py-2 text-danger-700">{item.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default ProductImportModal;
