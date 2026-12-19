import { ensureLogin } from '../../../services/auth';
import { syncCartBadge } from '../../../services/cart';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import { trackOrderEvent } from '../../../services/track';
import type {
  AddressDto,
  CartView,
  CouponOption,
  CreateOrderRequest,
  CreateOrderResponse,
  InvoiceInput,
  PreviewItem,
  PreviewRequest,
  PreviewResponse,
} from '../../../types/api';
import {
  centsToYuan,
  createUuid,
  formatMoney,
  formatSpecValues,
  yuanToCents,
} from '../../../utils/format';
import { goProduct, navigateTo, ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface AddressView {
  id: number;
  receiverName: string;
  receiverPhone: string;
  province: string;
  city: string;
  district: string;
  detailAddress: string;
  tag: string;
  isDefault: boolean;
  fullAddress: string;
}

interface PreviewItemView {
  lineKey: string;
  productId: number;
  productName: string;
  skuName: string;
  specText: string;
  image: string;
  unitPrice: string;
  quantity: number;
  lineAmount: string;
  activityName: string;
  valid: boolean;
  invalidReason: string;
}

interface CouponOptionView {
  recordId: number;
  couponName: string;
  couponType: number;
  amountText: string;
  conditionText: string;
  discountText: string;
  validEndText: string;
  applicable: boolean;
  reason: string;
}

let checkoutContext = {
  isBuyNow: false,
  skuId: 0,
  quantity: 1,
  cartItemIds: [] as number[],
  cartIdsResolved: false,
};

let idempotencyKey = '';
let pageInitialized = false;

function resetIdempotencyKey(): void {
  idempotencyKey = '';
}

function formatCondition(coupon: CouponOption): string {
  const parts: string[] = [];
  if (coupon.couponType === 1) {
    const rate = Number(coupon.discountRate);
    if (Number.isFinite(rate) && rate > 0 && rate < 1) {
      parts.push(`${String(Math.round(rate * 100) / 10)}折`);
    }
  }
  const minCents = yuanToCents(coupon.minAmount);
  parts.push(minCents > 0 ? `满 ¥${formatMoney(coupon.minAmount, { showSymbol: false })} 可用` : '无门槛');
  return parts.join(' · ');
}

function mapCoupons(coupons: CouponOption[] | null | undefined): CouponOptionView[] {
  return (coupons ?? []).map((coupon) => ({
    recordId: coupon.recordId,
    couponName: coupon.couponName || '优惠券',
    couponType: coupon.couponType,
    amountText: formatMoney(coupon.amount, { showSymbol: false }),
    conditionText: formatCondition(coupon),
    discountText: yuanToCents(coupon.discountAmount) > 0 ? `-${formatMoney(coupon.discountAmount)}` : '',
    validEndText: coupon.validEndAt ? coupon.validEndAt.slice(0, 10) : '',
    applicable: Boolean(coupon.applicable),
    reason: coupon.reason || '',
  }));
}

function mapAddress(address: AddressDto): AddressView {
  return {
    ...address,
    fullAddress: `${address.province ?? ''}${address.city ?? ''}${address.district ?? ''}${address.detailAddress ?? ''}`,
  };
}

function mapPreviewItems(items: PreviewItem[] | null | undefined): PreviewItemView[] {
  return (items ?? []).map((item) => ({
    lineKey: item.lineKey,
    productId: item.productId,
    productName: item.productName || '',
    skuName: item.skuName || '',
    specText: formatSpecValues(item.specValues) || item.skuName || '',
    image: resolveMediaUrl(item.imageUrl),
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    lineAmount: item.lineAmount,
    activityName: item.activityName || '',
    valid: Boolean(item.valid),
    invalidReason: item.invalidReason || '',
  }));
}

function validateInvoice(type: number, title: string, taxNo: string, email: string): string | null {
  if (type === 0) return null;
  const trimmedTitle = title.trim();
  if (!trimmedTitle) return '请填写发票抬头';
  if (trimmedTitle.length > 128) return '发票抬头不能超过 128 个字符';
  if (type === 2) {
    const trimmedTax = taxNo.trim();
    if (!trimmedTax) return '企业发票需填写税号';
    if (trimmedTax.length > 32) return '税号不能超过 32 个字符';
  }
  const trimmedEmail = email.trim();
  if (!trimmedEmail) return '请填写接收发票的邮箱';
  if (trimmedEmail.length > 128) return '邮箱不能超过 128 个字符';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) return '请输入正确的邮箱地址';
  return null;
}

