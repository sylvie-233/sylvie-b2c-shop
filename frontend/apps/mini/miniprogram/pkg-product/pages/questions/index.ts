import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { PageQuestionDto, QuestionDto } from '../../../types/api';
import { formatDateTime } from '../../../utils/format';

interface AnswerView {
  id: number;
  userNickname: string;
  content: string;
  isMerchant: boolean;
  createdAtText: string;
}

interface QuestionView {
  id: number;
  content: string;
  userNickname: string;
  createdAtText: string;
  answerCount: number;
  answers: AnswerView[];
}

const PAGE_SIZE = 10;
let currentProductId = 0;

function buildQuestionView(question: QuestionDto): QuestionView {
  const answers: AnswerView[] = (question.answers ?? []).map((answer) => ({
    id: answer.id,
    userNickname: answer.isMerchant ? '商家' : answer.userNickname || '用户',
    content: answer.content || '',
    isMerchant: Boolean(answer.isMerchant),
    createdAtText: formatDateTime(answer.createdAt),
  }));
  return {
    id: question.id,
    content: question.content || '',
    userNickname: question.isAnonymous ? '匿名用户' : question.userNickname || '用户',
    createdAtText: formatDateTime(question.createdAt),
    answerCount: question.answerCount ?? answers.length,
    answers,
  };
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    error: '',
    questions: [] as QuestionView[],
    total: 0,
    page: 1,
    hasMore: false,
    loggedIn: false,
    askVisible: false,
    askContent: '',
    answerVisible: false,
    answerTargetId: 0,
    answerContent: '',
    submitting: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options?.productId ?? 0);
    currentProductId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    if (!currentProductId) {
      this.setData({ loading: false, error: '商品信息缺失' });
      return;
    }
    void this.loadQuestions(true).then(() => {
      if (options?.focus === '1') {
        if (ensureLogin()) this.setData({ askVisible: true });
      }
    });
  },

  onShow() {
    this.setData({ loggedIn: isLoggedIn() });
  },

  onPullDownRefresh() {
    void this.loadQuestions(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadQuestions(false);
    }
  },

  async loadQuestions(reset: boolean) {
    if (!currentProductId) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) this.setData({ loading: true, error: '' });
    else this.setData({ loadingMore: true });
    try {
      const data = await request<PageQuestionDto>(
        `/api/portal/products/${currentProductId}/questions`,
        { auth: false, params: { page: nextPage, size: PAGE_SIZE } },
      );
      const incoming = (data.list ?? []).map(buildQuestionView);
      const questions = reset ? incoming : [...(this.data.questions as QuestionView[]), ...incoming];
      const total = data.total ?? 0;
      this.setData({
        questions,
        total,
        page: nextPage,
        hasMore: questions.length < total,
        loading: false,
        loadingMore: false,
        error: '',
      });
    } catch (error) {
      if (reset) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        this.setData({ loadingMore: false });
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadQuestions(true);
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/home/index' });
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onOpenAsk() {
    if (!ensureLogin()) return;
    this.setData({ askVisible: true, askContent: '', submitting: false });
  },

  onAskClose() {
    if (this.data.submitting) return;
    this.setData({ askVisible: false });
  },

  onAskInput(e: WechatMiniprogram.Input) {
    this.setData({ askContent: e.detail.value });
  },

  async onAskSubmit() {
    if (this.data.submitting || !currentProductId) return;
    const content = String(this.data.askContent ?? '').trim();
    if (!content) {
      showToast('请填写提问内容');
      return;
    }
    if (content.length > 200) {
      showToast('提问内容不能超过 200 字');
      return;
    }
    this.setData({ submitting: true });
    try {
      await request<{ id: number }>('/api/portal/questions', {
        method: 'POST',
        data: { productId: currentProductId, content },
      });
      this.setData({ submitting: false, askVisible: false });
      showSuccess('提问已提交');
      void this.loadQuestions(true);
    } catch (error) {
      this.setData({ submitting: false });
      showError(error);
    }
  },

  onOpenAnswer(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    if (!ensureLogin()) return;
    this.setData({
      answerVisible: true,
      answerTargetId: id,
      answerContent: '',
      submitting: false,
    });
  },

  onAnswerClose() {
    if (this.data.submitting) return;
    this.setData({ answerVisible: false });
  },

  onAnswerInput(e: WechatMiniprogram.Input) {
    this.setData({ answerContent: e.detail.value });
  },

  async onAnswerSubmit() {
    if (this.data.submitting) return;
    const id = this.data.answerTargetId;
    const content = String(this.data.answerContent ?? '').trim();
    if (!id) return;
    if (!content) {
      showToast('请填写回答内容');
      return;
    }
    if (content.length > 500) {
      showToast('回答内容不能超过 500 字');
      return;
    }
    this.setData({ submitting: true });
    try {
      await request<{ id: number }>(`/api/portal/questions/${id}/answers`, {
        method: 'POST',
        data: { content },
      });
      this.setData({ submitting: false, answerVisible: false });
      showSuccess('回答已提交');
      void this.loadQuestions(true);
    } catch (error) {
      this.setData({ submitting: false });
      showError(error);
    }
  },
});
