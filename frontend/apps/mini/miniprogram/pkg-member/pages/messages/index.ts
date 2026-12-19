import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { NotificationDto, PageNotificationDto, UnreadCountDto } from '../../../types/api';
import { formatDateTime } from '../../../utils/format';

interface MessageView {
  id: number;
  type: number;
  typeLabel: string;
  typeTone: string;
  title: string;
  content: string;
  bizNo: string;
  isRead: boolean;
  createdAtText: string;
  expanded: boolean;
}

interface TabView {
  key: string;
  label: string;
  type?: number;
}

const TABS: TabView[] = [
  { key: 'all', label: '全部' },
  { key: '0', label: '系统通知', type: 0 },
  { key: '1', label: '订单通知', type: 1 },
  { key: '2', label: '营销通知', type: 2 },
];

const TYPE_META: Record<number, { label: string; tone: string }> = {
  0: { label: '系统通知', tone: 'info' },
  1: { label: '订单通知', tone: 'brand' },
  2: { label: '营销通知', tone: 'warning' },
};

const PAGE_SIZE = 20;
let inited = false;
let loginPrompted = false;

function mapMessage(item: NotificationDto): MessageView {
  const meta = TYPE_META[item.type] ?? { label: '通知', tone: 'neutral' };
  return {
    id: item.id,
    type: item.type,
    typeLabel: meta.label,
    typeTone: meta.tone,
    title: item.title || '',
    content: item.content || '',
    bizNo: item.bizNo || '',
    isRead: Boolean(item.isRead),
    createdAtText: formatDateTime(item.createdAt),
    expanded: false,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    loadingMore: false,
    error: '',
    tabs: TABS,
    activeKey: 'all',
    activeType: null as number | null,
    messages: [] as MessageView[],
    total: 0,
    page: 1,
    hasMore: false,
    unreadCount: 0,
    markingAll: false,
    pendingId: 0,
  },

  onLoad() {
    inited = false;
    loginPrompted = false;
  },

  onShow() {
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (!inited || this.data.needLogin) {
      inited = true;
      this.setData({ needLogin: false });
      void this.loadMessages(true);
    } else {
      void this.loadMessages(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadMessages(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      void this.loadMessages(false);
    }
  },

  async loadMessages(reset: boolean) {
    if (!isLoggedIn()) return;
    const nextPage = reset ? 1 : this.data.page + 1;
    if (reset) this.setData({ loading: true, error: '' });
    else this.setData({ loadingMore: true });
    const params: Record<string, string | number> = { page: nextPage, size: PAGE_SIZE };
    if (this.data.activeType !== null) params.type = this.data.activeType;

    try {
      const [pageResult, unreadResult] = await Promise.allSettled([
        request<PageNotificationDto>('/api/portal/member/messages', { params }),
        request<UnreadCountDto>('/api/portal/member/messages/unread-count'),
      ]);
      if (pageResult.status === 'rejected') throw pageResult.reason;
      const data = pageResult.value;
      const incoming = (data.list ?? []).map(mapMessage);
      const messages = reset ? incoming : [...(this.data.messages as MessageView[]), ...incoming];
      const total = data.total ?? 0;
      const unread =
        unreadResult.status === 'fulfilled' ? unreadResult.value?.count ?? 0 : this.data.unreadCount;
      this.setData({
        messages,
        total,
        page: nextPage,
        hasMore: messages.length < total,
        unreadCount: unread,
        loading: false,
        loadingMore: false,
        error: '',
      });
    } catch (error) {
      if (reset) {
        this.setData({ loading: false, loadingMore: false, error: getErrorMessage(error) });
      } else {
        this.setData({ loadingMore: false });
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadMessages(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onTabTap(e: WechatMiniprogram.TouchEvent) {
    const key = String(e.currentTarget.dataset.key ?? 'all');
    if (key === this.data.activeKey) return;
    const tab = TABS.find((item) => item.key === key) ?? TABS[0];
    if (!tab) return;
    this.setData({
      activeKey: tab.key,
      activeType: tab.type ?? null,
      messages: [],
      total: 0,
      page: 1,
      hasMore: false,
      error: '',
    });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    void this.loadMessages(true);
  },

  async onMessageTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    const messages = this.data.messages as MessageView[];
    const target = messages.find((item) => item.id === id);
    if (!target) return;

    const nextExpanded = !target.expanded;
    const updated = messages.map((item) =>
      item.id === id ? { ...item, expanded: nextExpanded } : item,
    );
    this.setData({ messages: updated });

    if (!target.isRead && !this.data.pendingId) {
      this.setData({ pendingId: id });
      try {
        await request<null>(`/api/portal/member/messages/${id}/read`, { method: 'POST' });
        const marked = (this.data.messages as MessageView[]).map((item) =>
          item.id === id ? { ...item, isRead: true } : item,
        );
        this.setData({
          messages: marked,
          unreadCount: Math.max(0, Number(this.data.unreadCount) - 1),
        });
      } catch (error) {
        showError(error);
      } finally {
        this.setData({ pendingId: 0 });
      }
    }
  },

  async onReadAll() {
    if (this.data.markingAll) return;
    const hasUnread =
      Number(this.data.unreadCount) > 0 ||
      (this.data.messages as MessageView[]).some((item) => !item.isRead);
    if (!hasUnread) {
      showToast('暂无未读消息');
      return;
    }
    this.setData({ markingAll: true });
    try {
      await request<null>('/api/portal/member/messages/read-all', { method: 'POST' });
      const messages = (this.data.messages as MessageView[]).map((item) => ({
        ...item,
        isRead: true,
      }));
      this.setData({ messages, unreadCount: 0, markingAll: false });
      showSuccess('已全部标为已读');
    } catch (error) {
      this.setData({ markingAll: false });
      showError(error);
    }
  },
});
