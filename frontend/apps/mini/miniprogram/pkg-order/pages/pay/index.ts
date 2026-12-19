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
import { trackOrderEvent } from '../../../services/track';
import type { OrderDetailDto, PaymentDto } from '../../../types/api';
import {
  formatCountdown,
  formatDateTime,
  formatMoney,
  formatSpecValues,
  remainingMs,
} from '../../../utils/format';
import { goOrderDetail, navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface PayItemView {
  key: string;
  image: string;
  name: string;
  specText: string;
  quantity: number;
}

interface PayOrderView {
  orderNo: string;
  payAmount: string;
  payAmountText: string;
  createdAtText: string;
  payDeadline: string;
  totalQuantity: number;
  items: PayItemView[];
}

let countdownTimer: ReturnType<typeof setInterval> | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let currentOrderNo = '';
let pageLoaded = false;
let redirecting = false;

function clearTimers(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

function buildOrderView(order: OrderDetailDto): PayOrderView {
  const items: PayItemView[] = (order.items ?? []).slice(0, 3).map((item, index) => ({
    key: String(item.id ?? index),
    image: resolveMediaUrl(item.imageUrl),
    name: item.productName || '',
    specText: formatSpecValues(item.specValues) || item.skuName || '',
    quantity: item.quantity,
  }));
  const totalQuantity = (order.items ?? []).reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  return {
    orderNo: order.orderNo,
    payAmount: order.payAmount || '0.00',
    payAmountText: formatMoney(order.payAmount || '0.00'),
    createdAtText: formatDateTime(order.createdAt),
    payDeadline: order.payDeadline || '',
    totalQuantity,
    items,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    notFound: false,
    orderNo: '',
    order: null as OrderDetailDto | null,
    view: null as PayOrderView | null,
    payment: null as PaymentDto | null,
    countdownText: '',
    expired: false,
    creating: false,
    paying: false,
    checking: false,
    paymentLabel: '微信支付',
  },

  onLoad(options: Record<string, string | undefined>) {
    redirecting = false;
    pageLoaded = false;
    const orderNo = (options?.orderNo ?? '').trim();
    currentOrderNo = orderNo;
    this.setData({ orderNo });
    if (!orderNo) {
      this.setData({ loading: false, notFound: true });
      return;
    }
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      ensureLogin();
      return;
    }
    void this.loadOrder(true);
  },

  onShow() {
    if (this.data.needLogin && isLoggedIn()) {
      this.setData({ needLogin: false, loading: true });
      void this.loadOrder(true);
      return;
    }
    if (isLoggedIn() && pageLoaded && currentOrderNo) {
      const order = this.data.order as OrderDetailDto | null;
      if (order && order.orderStatus === 0) {
        if (this.data.expired) void this.refreshOrder(false);
        this.startCountdown();
      }
    }
  },

  onHide() {
    clearTimers();
  },

  onUnload() {
    clearTimers();
  },

  async loadOrder(showSkeleton: boolean) {
    if (!currentOrderNo) return;
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const order = await request<OrderDetailDto>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}`,
      );
      pageLoaded = true;
      await this.applyOrder(order);
    } catch (error) {
      const notFound =
        error instanceof ApiError &&
        (error.status === 404 || error.code === 40001 || error.code === 40005);
      this.setData({
        loading: false,
        notFound,
        error: notFound ? '' : getErrorMessage(error),
      });
    }
  },

  async applyOrder(order: OrderDetailDto): Promise<void> {
    const view = buildOrderView(order);
    const status = order.orderStatus;
    if (status !== 0 && status !== 4) {
      if (!redirecting) {
        redirecting = true;
        clearTimers();
        const paid = order.payStatus === 1 || order.payStatus === 3;
        if (paid) {
          trackOrderEvent(3, order.orderNo);
          showSuccess('支付成功');
        }
        wx.redirectTo({ url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(order.orderNo)}${paid ? '&paid=1' : ''}` });
      }
      return;
    }

    this.setData({
      order,
      view,
      loading: false,
      error: '',
      notFound: false,
    });

    if (status === 4) {
      clearTimers();
      this.setData({ countdownText: '', expired: false, paying: false });
      return;
    }

    // 恢复待支付支付单
    let payment = this.data.payment as PaymentDto | null;
    if (!payment && order.payment && order.payment.status === 0 && order.payment.paymentNo) {
      try {
        const detail = await request<PaymentDto>(
          `/api/portal/payments/${encodeURIComponent(order.payment.paymentNo)}`,
        );
        if (detail.status === 0) {
          payment = detail;
          this.setData({ payment });
        }
      } catch {
        // 恢复失败时允许重新发起支付
      }
    }

    this.startCountdown();
  },

  startCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    const order = this.data.order as OrderDetailDto | null;
    if (!order || order.orderStatus !== 0 || !order.payDeadline) {
      if (order && order.orderStatus === 0 && !order.payDeadline) {
        this.setData({ countdownText: '', expired: false });
      }
      return;
    }
    const deadline = order.payDeadline;
    const tick = () => {
      const ms = remainingMs(deadline);
      if (ms <= 0) {
        if (countdownTimer) {
          clearInterval(countdownTimer);
          countdownTimer = null;
        }
        this.setData({ countdownText: '00:00:00', expired: true, paying: false });
        return;
      }
      this.setData({ countdownText: formatCountdown(ms), expired: false });
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  },

  onRetry() {
    pageLoaded = false;
    void this.loadOrder(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onGoHome() {
    wx.switchTab({ url: ROUTES.home });
  },

  onGoOrders() {
    navigateTo(ROUTES.orderList);
  },

  onCopyOrderNo() {
    const orderNo = this.data.orderNo;
    if (!orderNo) return;
    wx.setClipboardData({
      data: orderNo,
      success: () => showToast('订单号已复制'),
    });
  },

  async createPayment(): Promise<PaymentDto | null> {
    const created = await request<PaymentDto>('/api/portal/payments', {
      method: 'POST',
      data: { orderNo: currentOrderNo, channel: 1, tradeType: 1 },
    });
    this.setData({ payment: created });
    return created;
  },

  async onConfirmPay() {
    if (this.data.creating || this.data.paying) return;
    const order = this.data.order as OrderDetailDto | null;
    if (!order || order.orderStatus !== 0) return;
    if (this.data.expired) {
      showToast('订单已超过支付时限');
      void this.refreshOrder(false);
      return;
    }

    this.setData({ creating: true });
    try {
      let payment = this.data.payment as PaymentDto | null;
      if (!payment || payment.status !== 0) {
        payment = await this.createPayment();
      }
      if (!payment) return;
      if (payment.status === 1) {
        await this.handlePaid();
        return;
      }
      if (payment.status === 2) {
        this.setData({ creating: false, payment: null });
        showToast('支付单已关闭，请重新点击支付');
        return;
      }
      this.setData({ creating: false, paying: true });
      if (payment.mock) {
        await request<PaymentDto>(
          `/api/portal/payments/${encodeURIComponent(payment.paymentNo)}/mock-pay`,
          { method: 'POST' },
        );
        this.pollOrderUntilPaid(payment.paymentNo, 0);
        return;
      }
      await this.payWithWechat(payment);
    } catch (error) {
      this.setData({ creating: false, paying: false });
      showError(error);
      void this.refreshOrder(false);
    }
  },

  async payWithWechat(payment: PaymentDto): Promise<void> {
    const payParams = payment as unknown as {
      timeStamp?: string;
      nonceStr?: string;
      package?: string;
      signType?: string;
      paySign?: string;
    };
    if (payParams.timeStamp && payParams.nonceStr && payParams.package && payParams.paySign) {
      await new Promise<void>((resolve, reject) => {
        wx.requestPayment({
          timeStamp: String(payParams.timeStamp),
          nonceStr: String(payParams.nonceStr),
          package: String(payParams.package),
          signType: (payParams.signType || 'RSA') as 'RSA' | 'MD5' | 'HMAC-SHA256',
          paySign: String(payParams.paySign),
          success: () => resolve(),
          fail: (err) => {
            if (/cancel/i.test(err?.errMsg ?? '')) reject(new Error('已取消支付'));
            else reject(new Error('支付未完成，请重试'));
          },
        });
      }).then(
        () => {
          this.pollOrderUntilPaid(payment.paymentNo, 0);
        },
        (error: Error) => {
          this.setData({ paying: false });
          showToast(error.message || '支付未完成');
        },
      );
      return;
    }

    if (payment.payUrl) {
      wx.setClipboardData({
        data: payment.payUrl,
        success: () => {
          this.setData({ paying: false });
          showToast('支付链接已复制');
        },
      });
      return;
    }
    this.setData({ paying: false });
    showToast('当前支付渠道暂不可用');
  },

  pollOrderUntilPaid(paymentNo: string, attempt: number) {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      try {
        const order = await request<OrderDetailDto>(
          `/api/portal/orders/${encodeURIComponent(currentOrderNo)}`,
        );
        if (order.orderStatus !== 0) {
          clearTimers();
          await this.applyOrder(order);
          return;
        }
        if (attempt >= 20) {
          this.setData({ paying: false });
          showToast('支付结果确认中，请稍后刷新');
          return;
        }
        this.pollOrderUntilPaid(paymentNo, attempt + 1);
      } catch {
        if (attempt >= 20) {
          this.setData({ paying: false });
          showToast('支付结果确认中，请稍后刷新');
          return;
        }
        this.pollOrderUntilPaid(paymentNo, attempt + 1);
      }
    }, 1500);
  },

  async refreshOrder(stopPolling: boolean): Promise<OrderDetailDto | null> {
    if (!currentOrderNo) return null;
    try {
      const order = await request<OrderDetailDto>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}`,
      );
      if (stopPolling) clearTimers();
      await this.applyOrder(order);
      return order;
    } catch (error) {
      showError(error);
      return null;
    }
  },

  async onCheckStatus() {
    if (this.data.checking) return;
    this.setData({ checking: true });
    try {
      const payment = this.data.payment as PaymentDto | null;
      if (payment && payment.status === 0) {
        try {
          await request<PaymentDto>(
            `/api/portal/payments/${encodeURIComponent(payment.paymentNo)}/query`,
            { method: 'POST' },
          );
        } catch {
          // 主动查单失败时继续以订单状态为准
        }
      }
      const order = await request<OrderDetailDto>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}`,
      );
      if (order.orderStatus === 0) {
        showToast('尚未收到支付结果');
      }
      await this.applyOrder(order);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ checking: false, paying: false });
    }
  },

  async handlePaid() {
    clearTimers();
    trackOrderEvent(3, currentOrderNo);
    showSuccess('支付成功');
    if (redirecting) return;
    redirecting = true;
    wx.redirectTo({
      url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(currentOrderNo)}&paid=1`,
    });
  },

  async onCancelOrder() {
    if (this.data.creating || this.data.paying) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消订单',
        content: '确定取消该订单吗？取消后库存与优惠将退回。',
        confirmText: '取消订单',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    try {
      await request<{ orderNo: string; orderStatus: number }>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}/cancel`,
        { method: 'POST', data: { reason: '用户取消' } },
      );
      clearTimers();
      showToast('订单已取消');
      wx.redirectTo({ url: `${ROUTES.orderDetail}?orderNo=${encodeURIComponent(currentOrderNo)}` });
    } catch (error) {
      showError(error);
      void this.refreshOrder(false);
    }
  },

  onViewOrder() {
    if (!currentOrderNo) return;
    goOrderDetail(currentOrderNo);
  },
});
