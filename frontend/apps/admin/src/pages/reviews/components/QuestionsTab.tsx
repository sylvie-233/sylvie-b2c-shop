import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Empty,
  FormField,
  Icon,
  Input,
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import type { components } from '@sylvie/api-client';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import {
  QUESTION_DISPLAY_STATUS,
  REVIEW_AUDIT_STATUS,
  ReviewErrorCard,
  ReviewInlineError,
  formatReviewTime,
} from './review-shared';

type AdminQuestionDto = components['schemas']['AdminQuestionDto'];
type AdminAnswerDto = components['schemas']['AdminAnswerDto'];

interface QuestionFilters {
  productId: string;
  auditStatus: string;
  status: string;
}

const EMPTY_FILTERS: QuestionFilters = { productId: '', auditStatus: '', status: '' };
const EMPTY_ROWS: AdminQuestionDto[] = [];
const PAGE_SIZE_OPTIONS = [10, 20, 50];

type QuestionActionKind = 'pass' | 'reject' | 'show' | 'hide';
type AnswerActionKind = 'pass' | 'reject' | 'show' | 'hide';

function filtersEqual(a: QuestionFilters, b: QuestionFilters): boolean {
  return (
    a.productId === b.productId &&
    a.auditStatus === b.auditStatus &&
    a.status === b.status
  );
}

