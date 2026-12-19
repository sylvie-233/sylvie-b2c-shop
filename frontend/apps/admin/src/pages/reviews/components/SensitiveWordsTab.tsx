import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  SearchInput,
  StatusBadge,
  Textarea,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { downloadWithAuth } from '@/lib/download';
import { FilterBar } from '@/components/FilterBar';
import {
  WORD_STATUS,
  ReviewErrorCard,
  ReviewInlineError,
  formatReviewTime,
} from './review-shared';

type SensitiveWordDto = components['schemas']['SensitiveWordDto'];
type SensitiveWordImportResult = components['schemas']['SensitiveWordImportResult'];

const EMPTY_ROWS: SensitiveWordDto[] = [];
const PAGE_SIZE_OPTIONS = [20, 50, 100];

/* ---------------- 添加敏感词弹窗 ---------------- */

interface AddWordModalProps {
  onClose: () => void;
  onSaved: () => void;
}

function AddWordModal({ onClose, onSaved }: AddWordModalProps) {
  const toast = useToast();
  const [word, setWord] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (saving) return;
    setError(null);
    const trimmed = word.trim();
    if (!trimmed) {
      const message = '请输入敏感词';
      setError(message);
      toast.error(message);
      return;
    }
    if (trimmed.length > 64) {
      const message = '敏感词不能超过 64 个字符';
      setError(message);
      toast.error(message);
      return;
    }
    setSaving(true);
    try {
      const saved = await apiCall(
        adminClient.POST('/api/admin/sensitive-words', { body: { word: trimmed, status: 0 } }),
      );
      toast.success(`敏感词「${saved.word}」已添加`);
      onSaved();
    } catch (err) {
      const message = getErrorMessage(err, '添加敏感词失败，请稍后重试');
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title="添加敏感词"
      description="新增敏感词默认启用；命中后会员发布的评价、提问与回答将进入待审核状态"
      size="md"
      closeOnOverlayClick={!saving}
      closeOnEscape={!saving}
      footer={
        <>
          <Button variant="outline" size="md" disabled={saving} onClick={onClose}>
            取消
          </Button>
          <Button type="submit" form="sensitive-word-add-form" size="md" loading={saving}>
            保存
          </Button>
        </>
      }
    >
      <form
        id="sensitive-word-add-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <FormField
          label="敏感词"
          required
          htmlFor="sensitive-word-input"
          error={error ?? undefined}
          hint="1–64 个字符；已存在的敏感词会提示冲突"
        >
          <Input
            id="sensitive-word-input"
            value={word}
            maxLength={64}
            autoFocus
            placeholder="如：违禁词"
            disabled={saving}
            invalid={Boolean(error)}
            onChange={(event) => {
              setWord(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>
      </form>
    </Modal>
  );
}

/* ---------------- 批量导入敏感词弹窗 ---------------- */

interface ImportWordsModalProps {
  onClose: () => void;
  onImported: () => void;
}

function ImportWordsModal({ onClose, onImported }: ImportWordsModalProps) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SensitiveWordImportResult | null>(null);

  const words = useMemo(
    () =>
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    [text],
  );

  const handleClose = () => {
    if (importing) return;
    onClose();
  };

  const handleImport = async () => {
    if (importing) return;
    if (words.length === 0) {
      const message = '请输入至少一个敏感词（每行一个）';
      setError(message);
      toast.error(message);
      return;
    }
    setImporting(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiCall<SensitiveWordImportResult>(
        adminClient.POST('/api/admin/sensitive-words/import', { body: { words } }),
      );
      setResult(data);
      if (data.importedCount > 0) {
        onImported();
        toast.success(
          `成功导入 ${data.importedCount} 个敏感词${data.skippedCount > 0 ? `，跳过 ${data.skippedCount} 个` : ''}`,
        );
      } else {
        toast.warning(`未导入新敏感词，跳过 ${data.skippedCount} 个（重复或无效）`);
      }
    } catch (err) {
      const message = getErrorMessage(err, '批量导入敏感词失败，请稍后重试');
      setError(message);
      toast.error(message);
    } finally {
      setImporting(false);
    }
  };

  const resetForAnother = () => {
    setText('');
    setError(null);
    setResult(null);
  };

  return (
    <Modal
      open
      onClose={handleClose}
      title="批量导入敏感词"
      description="每行一个敏感词；重复词或长度超过 64 字的词会被自动跳过"
      size="lg"
      closeOnOverlayClick={!importing}
      closeOnEscape={!importing}
      footer={
        result ? (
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
            <Button
              variant="outline"
              size="md"
              disabled={importing}
              onClick={handleClose}
            >
              取消
            </Button>
            <Button
              size="md"
              leftIcon={<Icon name="upload" size={15} />}
              loading={importing}
              onClick={() => void handleImport()}
            >
              开始导入
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-center">
              <p className="text-xs text-success-700">成功导入</p>
              <p className="mt-1 text-2xl font-semibold text-success-700 tabular-nums">
                {result.importedCount}
              </p>
            </div>
            <div className="rounded-xl border border-ink-200 bg-surface px-4 py-3 text-center">
              <p className="text-xs text-ink-500">跳过（重复 / 无效）</p>
              <p className="mt-1 text-2xl font-semibold text-ink-900 tabular-nums">
                {result.skippedCount}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-info-200 bg-info-50 px-3.5 py-2.5 text-xs leading-5 text-info-700">
            <Icon name="info" size={15} className="mt-0.5 shrink-0" />
            <span>
              本次提交 {words.length} 行；导入成功的敏感词默认启用。重复词、空行及超过 64 字的词会计入跳过数量。
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="sensitive-words-import-input"
                className="text-sm font-medium text-ink-800"
              >
                敏感词列表
              </label>
              <span className="text-xs text-ink-500">已识别 {words.length} 个敏感词</span>
            </div>
            <Textarea
              id="sensitive-words-import-input"
              rows={10}
              value={text}
              readOnly={importing}
              placeholder={'每行一个敏感词\n例如：\n违禁词A\n违禁词B'}
              className="font-mono text-xs leading-6"
              onChange={(event) => {
                setText(event.target.value);
                if (error) setError(null);
              }}
            />
            <p className="mt-1.5 text-xs leading-4 text-ink-500">
              空行会被忽略；单次建议不超过 500 行，重复词不会重复入库。
            </p>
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
        </div>
      )}
    </Modal>
  );
}

/* ---------------- 敏感词库页签 ---------------- */

/** 敏感词库页签：关键词筛选、分页列表、添加、批量导入与删除。 */
export function SensitiveWordsTab() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('review:manage');

  const [draftKeyword, setDraftKeyword] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);

  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SensitiveWordDto | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const wordQuery = useQuery({
    queryKey: ['admin', 'sensitive-words', 'list', keyword, page, size],
    queryFn: () => {
      const query: { keyword?: string; page: number; size: number } = { page, size };
      if (keyword) query.keyword = keyword;
      return apiCall(adminClient.GET('/api/admin/sensitive-words', { params: { query } }));
    },
    retry: 1,
  });

  const data = wordQuery.data;
  const rows = data?.list ?? EMPTY_ROWS;
  const total = data?.total ?? 0;
  const filterActive = keyword !== '';

  useEffect(() => {
    if (!data) return;
    if (data.list.length === 0 && page > 1) {
      const maxPage = Math.max(1, Math.ceil(data.total / size));
      if (page > maxPage) setPage(maxPage);
    }
  }, [data, page, size]);

  const handleSearch = () => {
    const next = draftKeyword.trim();
    if (next.length > 64) {
      toast.error('关键词长度不能超过 64 个字符');
      return;
    }
    if (next === keyword) {
      if (page !== 1) setPage(1);
      else void wordQuery.refetch();
      return;
    }
    setDraftKeyword(next);
    setKeyword(next);
    setPage(1);
  };

  const handleReset = () => {
    setDraftKeyword('');
    if (keyword === '' && page === 1) {
      void wordQuery.refetch();
      return;
    }
    setKeyword('');
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await wordQuery.refetch();
    if (result.isSuccess) toast.success('敏感词列表已刷新');
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const resetToFirstPage = () => {
    setDraftKeyword('');
    setKeyword('');
    setPage(1);
    void queryClient.invalidateQueries({ queryKey: ['admin', 'sensitive-words'] });
  };

  const handleWordSaved = () => {
    setAddOpen(false);
    resetToFirstPage();
  };

  const handleWordsImported = () => {
    resetToFirstPage();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/sensitive-words/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success(`敏感词「${deleteTarget.word}」已删除`);
      if (rows.length <= 1 && page > 1) setPage(page - 1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'sensitive-words'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除敏感词失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const columns: DataTableColumn<SensitiveWordDto>[] = [
    {
      key: 'word',
      title: '敏感词',
      width: 320,
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium break-all text-ink-900">{row.word}</p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.id}</p>
        </div>
      ),
    },
    {
      key: 'status',
      title: '状态',
      width: 100,
      render: (row) => <StatusBadge map={WORD_STATUS} value={row.status} size="sm" />,
    },
    {
      key: 'createdAt',
      title: '创建时间',
      width: 170,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatReviewTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 110,
      render: (row) => {
        if (!canManage) return <span className="text-ink-400">—</span>;
        return (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
            leftIcon={<Icon name="trash" size={13} />}
            onClick={() => {
              setDeleteError(null);
              setDeleteTarget(row);
            }}
          >
            删除
          </Button>
        );
      },
    },
  ];

  const emptyState = (
    <Empty
      size="sm"
      icon="shield"
      title={filterActive ? '未找到匹配的敏感词' : '暂无敏感词'}
      description={
        filterActive
          ? '换个关键词或清空筛选后再试'
          : canManage
            ? '添加或批量导入敏感词后，命中内容将自动进入待审核状态'
            : '敏感词库为空'
      }
      action={
        filterActive ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Icon name="rotate-ccw" size={14} />}
            onClick={handleReset}
          >
            清空筛选
          </Button>
        ) : canManage ? (
          <Button
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() => setAddOpen(true)}
          >
            添加敏感词
          </Button>
        ) : undefined
      }
    />
  );

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadWithAuth('/api/admin/sensitive-words/export', 'sensitive_words.csv');
    } catch (error) {
      toast.error(getErrorMessage(error, '导出敏感词失败'));
    } finally {
      setExporting(false);
    }
  };

  const toolbarActions = (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        loading={exporting}
        leftIcon={<Icon name="download" size={14} />}
        onClick={() => void handleExport()}
      >
        导出 CSV
      </Button>
      {canManage ? (
        <>
          <Button
            size="sm"
            leftIcon={<Icon name="plus" size={14} />}
            onClick={() => setAddOpen(true)}
          >
            添加敏感词
          </Button>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Icon name="upload" size={14} />}
            onClick={() => setImportOpen(true)}
          >
            批量导入
          </Button>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={wordQuery.isFetching}>
        <FormField label="敏感词关键词" htmlFor="sensitive-word-filter-keyword">
          <SearchInput
            id="sensitive-word-filter-keyword"
            value={draftKeyword}
            placeholder="输入敏感词关键词"
            maxLength={64}
            onChange={setDraftKeyword}
            onSearch={handleSearch}
          />
        </FormField>
      </FilterBar>

      {wordQuery.isError && !data ? (
        <ReviewErrorCard
          title="敏感词列表加载失败"
          message={getErrorMessage(wordQuery.error, '无法获取敏感词列表，请稍后重试')}
          code={getApiErrorCode(wordQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={wordQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {wordQuery.isError ? (
            <ReviewInlineError
              message={`刷新失败：${getErrorMessage(wordQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={wordQuery.isFetching}
            />
          ) : null}
          <DataTable
            columns={columns}
            data={rows}
            loading={wordQuery.isLoading}
            rowKey="id"
            minWidth={720}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-sensitive-words-columns"
            title={data ? `共 ${total.toLocaleString('zh-CN')} 个敏感词` : '敏感词库'}
            toolbarActions={toolbarActions}
            empty={emptyState}
            pagination={
              data && data.total > 0
                ? {
                    page,
                    size,
                    total: data.total,
                    onChange: handlePageChange,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                  }
                : undefined
            }
          />
        </div>
      )}

      {addOpen ? (
        <AddWordModal onClose={() => setAddOpen(false)} onSaved={handleWordSaved} />
      ) : null}

      {importOpen ? (
        <ImportWordsModal
          onClose={() => setImportOpen(false)}
          onImported={handleWordsImported}
        />
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        tone="danger"
        title="确认删除敏感词？"
        description={
          deleteTarget
            ? `删除「${deleteTarget.word}」后，该词将不再参与评价与问答敏感词检测，历史内容不受影响。`
            : undefined
        }
        confirmText="确认删除"
        onConfirm={handleDeleteConfirm}
      >
        {deleteError ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-700"
          >
            <Icon name="alert-circle" size={14} className="mt-0.5 shrink-0" />
            <span className="break-words">{deleteError}</span>
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

export default SensitiveWordsTab;
