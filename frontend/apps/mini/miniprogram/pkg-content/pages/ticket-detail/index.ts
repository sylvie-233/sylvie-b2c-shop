import { ensureLogin } from '../../../services/auth';
import {
  ApiError,
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import { previewImages } from '../../../services/upload';
import type { PortalTicketDetailDto, PortalTicketDto, TicketLogDto } from '../../../types/api';
import { formatDateTime } from '../../../utils/format';
import { resolveMediaUrl } from '../../../utils/url';

interface TicketLogView {
  key: number;
  operatorName: string;
  actionText: string;
  content: string;
  timeText: string;
  isUser: boolean;
}

interface TicketView {
  ticketNo: string;
  typeText: string;
  status: number;
  statusText: string;
  statusTone: string;
  orderNo: string;
  description: string;
  contact: string;
  images: string[];
  createdAtText: string;
  closedAtText: string;
}

let currentNo = '';
let inited = false;
let loginPrompted = false;

function statusTone(status: number): string {
  if (status === 0) return 'warning';
  if (status === 1) return 'info';
  if (status === 2) return 'success';
  return 'neutral';
}

function mapTicket(ticket: PortalTicketDto): TicketView {
  return {
    ticketNo: ticket.ticketNo,
    typeText: ticket.typeText || '工单',
    status: ticket.status,
    statusText: ticket.statusText || '',
    statusTone: statusTone(ticket.status),
    orderNo: ticket.orderNo || '',
    description: ticket.description || '',
    contact: ticket.contact || '',
    images: (ticket.images ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean),
    createdAtText: formatDateTime(ticket.createdAt),
    closedAtText: ticket.closedAt ? formatDateTime(ticket.closedAt) : '',
  };
}

function mapLog(log: TicketLogDto, index: number): TicketLogView {
  const operatorType = log.operatorType ?? 1;
  return {
    key: log.id ?? index,
    operatorName: log.operatorName || (operatorType === 0 ? '我' : '客服'),
    actionText: log.actionText || '',
    content: log.content || '',
    timeText: formatDateTime(log.createdAt),
    isUser: operatorType === 0,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    notFound: false,
    ticket: null as TicketView | null,
    logs: [] as TicketLogView[],
    replyText: '',
    sending: false,
    closing: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    currentNo = (options?.no ?? '').trim();
    if (!currentNo) this.setData({ loading: false, notFound: true });
  },

  onShow() {
    if (!currentNo) return;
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
      void this.loadDetail(true);
    } else {
      void this.loadDetail(false);
    }
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadDetail(false).finally(() => wx.stopPullDownRefresh());
  },

  async loadDetail(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const detail = await request<PortalTicketDetailDto>(
        `/api/portal/tickets/${encodeURIComponent(currentNo)}`,
      );
      const ticket = mapTicket(detail.ticket);
      const logs = (detail.logs ?? [])
        .filter((log) => !log.isInternal)
        .map(mapLog);
      this.setData({
        ticket,
        logs,
        loading: false,
        error: '',
        notFound: false,
      });
    } catch (error) {
      const notFound =
        error instanceof ApiError && (error.status === 404 || error.code === 80001);
      this.setData({
        loading: false,
        notFound,
        error: notFound ? '' : getErrorMessage(error),
      });
    }
  },

  onRetry() {
    void this.loadDetail(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.redirectTo({ url: '/pkg-content/pages/service/index' });
  },

  onCopyNo() {
    if (!currentNo) return;
    wx.setClipboardData({ data: currentNo, success: () => showToast('工单号已复制') });
  },

  onPreviewImage(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index ?? 0);
    const ticket = this.data.ticket as TicketView | null;
    if (ticket) previewImages(ticket.images, index);
  },

  onReplyInput(e: WechatMiniprogram.Input) {
    this.setData({ replyText: e.detail.value ?? '' });
  },

  async onSendReply() {
    if (this.data.sending) return;
    const content = String(this.data.replyText ?? '').trim();
    if (!content) {
      showToast('请输入回复内容');
      return;
    }
    if (content.length > 500) {
      showToast('回复内容不能超过 500 字');
      return;
    }
    this.setData({ sending: true });
    try {
      await request<unknown>(`/api/portal/tickets/${encodeURIComponent(currentNo)}/replies`, {
        method: 'POST',
        data: { content, internal: false, closeAfter: false },
      });
      this.setData({ sending: false, replyText: '' });
      showSuccess('已发送');
      await this.loadDetail(false);
    } catch (error) {
      this.setData({ sending: false });
      showError(error);
    }
  },

  async onCloseTicket() {
    if (this.data.closing) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '关闭工单',
        content: '确定关闭该工单吗？关闭后无法继续回复。',
        confirmText: '关闭工单',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ closing: true });
    try {
      await request<unknown>(`/api/portal/tickets/${encodeURIComponent(currentNo)}/close`, {
        method: 'POST',
        data: { reason: '用户关闭' },
      });
      this.setData({ closing: false });
      showSuccess('工单已关闭');
      await this.loadDetail(false);
    } catch (error) {
      this.setData({ closing: false });
      showError(error);
    }
  },
});