function shorten(text: string, max = 40): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 商品问答页签：问题筛选/审核/显示隐藏/删除，抽屉内管理回答审核与显示状态。 */
export function QuestionsTab() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('review:manage');

  const [draft, setDraft] = useState<QuestionFilters>({ ...EMPTY_FILTERS });
  const [applied, setApplied] = useState<QuestionFilters>({ ...EMPTY_FILTERS });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const [detailQuestion, setDetailQuestion] = useState<AdminQuestionDto | null>(null);
  const [questionBusy, setQuestionBusy] = useState<{
    id: number;
    kind: QuestionActionKind;
  } | null>(null);
  const [answerBusy, setAnswerBusy] = useState<{
    answerId: number;
    kind: AnswerActionKind;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminQuestionDto | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const questionQuery = useQuery({
    queryKey: ['admin', 'questions', 'list', applied, page, size],
    queryFn: () => {
      const query: {
        productId?: number;
        auditStatus?: number;
        status?: number;
        page: number;
        size: number;
      } = { page, size };
      if (applied.productId) query.productId = Number(applied.productId);
      if (applied.auditStatus !== '') query.auditStatus = Number(applied.auditStatus);
      if (applied.status !== '') query.status = Number(applied.status);
      return apiCall(adminClient.GET('/api/admin/questions', { params: { query } }));
    },
    retry: 1,
  });

  const data = questionQuery.data;
  const rows = data?.list ?? EMPTY_ROWS;
  const total = data?.total ?? 0;
  const filterActive = !filtersEqual(applied, EMPTY_FILTERS);

  useEffect(() => {
    if (!data) return;
    if (data.list.length === 0 && page > 1) {
      const maxPage = Math.max(1, Math.ceil(data.total / size));
      if (page > maxPage) setPage(maxPage);
    }
  }, [data, page, size]);

  const handleSearch = () => {
    const productText = draft.productId.trim();
    let productId = '';
    if (productText) {
      if (!/^\d+$/.test(productText) || Number(productText) <= 0) {
        toast.error('商品 ID 需为正整数');
        return;
      }
      productId = String(Number(productText));
    }
    const next: QuestionFilters = {
      productId,
      auditStatus: draft.auditStatus,
      status: draft.status,
    };
    if (filtersEqual(next, applied)) {
      if (page !== 1) setPage(1);
      else void questionQuery.refetch();
      return;
    }
    setDraft(next);
    setApplied(next);
    setPage(1);
  };

  const handleReset = () => {
    setDraft({ ...EMPTY_FILTERS });
    if (filtersEqual(applied, EMPTY_FILTERS) && page === 1) {
      void questionQuery.refetch();
      return;
    }
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const handleRefresh = async () => {
    const result = await questionQuery.refetch();
    if (result.isSuccess) toast.success('问答列表已刷新');
  };

  const handlePageChange = (nextPage: number, nextSize?: number) => {
    if (nextSize && nextSize !== size) {
      setSize(nextSize);
      setPage(1);
    } else {
      setPage(nextPage);
    }
  };

  const applyUpdatedQuestion = (updated: AdminQuestionDto) => {
    setDetailQuestion((prev) => (prev && prev.id === updated.id ? updated : prev));
    void queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] });
  };

  const handleQuestionAudit = async (row: AdminQuestionDto, auditStatus: 0 | 2) => {
    if (questionBusy) return;
    setQuestionBusy({ id: row.id, kind: auditStatus === 0 ? 'pass' : 'reject' });
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/questions/{id}/audit', {
          params: { path: { id: row.id } },
          body: { auditStatus },
        }),
      );
      toast.success(
        auditStatus === 0 ? '提问已通过审核并显示' : '提问已驳回并隐藏',
      );
      applyUpdatedQuestion(updated);
    } catch (error) {
      toast.error(
        getErrorMessage(error, auditStatus === 0 ? '审核通过失败，请稍后重试' : '驳回失败，请稍后重试'),
      );
    } finally {
      setQuestionBusy(null);
    }
  };

  const handleQuestionStatus = async (row: AdminQuestionDto, status: 0 | 1) => {
    if (questionBusy) return;
    setQuestionBusy({ id: row.id, kind: status === 1 ? 'show' : 'hide' });
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/questions/{id}/status', {
          params: { path: { id: row.id } },
          body: { status },
        }),
      );
      toast.success(status === 1 ? '提问已显示' : '提问已隐藏');
      applyUpdatedQuestion(updated);
    } catch (error) {
      toast.error(getErrorMessage(error, '更新提问显示状态失败，请稍后重试'));
    } finally {
      setQuestionBusy(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/questions/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success('提问及其回答已删除');
      if (detailQuestion?.id === deleteTarget.id) setDetailQuestion(null);
      if (rows.length <= 1 && page > 1) setPage(page - 1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] });
    } catch (error) {
      const message = getErrorMessage(error, '删除提问失败，请稍后重试');
      setDeleteError(message);
      toast.error(message);
      throw error;
    }
  };

  const handleAnswerAction = async (answer: AdminAnswerDto, kind: AnswerActionKind) => {
    if (!detailQuestion || answerBusy) return;
    const body: { auditStatus: 0 | 2; status?: 0 | 1 } =
      kind === 'pass'
        ? { auditStatus: 0, status: 1 }
        : kind === 'reject'
          ? { auditStatus: 2, status: 0 }
          : kind === 'show'
            ? { auditStatus: 0, status: 1 }
            : { auditStatus: answer.auditStatus === 2 ? 2 : 0, status: 0 };

    setAnswerBusy({ answerId: answer.id, kind });
    try {
      const updated = await apiCall(
        adminClient.PUT('/api/admin/answers/{id}/audit', {
          params: { path: { id: answer.id } },
          body,
        }),
      );
      toast.success(
        kind === 'pass'
          ? '回答已通过审核并显示'
          : kind === 'reject'
            ? '回答已驳回并隐藏'
            : kind === 'show'
              ? '回答已显示'
              : '回答已隐藏',
      );
      setDetailQuestion((prev) =>
        prev
          ? {
              ...prev,
              answers: prev.answers.map((item) => (item.id === updated.id ? updated : item)),
            }
          : prev,
      );
      void queryClient.invalidateQueries({ queryKey: ['admin', 'questions'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '操作回答失败，请稍后重试'));
    } finally {
      setAnswerBusy(null);
    }
  };

  const columns: DataTableColumn<AdminQuestionDto>[] = [
    {
      key: 'product',
      title: '商品',
      width: 140,
      render: (row) => (
        <div className="min-w-0">
          <p
            className="line-clamp-2 text-sm font-medium text-ink-900"
            title={row.productName}
          >
            {row.productName || '—'}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-400">#{row.productId}</p>
        </div>
      ),
    },
    {
      key: 'user',
      title: '提问人',
      width: 100,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1">
          <span className="truncate text-sm text-ink-800" title={row.userNickname}>
            {row.userNickname || '—'}
          </span>
          {row.isAnonymous ? (
            <Tag tone="neutral" size="sm">
              匿名
            </Tag>
          ) : null}
        </div>
      ),
    },
    {
      key: 'content',
      title: '问题内容',
      width: 188,
      render: (row) => (
        <p
          className="line-clamp-2 text-xs leading-5 break-words text-ink-700"
          title={row.content}
        >
          {row.content || '—'}
        </p>
      ),
    },
    {
      key: 'auditStatus',
      title: '审核状态',
      width: 104,
      render: (row) => <StatusBadge map={REVIEW_AUDIT_STATUS} value={row.auditStatus} size="sm" />,
    },
    {
      key: 'status',
      title: '显示状态',
      width: 92,
      render: (row) => (
        <StatusBadge map={QUESTION_DISPLAY_STATUS} value={row.status} size="sm" />
      ),
    },
    {
      key: 'answers',
      title: '回答',
      width: 92,
      align: 'center',
      render: (row) => (
        <button
          type="button"
          onClick={() => setDetailQuestion(row)}
          aria-label={`查看提问 #${row.id} 的回答`}
          className="rounded-md text-xs font-medium text-brand-600 transition-colors hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
        >
          {row.answerCount} 条回答
        </button>
      ),
    },
    {
      key: 'createdAt',
      title: '提问时间',
      width: 132,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-500">
          {formatReviewTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 200,
      render: (row) => {
        const rowBusy = questionBusy?.id === row.id;
        const loadingKind = rowBusy ? questionBusy.kind : null;
        return (
          <div className="flex flex-wrap items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              leftIcon={<Icon name="eye" size={13} />}
              onClick={() => setDetailQuestion(row)}
            >
              详情
            </Button>
            {canManage ? (
              <>
                {row.auditStatus !== 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-success-700 hover:bg-success-50 hover:text-success-700"
                    leftIcon={<Icon name="check" size={13} />}
                    loading={loadingKind === 'pass'}
                    disabled={rowBusy && loadingKind !== 'pass'}
                    onClick={() => void handleQuestionAudit(row, 0)}
                  >
                    通过
                  </Button>
                ) : null}
                {row.auditStatus !== 2 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                    leftIcon={<Icon name="x" size={13} />}
                    loading={loadingKind === 'reject'}
                    disabled={rowBusy && loadingKind !== 'reject'}
                    onClick={() => void handleQuestionAudit(row, 2)}
                  >
                    驳回
                  </Button>
                ) : null}
                {row.status === 1 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-warning-700 hover:bg-warning-50 hover:text-warning-700"
                    leftIcon={<Icon name="eye-off" size={13} />}
                    loading={loadingKind === 'hide'}
                    disabled={rowBusy && loadingKind !== 'hide'}
                    onClick={() => void handleQuestionStatus(row, 0)}
                  >
                    隐藏
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-success-700 hover:bg-success-50 hover:text-success-700"
                    leftIcon={<Icon name="eye" size={13} />}
                    loading={loadingKind === 'show'}
                    disabled={rowBusy && loadingKind !== 'show'}
                    onClick={() => void handleQuestionStatus(row, 1)}
                  >
                    显示
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                  leftIcon={<Icon name="trash" size={13} />}
                  disabled={rowBusy}
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteTarget(row);
                  }}
                >
                  删除
                </Button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  const emptyState = (
    <Empty
      size="sm"
      icon="message-square"
      title={filterActive ? '未找到匹配的问答' : '暂无商品问答'}
      description={
        filterActive
          ? '换个筛选条件或重置后再试'
          : '会员在商品详情页提问后，会在这里显示，可进行审核、显示或隐藏'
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
        ) : undefined
      }
    />
  );

  return (
    <div className="space-y-4">
      <FilterBar onSearch={handleSearch} onReset={handleReset} loading={questionQuery.isFetching}>
        <FormField label="商品 ID" htmlFor="question-filter-product">
          <Input
            id="question-filter-product"
            value={draft.productId}
            inputMode="numeric"
            placeholder="输入商品 ID"
            onChange={(event) => setDraft((prev) => ({ ...prev, productId: event.target.value }))}
          />
        </FormField>
        <FormField label="审核状态" htmlFor="question-filter-audit">
          <Select
            id="question-filter-audit"
            value={draft.auditStatus}
            options={[
              { value: '', label: '全部审核状态' },
              { value: '0', label: '审核通过' },
              { value: '1', label: '待审核' },
              { value: '2', label: '已驳回' },
            ]}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, auditStatus: event.target.value }))
            }
          />
        </FormField>
        <FormField label="显示状态" htmlFor="question-filter-status">
          <Select
            id="question-filter-status"
            value={draft.status}
            options={[
              { value: '', label: '全部显示状态' },
              { value: '1', label: '显示中' },
              { value: '0', label: '已隐藏' },
            ]}
            onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))}
          />
        </FormField>
      </FilterBar>

      {questionQuery.isError && !data ? (
        <ReviewErrorCard
          title="问答列表加载失败"
          message={getErrorMessage(questionQuery.error, '无法获取商品问答，请稍后重试')}
          code={getApiErrorCode(questionQuery.error)}
          onRetry={() => void handleRefresh()}
          retrying={questionQuery.isFetching}
        />
      ) : (
        <div className="space-y-3">
          {questionQuery.isError ? (
            <ReviewInlineError
              message={`刷新失败：${getErrorMessage(questionQuery.error)}`}
              onRetry={() => void handleRefresh()}
              retrying={questionQuery.isFetching}
            />
          ) : null}
          <DataTable
            columns={columns}
            data={rows}
            loading={questionQuery.isLoading}
            rowKey="id"
            minWidth={1048}
            skeletonRows={6}
            showColumnSettings
            columnStorageKey="admin-questions-columns"
            title={data ? `共 ${total.toLocaleString('zh-CN')} 条问答` : '商品问答'}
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

      <Drawer
        open={detailQuestion !== null}
        onClose={() => setDetailQuestion(null)}
        size="lg"
        title={detailQuestion ? `问答详情 #${detailQuestion.id}` : '问答详情'}
        description={detailQuestion ? `商品：${detailQuestion.productName || '—'}` : undefined}
        footer={
          <Button variant="outline" size="md" onClick={() => setDetailQuestion(null)}>
            关闭
          </Button>
        }
      >
        {detailQuestion ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-ink-900">
                    {detailQuestion.userNickname || '—'}
                  </span>
                  {detailQuestion.isAnonymous ? (
                    <Tag tone="neutral" size="sm">
                      匿名提问
                    </Tag>
                  ) : null}
                  <StatusBadge
                    map={REVIEW_AUDIT_STATUS}
                    value={detailQuestion.auditStatus}
                    size="sm"
                  />
                  <StatusBadge
                    map={QUESTION_DISPLAY_STATUS}
                    value={detailQuestion.status}
                    size="sm"
                  />
                </div>
                <span className="text-xs text-ink-400">
                  {formatReviewTime(detailQuestion.createdAt)}
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 break-words whitespace-pre-wrap text-ink-800">
                {detailQuestion.content || '—'}
              </p>
              <p className="mt-2 font-mono text-[11px] text-ink-400">
                {detailQuestion.productName || '—'} · 商品 #{detailQuestion.productId}
              </p>
            </div>

            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-900">
                  回答（{detailQuestion.answers.length}）
                </h3>
                <span className="text-xs text-ink-400">
                  通过审核后显示；可单独隐藏或驳回回答
                </span>
              </div>

              {detailQuestion.answers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-ink-200">
                  <Empty
                    size="sm"
                    icon="message-square"
                    title="暂无回答"
                    description="会员或商家回答该提问后会显示在这里"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {detailQuestion.answers.map((answer) => {
                    const answerIsBusy = answerBusy?.answerId === answer.id;
                    const kind = answerIsBusy ? answerBusy.kind : null;
                    return (
                      <div key={answer.id} className="rounded-xl border border-ink-200 p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-ink-900">
                              {answer.isMerchant ? '商家回答' : answer.userNickname || '—'}
                            </span>
                            {answer.isMerchant ? (
                              <Tag tone="brand" size="sm">
                                商家
                              </Tag>
                            ) : null}
                            <StatusBadge
                              map={REVIEW_AUDIT_STATUS}
                              value={answer.auditStatus}
                              size="sm"
                            />
                            <StatusBadge
                              map={QUESTION_DISPLAY_STATUS}
                              value={answer.status}
                              size="sm"
                            />
                          </div>
                          <span className="text-[11px] text-ink-400">
                            {formatReviewTime(answer.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
                          {answer.content || '—'}
                        </p>

                        {canManage ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-ink-100 pt-2.5">
                            {answer.auditStatus !== 0 ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-success-700"
                                leftIcon={<Icon name="check" size={13} />}
                                loading={kind === 'pass'}
                                disabled={answerIsBusy && kind !== 'pass'}
                                onClick={() => void handleAnswerAction(answer, 'pass')}
                              >
                                通过
                              </Button>
                            ) : null}
                            {answer.auditStatus !== 2 ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-danger-600"
                                leftIcon={<Icon name="x" size={13} />}
                                loading={kind === 'reject'}
                                disabled={answerIsBusy && kind !== 'reject'}
                                onClick={() => void handleAnswerAction(answer, 'reject')}
                              >
                                驳回
                              </Button>
                            ) : null}
                            {answer.auditStatus === 0 && answer.status === 1 ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-warning-700"
                                leftIcon={<Icon name="eye-off" size={13} />}
                                loading={kind === 'hide'}
                                disabled={answerIsBusy && kind !== 'hide'}
                                onClick={() => void handleAnswerAction(answer, 'hide')}
                              >
                                隐藏
                              </Button>
                            ) : null}
                            {answer.auditStatus === 0 && answer.status === 0 ? (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-success-700"
                                leftIcon={<Icon name="eye" size={13} />}
                                loading={kind === 'show'}
                                disabled={answerIsBusy && kind !== 'show'}
                                onClick={() => void handleAnswerAction(answer, 'show')}
                              >
                                显示
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        tone="danger"
        title="确认删除提问？"
        description={
          deleteTarget
            ? `提问「${shorten(deleteTarget.content || `#${deleteTarget.id}`)}」及其下所有回答将一并删除，且不可恢复。`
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

export default QuestionsTab;
