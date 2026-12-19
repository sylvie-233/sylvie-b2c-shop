'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiCall } from '@sylvie/api-client';
import { cn, formatDateTime } from '@sylvie/shared';
import {
  Button,
  Checkbox,
  Empty,
  FormField,
  Icon,
  Modal,
  Pagination,
  Skeleton,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { SectionTitle } from '@/components/common/SectionTitle';
import { getErrorMessage, portalClient } from '@/lib/api';
import { useAuthStore } from '@/stores/auth';
import { CatalogErrorState } from './CatalogUi';
import type { QuestionItem } from './types';

const QUESTION_PAGE_SIZE = 5;

export interface ProductQuestionsProps {
  productId: number;
}

/**
 * 商品问答区：
 * - 分页展示问题与已审核回答（页码同步 URL）；
 * - 登录用户可提问（≤200 字、可匿名）与回答问题（≤500 字）；
 * - 提交后提示审核，并刷新列表；未登录跳转登录页并携带回跳地址。
 */
export function ProductQuestions({ productId }: ProductQuestionsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useToast();
  const queryClient = useQueryClient();

  const hydrated = useAuthStore((state) => state.hydrated);
  const loggedIn = Boolean(useAuthStore((state) => state.accessToken));
  const search = searchParams.toString();

  const questionPage = useMemo(() => {
    const raw = Number(searchParams.get('questionPage'));
    return Number.isSafeInteger(raw) && raw > 0 ? raw : 1;
  }, [searchParams]);

  const questionsQuery = useQuery({
    queryKey: ['product', productId, 'questions', { page: questionPage, size: QUESTION_PAGE_SIZE }],
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/products/{id}/questions', {
          params: {
            path: { id: productId },
            query: { page: questionPage, size: QUESTION_PAGE_SIZE },
          },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const navigatePage = useCallback(
    (page: number) => {
      const next = new URLSearchParams(searchParams.toString());
      if (page > 1) next.set('questionPage', String(page));
      else next.delete('questionPage');
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // 页码越界自动回落到最后一页
  useEffect(() => {
    if (!questionsQuery.data || questionsQuery.isPlaceholderData) return;
    const maxPage = Math.max(1, Math.ceil(questionsQuery.data.total / QUESTION_PAGE_SIZE));
    if (questionPage > maxPage) navigatePage(maxPage);
  }, [questionsQuery.data, questionsQuery.isPlaceholderData, questionPage, navigatePage]);

  const requireLogin = (message: string) => {
    const target = `${pathname}${search ? `?${search}` : ''}`;
    toast.info(message);
    router.push(`/login?redirect=${encodeURIComponent(target)}`);
  };

  // ---------- 提问 ----------
  const [askOpen, setAskOpen] = useState(false);
  const [askContent, setAskContent] = useState('');
  const [askAnonymous, setAskAnonymous] = useState(false);
  const [askTouched, setAskTouched] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const askContentError =
    askContent.trim().length === 0
      ? '请填写问题内容'
      : askContent.trim().length > 200
        ? '问题内容不能超过 200 字'
        : null;

  const askMutation = useMutation({
    mutationFn: (payload: { content: string; isAnonymous: boolean }) =>
      apiCall(
        portalClient.POST('/api/portal/questions', {
          body: {
            productId,
            content: payload.content,
            isAnonymous: payload.isAnonymous,
          },
        }),
      ),
    onSuccess: () => {
      toast.success('提问已提交，审核通过后将展示');
      setAskOpen(false);
      setAskContent('');
      setAskAnonymous(false);
      setAskTouched(false);
      setAskError(null);
      void queryClient.invalidateQueries({ queryKey: ['product', productId, 'questions'] });
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      setAskError(message);
      toast.error(message);
    },
  });

  const handleOpenAsk = () => {
    if (!hydrated) return;
    if (!loggedIn) {
      requireLogin('登录后即可提问');
      return;
    }
    setAskOpen(true);
    setAskContent('');
    setAskAnonymous(false);
    setAskTouched(false);
    setAskError(null);
  };

  const closeAsk = () => {
    if (askMutation.isPending) return;
    setAskOpen(false);
    setAskContent('');
    setAskAnonymous(false);
    setAskTouched(false);
    setAskError(null);
  };

  const handleAskSubmit = () => {
    if (askMutation.isPending) return;
    setAskTouched(true);
    if (askContentError) return;
    setAskError(null);
    askMutation.mutate({ content: askContent.trim(), isAnonymous: askAnonymous });
  };

  // ---------- 回答 ----------
  const [answerTarget, setAnswerTarget] = useState<QuestionItem | null>(null);
  const [answerContent, setAnswerContent] = useState('');
  const [answerTouched, setAnswerTouched] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);

  const answerContentError =
    answerContent.trim().length === 0
      ? '请填写回答内容'
      : answerContent.trim().length > 500
        ? '回答内容不能超过 500 字'
        : null;

  const answerMutation = useMutation({
    mutationFn: (payload: { questionId: number; content: string }) =>
      apiCall(
        portalClient.POST('/api/portal/questions/{id}/answers', {
          params: { path: { id: payload.questionId } },
          body: { content: payload.content },
        }),
      ),
    onSuccess: () => {
      toast.success('回答已提交，审核通过后将展示');
      setAnswerTarget(null);
      setAnswerContent('');
      setAnswerTouched(false);
      setAnswerError(null);
      void queryClient.invalidateQueries({ queryKey: ['product', productId, 'questions'] });
    },
    onError: (error) => {
      const message = getErrorMessage(error);
      setAnswerError(message);
      toast.error(message);
    },
  });

  const handleOpenAnswer = (question: QuestionItem) => {
    if (!hydrated) return;
    if (!loggedIn) {
      requireLogin('登录后即可回答问题');
      return;
    }
    setAnswerTarget(question);
    setAnswerContent('');
    setAnswerTouched(false);
    setAnswerError(null);
  };

  const closeAnswer = () => {
    if (answerMutation.isPending) return;
    setAnswerTarget(null);
    setAnswerContent('');
    setAnswerTouched(false);
    setAnswerError(null);
  };

  const handleAnswerSubmit = () => {
    if (!answerTarget || answerMutation.isPending) return;
    setAnswerTouched(true);
    if (answerContentError) return;
    setAnswerError(null);
    answerMutation.mutate({
      questionId: answerTarget.id,
      content: answerContent.trim(),
    });
  };

  const handlePageChange = (nextPage: number) => {
    navigatePage(nextPage);
    window.requestAnimationFrame(() => {
      document.getElementById('questions')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const questions = questionsQuery.data?.list ?? [];
  const total = questionsQuery.data?.total ?? 0;

  return (
    <section
      id="questions"
      aria-labelledby="product-questions-title"
      className="mt-5 scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:mt-6 sm:p-6"
    >
      <SectionTitle
        id="product-questions-title"
        title={
          <>
            商品问答
            {questionsQuery.data ? (
              <span className="ml-1 text-sm font-normal text-ink-500 sm:text-base">
                ({total.toLocaleString('zh-CN')})
              </span>
            ) : null}
          </>
        }
        subtitle="买前问问，真实用户与商家为你解答"
        action={
          <Button
            variant="outline"
            size="md"
            leftIcon={<Icon name="message-square" size={16} />}
            onClick={handleOpenAsk}
          >
            我要提问
          </Button>
        }
      />

      {questionsQuery.isPending ? (
        <div className="mt-4 space-y-3">
          {[0, 1].map((index) => (
            <Skeleton key={index} className="h-28 w-full" radius="xl" />
          ))}
        </div>
      ) : questionsQuery.isError ? (
        <CatalogErrorState
          className="mt-4 border-0 shadow-none"
          title="问答加载失败"
          message={getErrorMessage(questionsQuery.error)}
          onRetry={() => void questionsQuery.refetch()}
          retrying={questionsQuery.isFetching}
        />
      ) : questions.length === 0 ? (
        <Empty
          size="sm"
          icon="message-square"
          title="还没有人提问"
          description="对商品有疑问？来问问大家或商家吧"
          action={
            <Button
              variant="primary"
              size="md"
              leftIcon={<Icon name="message-square" size={16} />}
              onClick={handleOpenAsk}
            >
              我要提问
            </Button>
          }
        />
      ) : (
        <ul
          className={cn(
            'mt-4 space-y-3 transition-opacity',
            questionsQuery.isFetching && 'opacity-60',
          )}
        >
          {questions.map((question) => (
            <li
              key={question.id}
              className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs"
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-600 ring-1 ring-brand-100">
                  {question.isAnonymous ? '匿' : question.userNickname.slice(0, 1) || '问'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
                    <span className="font-medium text-ink-800">{question.userNickname}</span>
                    {question.isAnonymous ? (
                      <Tag size="sm" tone="neutral">
                        匿名
                      </Tag>
                    ) : null}
                    <span>{formatDateTime(question.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 break-words whitespace-pre-wrap text-ink-900">
                    {question.content}
                  </p>

                  {question.answers.length > 0 ? (
                    <ul className="mt-3 space-y-2.5 rounded-xl bg-ink-50 p-3">
                      {question.answers.map((answer) => (
                        <li key={answer.id} className="text-sm">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="font-medium text-ink-800">{answer.userNickname}</span>
                            {answer.isMerchant ? (
                              <Tag tone="brand" variant="solid" size="sm">
                                商家
                              </Tag>
                            ) : null}
                            <span className="text-ink-400">{formatDateTime(answer.createdAt)}</span>
                          </div>
                          <p className="mt-1 text-[13px] leading-5 break-words whitespace-pre-wrap text-ink-700">
                            {answer.content}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs text-ink-400">
                      {question.answerCount > 0 ? `${question.answerCount} 条回答` : '暂无回答'}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Icon name="message-square" size={14} />}
                      onClick={() => handleOpenAnswer(question)}
                    >
                      回答
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {total > QUESTION_PAGE_SIZE ? (
        <div className="mt-4">
          <Pagination
            page={questionPage}
            pageSize={QUESTION_PAGE_SIZE}
            total={total}
            onChange={handlePageChange}
          />
        </div>
      ) : null}

      {/* 提问弹窗 */}
      <Modal
        open={askOpen}
        onClose={closeAsk}
        title="我要提问"
        description="提问提交后需审核，审核通过后将公开展示"
        size="md"
        footer={
          <>
            <Button variant="outline" size="md" onClick={closeAsk} disabled={askMutation.isPending}>
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={askMutation.isPending}
              onClick={handleAskSubmit}
            >
              提交提问
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField
            label="问题内容"
            required
            error={(askTouched && askContentError) || askError || undefined}
            hint={`${askContent.trim().length}/200`}
          >
            <Textarea
              value={askContent}
              onChange={(event) => {
                setAskContent(event.target.value);
                setAskError(null);
              }}
              onBlur={() => setAskTouched(true)}
              rows={4}
              maxLength={200}
              invalid={Boolean((askTouched && askContentError) || askError)}
              disabled={askMutation.isPending}
              placeholder="例如：这款手机支持双卡双待吗？"
            />
          </FormField>
          <Checkbox
            label="匿名提问"
            description="匿名后将隐藏你的昵称"
            checked={askAnonymous}
            disabled={askMutation.isPending}
            onChange={(event) => setAskAnonymous(event.target.checked)}
          />
        </div>
      </Modal>

      {/* 回答弹窗 */}
      <Modal
        open={answerTarget !== null}
        onClose={closeAnswer}
        title="回答问题"
        description={answerTarget ? `问题：${answerTarget.content}` : undefined}
        size="md"
        footer={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={closeAnswer}
              disabled={answerMutation.isPending}
            >
              取消
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={answerMutation.isPending}
              onClick={handleAnswerSubmit}
            >
              提交回答
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <FormField
            label="回答内容"
            required
            error={(answerTouched && answerContentError) || answerError || undefined}
            hint={`${answerContent.trim().length}/500`}
          >
            <Textarea
              value={answerContent}
              onChange={(event) => {
                setAnswerContent(event.target.value);
                setAnswerError(null);
              }}
              onBlur={() => setAnswerTouched(true)}
              rows={5}
              maxLength={500}
              invalid={Boolean((answerTouched && answerContentError) || answerError)}
              disabled={answerMutation.isPending}
              placeholder="分享你的使用经验或专业建议，帮助其他用户做出选择"
            />
          </FormField>
        </div>
      </Modal>
    </section>
  );
}

export default ProductQuestions;
