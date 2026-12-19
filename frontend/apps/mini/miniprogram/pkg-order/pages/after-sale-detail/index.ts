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
import type { AfterSaleDetailDto } from '../../../types/api';
import {
  getAfterSaleStatusMeta,
  getAfterSaleTypeMeta,
  getOrderStatusMeta,
} from '../../../utils/constants';
import { formatDateTime, formatMoney, yuanToCents } from '../../../utils/format';
import { goOrderDetail, navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface LogView {
  key: number;
  timeText: string;
  title: string;
  operator: string;
  remark: string;
}

interface AfterSaleDetailView {
  afterSaleNo: string;
  status: number;
  statusLabel: string;
  statusTone: string;
  type: number;
  typeLabel: string;
  typeTone: string;
  orderNo: string;
  orderStatus: number;
  orderStatusLabel: string;
  orderPayAmountText: string;
  productName: string;
  skuName: string;
  specText: string;
  image: string;
  priceText: string;
  quantity: number;
  applyAmountText: string;
  approvedAmountText: string;
  refundAmountText: string;
  reasonText: string;
  description: string;
  images: string[];
  rejectReason: string;
  closeReason: string;
  returnCompanyName: string;
  returnTrackingNo: string;
  returnShippedAtText: string;
  exchangeCompanyName: string;
  exchangeTrackingNo: string;
  exchangeDeliveredAtText: string;
  appealStatus: number;
  appealText: string;
  appealAtText: string;
  createdAtText: string;
  updatedAtText: string;
  remainingHours: number;
  overdue: boolean;
  logs: LogView[];
  canCancel: boolean;
  canShipBack: boolean;
  canAppeal: boolean;
}

let currentNo = '';
let currentDetail: AfterSaleDetailDto | null = null;
let inited = false;
let loginPrompted = false;

function buildView(detail: AfterSaleDetailDto): AfterSaleDetailView {
  const statusMeta = getAfterSaleStatusMeta(detail.status);
  const typeMeta = getAfterSaleTypeMeta(detail.type);
  const orderStatusMeta = getOrderStatusMeta(detail.order?.orderStatus);
  const logs: LogView[] = (detail.logs ?? []).map((log, index) => ({
    key: index,
    timeText: formatDateTime(log.createdAt),
    title: log.action || getAfterSaleStatusMeta(log.toStatus).label,
    operator: log.operatorName || '',
    remark: log.remark || '',
  }));

  const status = detail.status;
  const canCancel = status === 0 || status === 1;
  const canShipBack =
    (detail.type === 1 || detail.type === 2) && status === 1 && !detail.returnTrackingNo;
  const canAppeal = status === 6 && detail.appealStatus === 0;

  const item = detail.item;
  return {
    afterSaleNo: detail.afterSaleNo,
    status,
    statusLabel: statusMeta.label,
    statusTone: statusMeta.tone,
    type: detail.type,
    typeLabel: typeMeta.label,
    typeTone: typeMeta.tone,
    orderNo: detail.orderNo,
    orderStatus: detail.order?.orderStatus ?? 0,
    orderStatusLabel: orderStatusMeta.label,
    orderPayAmountText: formatMoney(detail.order?.payAmount || '0.00'),
    productName: item?.productName || '',
    skuName: item?.skuName || '',
    specText: item?.skuName || '',
    image: resolveMediaUrl(item?.imageUrl),
    priceText: formatMoney(item?.price || '0.00'),
    quantity: detail.quantity ?? 0,
    applyAmountText: formatMoney(detail.applyAmount || '0.00'),
    approvedAmountText:
      yuanToCents(detail.approvedAmount) > 0 ? formatMoney(detail.approvedAmount) : '',
    refundAmountText: yuanToCents(detail.refundAmount) > 0 ? formatMoney(detail.refundAmount) : '',
    reasonText: detail.reasonText || '',
    description: detail.description || '',
    images: (detail.images ?? []).map((url) => resolveMediaUrl(url)).filter(Boolean),
    rejectReason: detail.rejectReason || '',
    closeReason: detail.closeReason || '',
    returnCompanyName: detail.returnCompanyName || '',
    returnTrackingNo: detail.returnTrackingNo || '',
    returnShippedAtText: detail.returnShippedAt ? formatDateTime(detail.returnShippedAt) : '',
    exchangeCompanyName: detail.exchangeCompanyName || '',
    exchangeTrackingNo: detail.exchangeTrackingNo || '',
    exchangeDeliveredAtText: detail.exchangeDeliveredAt ? formatDateTime(detail.exchangeDeliveredAt) : '',
    appealStatus: detail.appealStatus ?? 0,
    appealText: detail.appealText || '',
    appealAtText: detail.appealAt ? formatDateTime(detail.appealAt) : '',
    createdAtText: formatDateTime(detail.createdAt),
    updatedAtText: formatDateTime(detail.updatedAt),
    remainingHours: detail.remainingHours ?? 0,
    overdue: Boolean(detail.overdue),
    logs,
    canCancel,
    canShipBack,
    canAppeal,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    notFound: false,
    no: '',
    view: null as AfterSaleDetailView | null,
    pendingKey: '',
    shipVisible: false,
    shipCompany: '',
    shipTrackingNo: '',
    appealVisible: false,
    appealReason: '',
    submitting: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    inited = false;
    loginPrompted = false;
    currentDetail = null;
    currentNo = (options?.no ?? '').trim();
    this.setData({ no: currentNo });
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
      const detail = await request<AfterSaleDetailDto>(
        `/api/portal/after-sales/${encodeURIComponent(currentNo)}`,
      );
      currentDetail = detail;
      this.setData({
        view: buildView(detail),
        loading: false,
        error: '',
        notFound: false,
      });
    } catch (error) {
      const notFound =
        error instanceof ApiError &&
        (error.status === 404 || error.code === 60001 || error.code === 60005);
      if (showSkeleton || !this.data.view) {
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

  onRetry() {
    void this.loadDetail(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else navigateTo(ROUTES.afterSaleList);
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onCopyNo() {
    wx.setClipboardData({ data: currentNo, success: () => showToast('售后单号已复制') });
  },

  onCopyTracking(e: WechatMiniprogram.TouchEvent) {
    const no = String(e.currentTarget.dataset.no ?? '');
    if (!no) return;
    wx.setClipboardData({ data: no, success: () => showToast('运单号已复制') });
  },

  onPreviewImage(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index ?? 0);
    const view = this.data.view as AfterSaleDetailView | null;
    if (!view) return;
    previewImages(view.images, index);
  },

  onGoOrder() {
    if (currentDetail?.orderNo) goOrderDetail(currentDetail.orderNo);
  },

  async onCancelTap() {
    if (this.data.pendingKey) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '取消售后',
        content: '确定取消本次售后申请吗？',
        confirmText: '取消申请',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ pendingKey: 'cancel' });
    try {
      await request<unknown>(`/api/portal/after-sales/${encodeURIComponent(currentNo)}/cancel`, {
        method: 'POST',
        data: { reason: '用户取消' },
      });
      showSuccess('售后申请已取消');
      await this.loadDetail(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingKey: '' });
    }
  },

  onOpenShip() {
    this.setData({ shipVisible: true, shipCompany: '', shipTrackingNo: '', submitting: false });
  },

  onCloseShip() {
    if (this.data.submitting) return;
    this.setData({ shipVisible: false });
  },

  onShipCompanyInput(e: WechatMiniprogram.Input) {
    this.setData({ shipCompany: e.detail.value ?? '' });
  },

  onShipTrackingInput(e: WechatMiniprogram.Input) {
    this.setData({ shipTrackingNo: e.detail.value ?? '' });
  },

  async onSubmitShip() {
    if (this.data.submitting) return;
    const companyName = String(this.data.shipCompany ?? '').trim();
    const trackingNo = String(this.data.shipTrackingNo ?? '').trim();
    if (!companyName) {
      showToast('请填写快递公司');
      return;
    }
    if (!trackingNo) {
      showToast('请填写运单号');
      return;
    }
    this.setData({ submitting: true });
    try {
      await request<unknown>(`/api/portal/after-sales/${encodeURIComponent(currentNo)}/ship-back`, {
        method: 'POST',
        data: { companyName, trackingNo },
      });
      this.setData({ submitting: false, shipVisible: false });
      showSuccess('退货物流已提交');
      await this.loadDetail(false);
    } catch (error) {
      this.setData({ submitting: false });
      showError(error);
    }
  },

  onOpenAppeal() {
    this.setData({ appealVisible: true, appealReason: '', submitting: false });
  },

  onCloseAppeal() {
    if (this.data.submitting) return;
    this.setData({ appealVisible: false });
  },

  onAppealInput(e: WechatMiniprogram.Input) {
    this.setData({ appealReason: e.detail.value ?? '' });
  },

  async onSubmitAppeal() {
    if (this.data.submitting) return;
    const reason = String(this.data.appealReason ?? '').trim();
    if (!reason) {
      showToast('请填写申诉理由');
      return;
    }
    if (reason.length > 500) {
      showToast('申诉理由不能超过 500 字');
      return;
    }
    this.setData({ submitting: true });
    try {
      await request<unknown>(`/api/portal/after-sales/${encodeURIComponent(currentNo)}/appeal`, {
        method: 'POST',
        data: { reason },
      });
      this.setData({ submitting: false, appealVisible: false });
      showSuccess('申诉已提交');
      await this.loadDetail(false);
    } catch (error) {
      this.setData({ submitting: false });
      showError(error);
    }
  },
});
