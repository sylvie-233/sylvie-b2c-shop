import { ensureLogin } from '../../../services/auth';
import { syncCartBadge } from '../../../services/cart';
import {
  ApiError,
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type {
  AfterSaleListItemDto,
  InvoiceDto,
  OrderDetailDto,
  OrderItemDetailDto,
  PageAfterSaleListItemDto,
  RebuyResponse,
} from '../../../types/api';
import {
  INVOICE_STATUS,
  INVOICE_TYPES,
  PAYMENT_CHANNEL_LABELS,
  getAfterSaleStatusMeta,
  getAfterSaleTypeMeta,
  getOrderStatusMeta,
} from '../../../utils/constants';
import {
  formatCountdown,
  formatDateTime,
  formatMoney,
  formatSpecValues,
  remainingMs,
  yuanToCents,
} from '../../../utils/format';
import {
  goProduct,
  goService,
  navigateTo,
  ROUTES,
} from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface ItemView {
  id: number;
  productId: number;
  productName: string;
  skuName: string;
  specText: string;
  image: string;
  price: string;
  originalPrice: string;
  quantity: number;
  payAmount: string;
  payAmountText: string;
  refundedQty: number;
  refundedAmountText: string;
  reviewed: boolean;
  canAfterSale: boolean;
  canReview: boolean;
  activeAfterSale: boolean;
}

interface AfterSaleView {
  afterSaleNo: string;
  typeLabel: string;
  typeTone: string;
  statusLabel: string;
  statusTone: string;
  productName: string;
  skuName: string;
  applyAmountText: string;
  quantity: number;
  createdAtText: string;
}

interface LogView {
  key: number;
  timeText: string;
  title: string;
  operator: string;
  reason: string;
}

interface DeliveryView {
  id: number;
  companyName: string;
  trackingNo: string;
  deliveredAtText: string;
}

interface InvoiceView {
  invoiceNo: string;
  typeLabel: string;
  title: string;
  amountText: string;
  statusLabel: string;
  statusTone: string;
  email: string;
  invoicedAtText: string;
}

interface OrderDetailView {
  orderNo: string;
  orderStatus: number;
  statusLabel: string;
  statusTone: string;
  statusIcon: string;
  payStatus: number;
  payMethod: number;
  payMethodLabel: string;
  payAmount: string;
  payAmountText: string;
  goodsAmountText: string;
  freightAmountText: string;
  couponAmountText: string;
  pointAmountText: string;
  extraDiscountText: string;
  refundedAmountText: string;
  payDeadline: string;
  createdAtText: string;
  paidAtText: string;
  deliveredAtText: string;
  receivedAtText: string;
  finishedAtText: string;
  cancelledAtText: string;
  cancelReason: string;
  buyerRemark: string;
  extendCount: number;
  totalQuantity: number;
  receiverName: string;
  receiverPhone: string;
  receiverFullAddress: string;
  hasReceiver: boolean;
  items: ItemView[];
  afterSales: AfterSaleView[];
  logs: LogView[];
  deliveries: DeliveryView[];
  invoice: InvoiceView | null;
  hasInvoice: boolean;
  canApplyInvoice: boolean;
  invoices: InvoiceDto | null;
  paymentNo: string;
}

const STATUS_ICON: Record<number, string> = {
  0: 'clock',
  1: 'package',
  2: 'truck',
  3: 'check-circle',
  4: 'receipt',
  5: 'refresh',
};

let currentOrderNo = '';
let currentAfterSales: AfterSaleListItemDto[] = [];
let inited = false;
let loginPrompted = false;
let paidToastShown = false;
let countdownTimer: ReturnType<typeof setInterval> | null = null;

function clearCountdown(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function orderStatusLabel(status: number): string {
  return getOrderStatusMeta(status).label;
}

function canApplyAfterSaleForItem(
  order: OrderDetailDto,
  item: OrderItemDetailDto,
  itemRecords: AfterSaleListItemDto[],
): boolean {
  if (order.orderStatus === 0 || order.orderStatus === 4 || order.orderStatus === 5) return false;
  if (item.refundedQty >= item.quantity) return false;
  if (itemRecords.some((record) => record.status >= 0 && record.status <= 4)) return false;
  if (itemRecords.length >= 2) return false;

  if (order.orderStatus === 1 || order.orderStatus === 2) return true;
  if (order.orderStatus === 3) {
    if (!order.finishedAt) return true;
    const finishedMs = new Date(order.finishedAt).getTime();
    if (!Number.isFinite(finishedMs)) return true;
    return Date.now() - finishedMs <= 7 * 24 * 60 * 60 * 1000;
  }
  return false;
}

function buildOrderView(order: OrderDetailDto): OrderDetailView {
  const meta = getOrderStatusMeta(order.orderStatus);
  const status = order.orderStatus;
  const itemRecordsByItem = new Map<number, AfterSaleListItemDto[]>();
  for (const record of currentAfterSales) {
    if (record.orderNo !== order.orderNo) continue;
    const bucket = itemRecordsByItem.get(record.orderItemId) ?? [];
    bucket.push(record);
    itemRecordsByItem.set(record.orderItemId, bucket);
  }

  const items: ItemView[] = (order.items ?? []).map((item) => {
    const records = itemRecordsByItem.get(item.id) ?? [];
    const canReview =
      order.orderStatus === 3 && !item.reviewed && (item.refundedQty ?? 0) < item.quantity;
    const originalCents = yuanToCents(item.originalPrice);
    const priceCents = yuanToCents(item.price);
    return {
      id: item.id,
      productId: item.productId,
      productName: item.productName || '',
      skuName: item.skuName || '',
      specText: formatSpecValues(item.specValues) || item.skuName || '',
      image: resolveMediaUrl(item.imageUrl),
      price: item.price || '0.00',
      originalPrice: originalCents > priceCents && originalCents > 0 ? item.originalPrice : '',
      quantity: item.quantity ?? 0,
      payAmount: item.payAmount || '0.00',
      payAmountText: formatMoney(item.payAmount || '0.00'),
      refundedQty: item.refundedQty ?? 0,
      refundedAmountText:
        yuanToCents(item.refundedAmount) > 0 ? formatMoney(item.refundedAmount) : '',
      reviewed: Boolean(item.reviewed),
      canAfterSale: canApplyAfterSaleForItem(order, item, records),
      canReview,
      activeAfterSale: records.some((record) => record.status >= 0 && record.status <= 4),
    };
  });

  const afterSales: AfterSaleView[] = currentAfterSales
    .filter((record) => record.orderNo === order.orderNo)
    .map((record) => {
      const statusMeta = getAfterSaleStatusMeta(record.status);
      const typeMeta = getAfterSaleTypeMeta(record.type);
      return {
        afterSaleNo: record.afterSaleNo,
        typeLabel: typeMeta.label,
        typeTone: typeMeta.tone,
        statusLabel: statusMeta.label,
        statusTone: statusMeta.tone,
        productName: record.productName || '',
        skuName: record.skuName || '',
        applyAmountText: formatMoney(record.applyAmount || '0.00'),
        quantity: record.quantity ?? 0,
        createdAtText: formatDateTime(record.createdAt),
      };
    });

  const logs: LogView[] = (order.statusLogs ?? []).map((log, index) => ({
    key: index,
    timeText: formatDateTime(log.createdAt),
    title: log.action || orderStatusLabel(log.toStatus),
    operator: log.operatorName || '',
    reason: log.reason || '',
  }));

  const deliveries: DeliveryView[] = (order.deliveries ?? []).map((delivery) => ({
    id: delivery.id,
    companyName: delivery.companyName || '快递公司',
    trackingNo: delivery.trackingNo || '',
    deliveredAtText: delivery.deliveredAt ? formatDateTime(delivery.deliveredAt) : '',
  }));

  const discountCents = yuanToCents(order.discountAmount);
  const couponCents = yuanToCents(order.couponAmount);
  const pointCents = yuanToCents(order.pointAmount);
  const extraDiscountCents = Math.max(0, discountCents - couponCents - pointCents);

  const receiver = order.receiver;
  const receiverFullAddress = receiver
    ? `${receiver.province ?? ''}${receiver.city ?? ''}${receiver.district ?? ''}${receiver.address ?? ''}`
    : '';

  let invoiceView: InvoiceView | null = null;
  if (order.invoice) {
    const invoiceStatus = INVOICE_STATUS[order.invoice.status] ?? { label: '待开票', tone: 'warning' };
    invoiceView = {
      invoiceNo: order.invoice.invoiceNo || '',
      typeLabel: INVOICE_TYPES[order.invoice.type] ?? '发票',
      title: order.invoice.title || '',
      amountText: formatMoney(order.invoice.amount || '0.00'),
      statusLabel: invoiceStatus.label,
      statusTone: invoiceStatus.tone,
      email: order.invoice.email || '',
      invoicedAtText: order.invoice.invoicedAt ? formatDateTime(order.invoice.invoicedAt) : '',
    };
  }

  const canApplyInvoice =
    !order.invoice &&
    order.orderStatus === 3 &&
    (order.payStatus === 1 || order.payStatus === 3);

  const totalQuantity = (order.items ?? []).reduce((sum, item) => sum + Math.max(0, item.quantity), 0);

  return {
    orderNo: order.orderNo,
    orderStatus: order.orderStatus,
    statusLabel: meta.label,
    statusTone: meta.tone,
    statusIcon: STATUS_ICON[status] ?? 'receipt',
    payStatus: order.payStatus,
    payMethod: order.payMethod ?? 0,
    payMethodLabel: PAYMENT_CHANNEL_LABELS[order.payMethod ?? 0] ?? '未支付',
    payAmount: order.payAmount || '0.00',
    payAmountText: formatMoney(order.payAmount || '0.00'),
    goodsAmountText: formatMoney(order.goodsAmount || '0.00'),
    freightAmountText: formatMoney(order.freightAmount || '0.00'),
    couponAmountText: formatMoney(order.couponAmount || '0.00'),
    pointAmountText: formatMoney(order.pointAmount || '0.00'),
    extraDiscountText: extraDiscountCents > 0 ? formatMoney(order.discountAmount) : '',
    refundedAmountText:
      yuanToCents(order.refundedAmount) > 0 ? formatMoney(order.refundedAmount) : '',
    payDeadline: order.payDeadline || '',
    createdAtText: formatDateTime(order.createdAt),
    paidAtText: order.paidAt ? formatDateTime(order.paidAt) : '',
    deliveredAtText: order.deliveredAt ? formatDateTime(order.deliveredAt) : '',
    receivedAtText: order.receivedAt ? formatDateTime(order.receivedAt) : '',
    finishedAtText: order.finishedAt ? formatDateTime(order.finishedAt) : '',
    cancelledAtText: order.cancelledAt ? formatDateTime(order.cancelledAt) : '',
    cancelReason: order.cancelReason || '',
    buyerRemark: order.buyerRemark || '',
    extendCount: order.extendCount ?? 0,
    totalQuantity,
    receiverName: receiver?.name || '',
    receiverPhone: receiver?.phone || '',
    receiverFullAddress,
    hasReceiver: Boolean(receiver),
    items,
    afterSales,
    logs,
    deliveries,
    invoice: invoiceView,
    hasInvoice: Boolean(invoiceView),
    canApplyInvoice,
    invoices: order.invoice ?? null,
    paymentNo: order.payment?.paymentNo || '',
  };
}

function parseOrderNo(options: Record<string, string | undefined>): string {
  return (options?.orderNo ?? '').trim();
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    notFound: false,
    orderNo: '',
    order: null as OrderDetailDto | null,
    view: null as OrderDetailView | null,
    countdownText: '',
    pendingKey: '',
    logisticsVisible: false,
    invoiceVisible: false,
    invoiceType: 1,
    invoiceTitle: '',
    invoiceTaxNo: '',
    invoiceEmail: '',
    invoiceSubmitting: false,
    paidFlag: false,
    bottomBarVisible: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    paidToastShown = false;
    currentAfterSales = [];
    currentOrderNo = parseOrderNo(options);
    const paidFlag = options?.paid === '1';
    this.setData({ orderNo: currentOrderNo, paidFlag });
    if (!currentOrderNo) {
      this.setData({ loading: false, notFound: true });
    }
  },

  onShow() {
    if (!currentOrderNo) return;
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
      void this.loadOrder(true);
    } else {
      void this.loadOrder(false);
    }
  },

  onHide() {
    clearCountdown();
  },

  onUnload() {
    clearCountdown();
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadOrder(false).finally(() => wx.stopPullDownRefresh());
  },

  async loadOrder(showSkeleton: boolean) {
    if (!currentOrderNo || !isLoggedIn()) return;
    if (showSkeleton) this.setData({ loading: true, error: '', notFound: false });
    try {
      const [orderResult, afterSalesResult] = await Promise.allSettled([
        request<OrderDetailDto>(`/api/portal/orders/${encodeURIComponent(currentOrderNo)}`),
        request<PageAfterSaleListItemDto>('/api/portal/after-sales', {
          params: { page: 1, size: 100 },
        }),
      ]);

      if (orderResult.status === 'rejected') throw orderResult.reason;
      const order = orderResult.value;
      currentAfterSales =
        afterSalesResult.status === 'fulfilled' ? afterSalesResult.value.list ?? [] : [];

      const view = buildOrderView(order);
      const bottomBarVisible =
        order.orderStatus === 0 ||
        order.orderStatus === 2 ||
        order.orderStatus === 3 ||
        order.orderStatus === 4 ||
        order.orderStatus === 5;
      this.setData({
        order,
        view,
        loading: false,
        error: '',
        notFound: false,
        bottomBarVisible,
      });

      if (this.data.paidFlag && !paidToastShown && (order.payStatus === 1 || order.payStatus === 3)) {
        paidToastShown = true;
        showSuccess('支付成功');
      }

      if (order.orderStatus === 0) {
        this.startCountdown(order.payDeadline || '');
      } else {
        clearCountdown();
        if (this.data.countdownText) this.setData({ countdownText: '' });
      }
    } catch (error) {
      const notFound =
        error instanceof ApiError &&
        (error.status === 404 || error.code === 40001 || error.code === 40005);
      if (showSkeleton || !this.data.order) {
        this.setData({
          loading: false,
          notFound,
          error: notFound ? '' : getErrorMessage(error),
        });
      } else {
        showToast(getErrorMessage(error));
      }
    }
  },

  startCountdown(deadline: string) {
    clearCountdown();
    if (!deadline) {
      this.setData({ countdownText: '' });
      return;
    }
    const tick = () => {
      const ms = remainingMs(deadline);
      if (ms <= 0) {
        clearCountdown();
        this.setData({ countdownText: '00:00:00' });
        return;
      }
      this.setData({ countdownText: formatCountdown(ms) });
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  },

  onRetry() {
    void this.loadOrder(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onGoOrders() {
    navigateTo(ROUTES.orderList);
  },

  onGoHome() {
    wx.switchTab({ url: ROUTES.home });
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onCopyOrderNo() {
    if (!currentOrderNo) return;
    wx.setClipboardData({
      data: currentOrderNo,
      success: () => showToast('订单号已复制'),
    });
  },

  onCopyTracking(e: WechatMiniprogram.TouchEvent) {
    const no = String(e.currentTarget.dataset.no ?? '');
    if (!no) return;
    wx.setClipboardData({
      data: no,
      success: () => showToast('运单号已复制'),
    });
  },

  onServiceTap() {
    goService(currentOrderNo);
  },

  onProductTap(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.productId ?? 0);
    if (productId) goProduct(productId);
  },

  onPayTap() {
    if (!currentOrderNo) return;
    navigateTo(`${ROUTES.pay}?orderNo=${encodeURIComponent(currentOrderNo)}`);
  },

  async onCancelTap() {
    if (this.data.pendingKey) return;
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
    this.setData({ pendingKey: 'cancel' });
    try {
      await request<{ orderNo: string; orderStatus: number }>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}/cancel`,
        { method: 'POST', data: { reason: '用户取消' } },
      );
      showSuccess('订单已取消');
      void syncCartBadge();
      await this.loadOrder(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onConfirmTap() {
    if (this.data.pendingKey) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '确认收货',
        content: '请确认已收到商品且无问题。',
        confirmText: '确认收货',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ pendingKey: 'confirm' });
    try {
      await request<{ orderNo: string; orderStatus: number }>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}/confirm`,
        { method: 'POST' },
      );
      showSuccess('已确认收货');
      await this.loadOrder(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onExtendTap() {
    if (this.data.pendingKey) return;
    this.setData({ pendingKey: 'extend' });
    try {
      await request<OrderDetailDto>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}/extend-receipt`,
        { method: 'POST' },
      );
      showSuccess('已延长收货');
      await this.loadOrder(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  async onRebuyTap() {
    if (this.data.pendingKey) return;
    this.setData({ pendingKey: 'rebuy' });
    try {
      const result = await request<RebuyResponse>(
        `/api/portal/orders/${encodeURIComponent(currentOrderNo)}/rebuy`,
        { method: 'POST' },
      );
      void syncCartBadge();
      const added = result.addedCount ?? 0;
      const skipped = result.skipped ?? [];
      if (added > 0) {
        wx.showModal({
          title: '已加入购物车',
          content:
            `已加入 ${added} 件商品` +
            (skipped.length > 0 ? `，${skipped.length} 件未能加入` : ''),
          confirmText: '去购物车',
          cancelText: '继续浏览',
          success: (res) => {
            if (res.confirm) wx.switchTab({ url: ROUTES.cart });
          },
        });
      } else if (skipped.length > 0) {
        showToast(`未能加入：${skipped[0]?.productName ?? '商品'}（${skipped[0]?.reason ?? '不可购买'}）`);
      } else {
        showToast('订单中没有可再次购买的商品');
      }
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  onLogisticsTap() {
    this.setData({ logisticsVisible: true });
  },

  onLogisticsClose() {
    this.setData({ logisticsVisible: false });
  },

  onViewAfterSale(e: WechatMiniprogram.TouchEvent) {
    const no = String(e.currentTarget.dataset.no ?? '');
    if (!no) return;
    navigateTo(`${ROUTES.afterSaleDetail}?no=${encodeURIComponent(no)}`);
  },

  onGoAfterSaleList() {
    navigateTo(ROUTES.afterSaleList);
  },

  onApplyAfterSale(e: WechatMiniprogram.TouchEvent) {
    const itemId = Number(e.currentTarget.dataset.itemId ?? 0);
    if (!itemId) return;
    navigateTo(
      `${ROUTES.afterSaleApply}?orderNo=${encodeURIComponent(currentOrderNo)}&orderItemId=${itemId}`,
    );
  },

  onCreateReview(e: WechatMiniprogram.TouchEvent) {
    const itemId = Number(e.currentTarget.dataset.itemId ?? 0);
    if (!itemId) return;
    navigateTo(
      `${ROUTES.reviewCreate}?orderNo=${encodeURIComponent(currentOrderNo)}&orderItemId=${itemId}`,
    );
  },

  onInvoiceOpen() {
    this.setData({
      invoiceVisible: true,
      invoiceType: 1,
      invoiceTitle: '',
      invoiceTaxNo: '',
      invoiceEmail: '',
      invoiceSubmitting: false,
    });
  },

  onInvoiceClose() {
    if (this.data.invoiceSubmitting) return;
    this.setData({ invoiceVisible: false });
  },

  onInvoiceTypeTap(e: WechatMiniprogram.TouchEvent) {
    const type = Number(e.currentTarget.dataset.type ?? 1);
    this.setData({ invoiceType: type });
  },

  onInvoiceTitleInput(e: WechatMiniprogram.Input) {
    this.setData({ invoiceTitle: e.detail.value ?? '' });
  },

  onInvoiceTaxInput(e: WechatMiniprogram.Input) {
    this.setData({ invoiceTaxNo: e.detail.value ?? '' });
  },

  onInvoiceEmailInput(e: WechatMiniprogram.Input) {
    this.setData({ invoiceEmail: e.detail.value ?? '' });
  },

  async onInvoiceSubmit() {
    if (this.data.invoiceSubmitting) return;
    const type = Number(this.data.invoiceType) || 1;
    const title = String(this.data.invoiceTitle ?? '').trim();
    const taxNo = String(this.data.invoiceTaxNo ?? '').trim();
    const email = String(this.data.invoiceEmail ?? '').trim();
    if (!title) {
      showToast('请填写发票抬头');
      return;
    }
    if (title.length > 128) {
      showToast('发票抬头不能超过 128 个字符');
      return;
    }
    if (type === 2 && !taxNo) {
      showToast('企业发票需填写税号');
      return;
    }
    if (taxNo.length > 32) {
      showToast('税号不能超过 32 个字符');
      return;
    }
    if (!email) {
      showToast('请填写接收发票的邮箱');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('请输入正确的邮箱地址');
      return;
    }
    this.setData({ invoiceSubmitting: true });
    try {
      await request<InvoiceDto>(`/api/portal/orders/${encodeURIComponent(currentOrderNo)}/invoice`, {
        method: 'POST',
        data: { type, title, taxNo: type === 2 ? taxNo : '', email },
      });
      this.setData({ invoiceSubmitting: false, invoiceVisible: false });
      showSuccess('发票申请已提交');
      await this.loadOrder(false);
    } catch (error) {
      this.setData({ invoiceSubmitting: false });
      showError(error);
    }
  },
});