Page({
  data: {
    needLogin: false,
    loading: true,
    recalculating: false,
    error: '',
    emptyMessage: '',
    isBuyNow: false,
    items: [] as PreviewItemView[],
    totalQuantity: 0,
    hasInvalidItem: false,
    addresses: [] as AddressView[],
    activeAddress: null as AddressView | null,
    addressId: 0,
    couponRecordId: null as number | null,
    effectiveCouponId: 0,
    couponName: '请选择',
    couponText: '',
    couponsApplicable: [] as CouponOptionView[],
    couponsUnavailable: [] as CouponOptionView[],
    couponVisible: false,
    usePoints: false,
    pointsBalance: 0,
    pointsMaxDeductPoints: 0,
    pointsMaxDeductText: '¥0.00',
    pointsUsable: false,
    remark: '',
    invoiceVisible: false,
    invoiceType: 0,
    invoiceTitle: '',
    invoiceTaxNo: '',
    invoiceEmail: '',
    invoiceLabel: '不开发票',
    goodsAmount: '0.00',
    freightAmount: '0.00',
    couponAmount: '0.00',
    pointAmount: '0.00',
    pointsUsed: 0,
    payAmount: '0.00',
    goodsAmountText: '¥0.00',
    freightAmountText: '¥0.00',
    couponAmountText: '¥0.00',
    pointAmountText: '¥0.00',
    freeShippingReached: false,
    freeShippingGapText: '¥0.00',
    freeShippingThresholdText: '¥99.00',
    freeShippingProgress: 0,
    submitting: false,
    submitError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    pageInitialized = false;
    resetIdempotencyKey();
    const skuRaw = options?.skuId;
    const skuId = skuRaw !== undefined && /^\d+$/.test(skuRaw) ? Number(skuRaw) : 0;
    const isBuyNow = skuId > 0;
    const qtyRaw = options?.quantity;
    const qtyNum = qtyRaw && /^\d+$/.test(qtyRaw) ? Number(qtyRaw) : 1;
    const quantity = Math.min(99, Math.max(1, qtyNum || 1));

    let cartItemIds: number[] = [];
    if (!isBuyNow) {
      const rawIds = (options?.cartItemIds ?? '').trim();
      if (rawIds) {
        cartItemIds = rawIds
          .split(',')
          .map((part) => Number(part.trim()))
          .filter((id) => Number.isInteger(id) && id > 0);
      }
    }
    checkoutContext = {
      isBuyNow,
      skuId,
      quantity,
      cartItemIds,
      cartIdsResolved: isBuyNow || cartItemIds.length > 0,
    };
    this.setData({ isBuyNow });

    if (options?.skuId !== undefined && !isBuyNow) {
      this.setData({ loading: false, emptyMessage: '商品参数不正确' });
      return;
    }

    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      ensureLogin();
      return;
    }
    void this.initialize();
  },

  onShow() {
    if (this.data.needLogin && isLoggedIn()) {
      this.setData({ needLogin: false, loading: true });
      void this.initialize();
      return;
    }
    if (!this.data.needLogin && isLoggedIn()) {
      const selectedRaw = wx.getStorageSync('sylvie_selected_address_id');
      if (selectedRaw) {
        try {
          wx.removeStorageSync('sylvie_selected_address_id');
        } catch {
          // 忽略清理异常
        }
        const selectedId = Number(selectedRaw);
        if (selectedId > 0 && selectedId !== this.data.addressId && pageInitialized) {
          this.setData({ addressId: selectedId, submitError: '' });
          resetIdempotencyKey();
          void this.loadPreview(false);
        }
      }
    }
  },

  async initialize() {
    if (pageInitialized) return;
    if (!checkoutContext.cartIdsResolved) {
      try {
        const cart = await request<CartView>('/api/portal/cart');
        const ids = (cart.items ?? [])
          .filter((item) => item.valid && item.selected)
          .map((item) => item.id);
        if (ids.length === 0) {
          this.setData({
            loading: false,
            emptyMessage: '',
            error: '',
          });
          this.setData({ emptyMessage: '没有可结算的商品' });
          return;
        }
        checkoutContext.cartItemIds = ids;
        checkoutContext.cartIdsResolved = true;
      } catch (error) {
        this.setData({ loading: false, error: getErrorMessage(error) });
        return;
      }
    }
    pageInitialized = true;
    await this.loadPreview(true);
  },

  buildPreviewBody(): PreviewRequest {
    const body: PreviewRequest = { usePoints: Boolean(this.data.usePoints) };
    if (checkoutContext.isBuyNow) {
      body.items = [{ skuId: checkoutContext.skuId, quantity: checkoutContext.quantity }];
    } else {
      body.cartItemIds = checkoutContext.cartItemIds;
    }
    const addressId = Number(this.data.addressId) || 0;
    if (addressId > 0) body.addressId = addressId;
    if (this.data.couponRecordId !== null) body.couponRecordId = Number(this.data.couponRecordId);
    return body;
  },

  async loadPreview(initial: boolean) {
    if (initial) this.setData({ loading: true, error: '' });
    else this.setData({ recalculating: true });
    try {
      const data = await request<PreviewResponse>('/api/portal/checkout/preview', {
        method: 'POST',
        data: this.buildPreviewBody(),
      });
      this.applyPreview(data, initial);
    } catch (error) {
      if (initial) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        this.setData({ recalculating: false });
        showError(error);
      }
    }
  },

  applyPreview(data: PreviewResponse, initial: boolean) {
    const addresses = (data.addresses ?? []).map(mapAddress);
    let addressId = Number(this.data.addressId) || 0;
    if (!addressId) addressId = Number(data.addressId) || 0;
    if (!addressId && addresses.length > 0) addressId = addresses[0]?.id ?? 0;
    const activeAddress = addresses.find((item) => item.id === addressId) ?? null;

    let couponRecordId = this.data.couponRecordId;
    if (couponRecordId === null) {
      couponRecordId = data.selectedCouponRecordId ?? 0;
    }
    const effectiveCouponId = Number(couponRecordId ?? 0) || 0;
    const allCoupons = data.coupons ?? [];
    const applicable = allCoupons.filter((coupon) => coupon.applicable);
    const unavailable = allCoupons.filter((coupon) => !coupon.applicable);
    const selectedCoupon = allCoupons.find((coupon) => coupon.recordId === effectiveCouponId);
    const selectedUnavailable = Boolean(
      effectiveCouponId > 0 && selectedCoupon && !selectedCoupon.applicable,
    );
    const couponName =
      effectiveCouponId === 0
        ? '不使用优惠券'
        : selectedCoupon?.couponName || '优惠券';
    const couponText =
      yuanToCents(data.couponAmount) > 0
        ? `-${formatMoney(data.couponAmount)}`
        : effectiveCouponId === 0
          ? ''
          : selectedUnavailable
            ? '不可用'
            : '';

    const items = mapPreviewItems(data.items);
    const totalQuantity = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
    const hasInvalidItem = items.some((item) => !item.valid);

    const points = data.points;
    const pointsBalance = points?.balance ?? 0;
    const maxDeductPoints = points?.maxDeductPoints ?? 0;
    const pointsUsable = Boolean(points && maxDeductPoints > 0 && pointsBalance > 0);
    const usePoints = this.data.usePoints && pointsUsable;

    const thresholdCents = yuanToCents(data.freeShippingThreshold);
    const gapCents = Math.max(0, yuanToCents(data.gapToFreeShipping));
    const progress =
      thresholdCents > 0
        ? Math.min(100, Math.floor((Math.max(0, thresholdCents - gapCents) * 100) / thresholdCents))
        : 100;

    this.setData({
      loading: false,
      recalculating: false,
      error: '',
      emptyMessage: '',
      items,
      totalQuantity,
      hasInvalidItem,
      addresses,
      addressId,
      activeAddress,
      couponRecordId,
      effectiveCouponId,
      couponName,
      couponText,
      couponsApplicable: mapCoupons(applicable),
      couponsUnavailable: mapCoupons(unavailable),
      usePoints,
      pointsBalance,
      pointsMaxDeductPoints: maxDeductPoints,
      pointsMaxDeductText: formatMoney(points?.maxDeductAmount ?? '0.00'),
      pointsUsable,
      goodsAmount: data.goodsAmount || '0.00',
      freightAmount: data.freightAmount || '0.00',
      couponAmount: data.couponAmount || '0.00',
      pointAmount: data.pointAmount || '0.00',
      pointsUsed: data.pointsUsed ?? 0,
      payAmount: data.payAmount || '0.00',
      goodsAmountText: formatMoney(data.goodsAmount || '0.00'),
      freightAmountText: formatMoney(data.freightAmount || '0.00'),
      couponAmountText: formatMoney(data.couponAmount || '0.00'),
      pointAmountText: formatMoney(data.pointAmount || '0.00'),
      freeShippingReached: gapCents <= 0,
      freeShippingGapText: formatMoney(centsToYuan(gapCents)),
      freeShippingThresholdText: formatMoney(data.freeShippingThreshold || '99.00'),
      freeShippingProgress: progress,
      submitError: '',
    });

    if (!initial && data.priceChanged) {
      showToast('订单金额已更新');
    }
  },

  onRetry() {
    pageInitialized = false;
    checkoutContext.cartIdsResolved = checkoutContext.isBuyNow || checkoutContext.cartItemIds.length > 0;
    this.setData({ loading: true, error: '', emptyMessage: '' });
    void this.initialize();
  },

  onGoLogin() {
    ensureLogin();
  },

  onBackCart() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: ROUTES.cart });
  },

  onGoHome() {
    wx.switchTab({ url: ROUTES.home });
  },

  onEmptyAction() {
    if (this.data.emptyMessage === '商品参数不正确') {
      wx.switchTab({ url: ROUTES.home });
    } else {
      this.onBackCart();
    }
  },

  onItemTap(e: WechatMiniprogram.TouchEvent) {
    const productId = Number(e.currentTarget.dataset.productId ?? 0);
    if (productId) goProduct(productId);
  },

  onAddressTap() {
    if (!isLoggedIn()) {
      ensureLogin();
      return;
    }
    const addresses = this.data.addresses as AddressView[];
    if (addresses.length === 0) {
      navigateTo(`${ROUTES.addressEdit}?from=select`);
    } else {
      navigateTo(`${ROUTES.addresses}?select=1&selectedId=${this.data.addressId}`);
    }
  },

  onCouponOpen() {
    this.setData({ couponVisible: true });
  },

  onCouponClose() {
    this.setData({ couponVisible: false });
  },

  noop() {
    // 阻止点击弹层内容冒泡
  },

  onCouponSelect(e: WechatMiniprogram.TouchEvent) {
    const recordId = Number(e.currentTarget.dataset.recordId ?? 0);
    const applicable = e.currentTarget.dataset.applicable;
    if (applicable !== '1' && applicable !== 1) {
      const reason = String(e.currentTarget.dataset.reason ?? '该优惠券当前不可用');
      showToast(reason);
      return;
    }
    if (recordId === this.data.effectiveCouponId) {
      this.setData({ couponVisible: false });
      return;
    }
    this.setData({ couponRecordId: recordId, couponVisible: false, submitError: '' });
    resetIdempotencyKey();
    void this.loadPreview(false);
  },

  onPointsToggle() {
    if (!this.data.pointsUsable || this.data.recalculating) return;
    this.setData({ usePoints: !this.data.usePoints, submitError: '' });
    resetIdempotencyKey();
    void this.loadPreview(false);
  },

  onRemarkInput(e: WechatMiniprogram.Input) {
    this.setData({ remark: e.detail.value ?? '' });
    resetIdempotencyKey();
  },

  onInvoiceOpen() {
    this.setData({ invoiceVisible: true });
  },

  onInvoiceClose() {
    this.setData({ invoiceVisible: false });
  },

  invoiceLabelOf(type: number, title: string): string {
    const trimmed = title.trim();
    if (type === 1) return trimmed ? `个人 · ${trimmed}` : '个人';
    if (type === 2) return trimmed ? `企业 · ${trimmed}` : '企业';
    return '不开发票';
  },

  onInvoiceTypeTap(e: WechatMiniprogram.TouchEvent) {
    const type = Number(e.currentTarget.dataset.type ?? 0);
    if (type === this.data.invoiceType) return;
    resetIdempotencyKey();
    this.setData({
      invoiceType: type,
      invoiceLabel: this.invoiceLabelOf(type, String(this.data.invoiceTitle ?? '')),
    });
  },

  onInvoiceTitleInput(e: WechatMiniprogram.Input) {
    const title = e.detail.value ?? '';
    this.setData({
      invoiceTitle: title,
      invoiceLabel: this.invoiceLabelOf(this.data.invoiceType, title),
    });
    resetIdempotencyKey();
  },

  onInvoiceTaxInput(e: WechatMiniprogram.Input) {
    this.setData({ invoiceTaxNo: e.detail.value ?? '' });
    resetIdempotencyKey();
  },

  onInvoiceEmailInput(e: WechatMiniprogram.Input) {
    this.setData({ invoiceEmail: e.detail.value ?? '' });
    resetIdempotencyKey();
  },

  onInvoiceConfirm() {
    this.setData({ invoiceVisible: false });
  },

  onInvoiceClear() {
    resetIdempotencyKey();
    this.setData({
      invoiceType: 0,
      invoiceTitle: '',
      invoiceTaxNo: '',
      invoiceEmail: '',
      invoiceLabel: '不开发票',
    });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    if (this.data.recalculating) {
      showToast('正在更新订单金额，请稍候');
      return;
    }
    if (!this.data.activeAddress) {
      showToast('请先添加收货地址');
      this.onAddressTap();
      return;
    }
    if (this.data.hasInvalidItem) {
      const invalid = (this.data.items as PreviewItemView[]).find((item) => !item.valid);
      showToast(
        invalid
          ? `「${invalid.productName}」当前不可购买`
          : '存在不可购买的商品，请调整后再提交',
      );
      return;
    }
    if (this.data.effectiveCouponId > 0 && this.data.couponText === '不可用') {
      showToast('所选优惠券不可用，请重新选择');
      return;
    }
    const remark = String(this.data.remark ?? '').trim();
    if (remark.length > 200) {
      showToast('备注不能超过 200 字');
      return;
    }
    const invoiceError = validateInvoice(
      this.data.invoiceType,
      String(this.data.invoiceTitle ?? ''),
      String(this.data.invoiceTaxNo ?? ''),
      String(this.data.invoiceEmail ?? ''),
    );
    if (invoiceError) {
      showToast(invoiceError);
      return;
    }

    if (!idempotencyKey) idempotencyKey = createUuid();
    this.setData({ submitting: true, submitError: '' });

    const activeAddress = this.data.activeAddress as AddressView;
    const body: CreateOrderRequest = {
      addressId: activeAddress.id,
      couponRecordId: this.data.effectiveCouponId,
      usePoints: Boolean(this.data.usePoints),
      pointsToUse: this.data.usePoints ? this.data.pointsUsed : 0,
      remark,
      source: 2,
    };
    if (checkoutContext.isBuyNow) {
      body.items = [{ skuId: checkoutContext.skuId, quantity: checkoutContext.quantity }];
    } else {
      body.cartItemIds = checkoutContext.cartItemIds;
    }
    if (this.data.invoiceType !== 0) {
      const invoice: InvoiceInput = {
        type: this.data.invoiceType,
        title: String(this.data.invoiceTitle).trim(),
        taxNo: this.data.invoiceType === 2 ? String(this.data.invoiceTaxNo).trim() : '',
        email: String(this.data.invoiceEmail).trim(),
      };
      body.invoice = invoice;
    }

    try {
      const result = await request<CreateOrderResponse>('/api/portal/orders', {
        method: 'POST',
        data: body,
        header: { 'Idempotency-Key': idempotencyKey },
      });
      idempotencyKey = '';
      void syncCartBadge();
      trackOrderEvent(2, result.orderNo);
      showSuccess('订单提交成功');
      wx.redirectTo({ url: `${ROUTES.pay}?orderNo=${encodeURIComponent(result.orderNo)}` });
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, submitError: message });
      showError(error);
      void this.loadPreview(false);
    }
  },
});
