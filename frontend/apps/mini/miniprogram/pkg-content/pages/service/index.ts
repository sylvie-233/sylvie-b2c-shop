import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type {
  CscConfigDto,
  PagePortalTicketDto,
  PortalTicketDto,
  TicketCreateRequest,
} from '../../../types/api';
import { formatDateTime } from '../../../utils/format';
import { goHelp, navigateTo, ROUTES } from '../../../utils/navigate';

interface TicketView {
  ticketNo: string;
  typeText: string;
  statusText: string;
  status: number;
  description: string;
  createdAtText: string;
}

const TICKET_TYPES = [
  { value: 0, label: '投诉' },
  { value: 1, label: '咨询' },
  { value: 2, label: '建议' },
];

let pageOrderNo = '';
let loginPrompted = false;

function mapTicket(item: PortalTicketDto): TicketView {
  return {
    ticketNo: item.ticketNo,
    typeText: item.typeText || '工单',
    statusText: item.statusText || '',
    status: item.status,
    description: item.description || '',
    createdAtText: formatDateTime(item.createdAt),
  };
}

Page({
  data: {
    orderNo: '',
    config: null as CscConfigDto | null,
    configLoading: true,
    configError: '',
    loggedIn: false,
    ticketsLoading: false,
    ticketsError: '',
    tickets: [] as TicketView[],
    ticketTypes: TICKET_TYPES,
    createVisible: false,
    ticketType: 0,
    ticketOrderNo: '',
    description: '',
    contact: '',
    images: [] as string[],
    submitting: false,
    formError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    pageOrderNo = (options?.orderNo ?? '').trim();
    this.setData({ orderNo: pageOrderNo, ticketOrderNo: pageOrderNo });
    void this.loadConfig();
  },

  onShow() {
    const loggedIn = isLoggedIn();
    this.setData({ loggedIn });
    if (loggedIn) {
      void this.loadTickets();
    } else {
      this.setData({ tickets: [], ticketsError: '' });
    }
  },

  onPullDownRefresh() {
    const tasks: Array<Promise<void>> = [this.loadConfig()];
    if (isLoggedIn()) tasks.push(this.loadTickets());
    void Promise.all(tasks).finally(() => wx.stopPullDownRefresh());
  },

  async loadConfig() {
    this.setData({ configLoading: !this.data.config });
    try {
      const config = await request<CscConfigDto>('/api/portal/csc/config', { auth: false });
      this.setData({ config, configLoading: false, configError: '' });
    } catch (error) {
      this.setData({ configLoading: false, configError: getErrorMessage(error) });
    }
  },

  async loadTickets() {
    if (!isLoggedIn()) return;
    this.setData({ ticketsLoading: true, ticketsError: '' });
    try {
      const data = await request<PagePortalTicketDto>('/api/portal/tickets', {
        params: { page: 1, size: 20 },
      });
      this.setData({
        tickets: (data.list ?? []).map(mapTicket),
        ticketsLoading: false,
      });
    } catch (error) {
      this.setData({ ticketsLoading: false, ticketsError: getErrorMessage(error) });
    }
  },

  onRetryConfig() {
    void this.loadConfig();
  },

  onRetryTickets() {
    void this.loadTickets();
  },

  onCopyOrderNo() {
    if (!pageOrderNo) return;
    wx.setClipboardData({ data: pageOrderNo, success: () => showToast('订单号已复制') });
  },

  onCallPhone() {
    const phone = this.data.config?.servicePhone;
    if (!phone) return;
    wx.makePhoneCall({ phoneNumber: phone, fail: () => undefined });
  },

  onGoHelp() {
    goHelp();
  },

  onGoLogin() {
    ensureLogin();
  },

  onOpenCreate() {
    if (!this.data.loggedIn) {
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      } else {
        ensureLogin();
      }
      return;
    }
    this.setData({
      createVisible: true,
      ticketType: 0,
      ticketOrderNo: pageOrderNo,
      description: '',
      contact: '',
      images: [],
      submitting: false,
      formError: '',
    });
  },

  onCloseCreate() {
    if (this.data.submitting) return;
    this.setData({ createVisible: false });
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onTypeTap(e: WechatMiniprogram.TouchEvent) {
    const type = Number(e.currentTarget.dataset.type ?? 0);
    this.setData({ ticketType: type, formError: '' });
  },

  onOrderNoInput(e: WechatMiniprogram.Input) {
    this.setData({ ticketOrderNo: e.detail.value ?? '' });
  },

  onDescriptionInput(e: WechatMiniprogram.Input) {
    this.setData({ description: e.detail.value ?? '', formError: '' });
  },

  onContactInput(e: WechatMiniprogram.Input) {
    this.setData({ contact: e.detail.value ?? '', formError: '' });
  },

  onImagesChange(e: WechatMiniprogram.CustomEvent<{ images: string[] }>) {
    this.setData({ images: e.detail?.images ?? [] });
  },

  async onCreateSubmit() {
    if (this.data.submitting) return;
    if (!isLoggedIn()) {
      this.setData({ createVisible: false });
      ensureLogin();
      return;
    }
    const description = String(this.data.description ?? '').trim();
    const contact = String(this.data.contact ?? '').trim();
    const images = this.data.images as string[];
    if (!description) {
      this.setData({ formError: '请填写问题描述' });
      return;
    }
    if (description.length > 500) {
      this.setData({ formError: '问题描述不能超过 500 字' });
      return;
    }
    if (!contact) {
      this.setData({ formError: '请填写联系方式' });
      return;
    }
    if (contact.length > 64) {
      this.setData({ formError: '联系方式不能超过 64 个字符' });
      return;
    }
    if (images.length > 5) {
      this.setData({ formError: '图片最多 5 张' });
      return;
    }
    const body: TicketCreateRequest = {
      type: Number(this.data.ticketType) || 0,
      orderNo: String(this.data.ticketOrderNo ?? '').trim(),
      description,
      contact,
      images,
    };
    this.setData({ submitting: true, formError: '' });
    try {
      const ticket = await request<PortalTicketDto>('/api/portal/tickets', {
        method: 'POST',
        data: body,
      });
      this.setData({ submitting: false, createVisible: false });
      showSuccess('工单已提交');
      wx.redirectTo({
        url: `${ROUTES.ticketDetail}?no=${encodeURIComponent(ticket.ticketNo)}`,
      });
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, formError: message });
      showError(error);
    }
  },

  onTicketTap(e: WechatMiniprogram.TouchEvent) {
    const no = String(e.currentTarget.dataset.no ?? '');
    if (!no) return;
    navigateTo(`${ROUTES.ticketDetail}?no=${encodeURIComponent(no)}`);
  },
});
