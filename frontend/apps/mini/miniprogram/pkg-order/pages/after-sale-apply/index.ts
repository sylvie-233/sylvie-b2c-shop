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
  AfterSaleDetailDto,
  ApplyAfterSaleRequest,
  DictItemPublicDto,
  OrderDetailDto,
  OrderItemDetailDto,
} from '../../../types/api';
import {
  centsToYuan,
  formatMoney,
  formatSpecValues,
  yuanToCents,
} from '../../../utils/format';
import { ROUTES } from '../../../utils/navigate';
import { resolveMediaUrl } from '../../../utils/url';

interface TypeOption {
  value: number;
  label: string;
}

interface ItemView {
  id: number;
  productName: string;
  skuName: string;
  specText: string;
  image: string;
  priceText: string;
  payAmountText: string;
  quantity: number;
  maxQty: number;
  maxAmountText: string;
}

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const ALL_TYPES: TypeOption[] = [
  { value: 0, label: '仅退款' },
  { value: 1, label: '退货退款' },
  { value: 2, label: '换货' },
];

let pageOrderNo = '';
let pageItemId = 0;
let pageOrder: OrderDetailDto | null = null;
let pageItem: OrderItemDetailDto | null = null;
let pageMaxAmountCents = 0;
let pagePayCents = 0;
let loginPrompted = false;

function getAllowedTypes(order: OrderDetailDto, item: OrderItemDetailDto): number[] {
  const status = order.orderStatus;
  if (status === 0 || status === 4 || status === 5) return [];
  if ((item.refundedQty ?? 0) >= item.quantity) return [];

  const types: number[] = [];
  if (status === 1 || status === 2) types.push(0);
  if (status === 2 || status === 3) {
    let expired = false;
    if (status === 3 && order.finishedAt) {
      const finishedMs = new Date(order.finishedAt).getTime();
      if (Number.isFinite(finishedMs) && Date.now() - finishedMs > 7 * 24 * 60 * 60 * 1000) {
        expired = true;
      }
    }
    if (!expired) types.push(1, 2);
  }
  return types;
}

function calcSuggestedAmount(quantity: number): string {
  if (!pageItem) return '0.00';
  const itemQty = pageItem.quantity > 0 ? pageItem.quantity : 1;
  const proportional = Math.round((pagePayCents * quantity) / itemQty);
  const cents = Math.min(Math.max(0, proportional), Math.max(0, pageMaxAmountCents));
  return centsToYuan(cents);
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    noEligibility: false,
    orderNo: '',
    item: null as ItemView | null,
    allowedTypes: [] as TypeOption[],
    selectedType: 0,
    reasonLabels: [] as string[],
    reasonValues: [] as string[],
    reasonIndex: 0,
    selectedReasonLabel: '',
    selectedReasonCode: '',
    maxQty: 1,
    quantity: 1,
    maxAmountText: '¥0.00',
    applyAmount: '',
    amountEditable: true,
    description: '',
    images: [] as string[],
    submitting: false,
    formError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    pageOrderNo = (options?.orderNo ?? '').trim();
    const itemId = Number(options?.orderItemId ?? 0);
    pageItemId = Number.isFinite(itemId) && itemId > 0 ? Math.trunc(itemId) : 0;
    pageOrder = null;
    pageItem = null;
    this.setData({ orderNo: pageOrderNo });
    if (!pageOrderNo || !pageItemId) {
      this.setData({ loading: false, error: '订单商品信息缺失' });
    }
  },

  onShow() {
    if (!pageOrderNo || !pageItemId) return;
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (this.data.needLogin || !pageOrder) {
      this.setData({ needLogin: false });
      void this.loadData();
    }
  },

  async loadData() {
    this.setData({ loading: true, error: '', noEligibility: false });
    try {
      const [order, reasons] = await Promise.all([
        request<OrderDetailDto>(`/api/portal/orders/${encodeURIComponent(pageOrderNo)}`),
        request<DictItemPublicDto[]>('/api/portal/dicts/after_sale_reason', { auth: false }).catch(
          () => [] as DictItemPublicDto[],
        ),
      ]);
      pageOrder = order;
      pageItem = (order.items ?? []).find((item) => item.id === pageItemId) ?? null;

      if (!pageItem) {
        this.setData({ loading: false, error: '订单商品不存在' });
        return;
      }

      const allowedValues = getAllowedTypes(order, pageItem);
      const allowedTypes = ALL_TYPES.filter((type) => allowedValues.includes(type.value));
      const maxQty = Math.max(0, pageItem.quantity - (pageItem.refundedQty ?? 0));
      pagePayCents = Math.max(0, yuanToCents(pageItem.payAmount || '0.00'));
      pageMaxAmountCents = Math.max(
        0,
        pagePayCents - Math.max(0, yuanToCents(pageItem.refundedAmount || '0.00')),
      );
      const maxAmountText = formatMoney(centsToYuan(pageMaxAmountCents));

      const itemView: ItemView = {
        id: pageItem.id,
        productName: pageItem.productName || '',
        skuName: pageItem.skuName || '',
        specText: formatSpecValues(pageItem.specValues) || pageItem.skuName || '',
        image: resolveMediaUrl(pageItem.imageUrl),
        priceText: formatMoney(pageItem.price || '0.00'),
        payAmountText: formatMoney(pageItem.payAmount || '0.00'),
        quantity: pageItem.quantity,
        maxQty,
        maxAmountText,
      };

      const reasonList: DictItemPublicDto[] = reasons ?? [];
      const reasonLabels = reasonList.map((item) => item.label);
      const reasonValues = reasonList.map((item) => item.value);

      if (allowedTypes.length === 0) {
        this.setData({
          loading: false,
          item: itemView,
          allowedTypes: [],
          noEligibility: true,
        });
        return;
      }

      const initialType = allowedTypes[0]?.value ?? 0;
      this.setData({
        loading: false,
        error: '',
        item: itemView,
        allowedTypes,
        selectedType: initialType,
        reasonLabels,
        reasonValues,
        reasonIndex: 0,
        selectedReasonLabel: '',
        selectedReasonCode: '',
        maxQty,
        quantity: 1,
        maxAmountText,
        applyAmount: initialType === 2 ? '0.00' : calcSuggestedAmount(1),
        amountEditable: initialType !== 2,
        description: '',
        images: [],
        submitting: false,
        formError: '',
      });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onRetry() {
    void this.loadData();
  },

  onGoLogin() {
    ensureLogin();
  },

  onBack() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.redirectTo({ url: ROUTES.orderList });
  },

  onTypeTap(e: WechatMiniprogram.TouchEvent) {
    const type = Number(e.currentTarget.dataset.type ?? 0);
    const allowed = this.data.allowedTypes as TypeOption[];
    if (!allowed.some((option) => option.value === type)) return;
    if (type === this.data.selectedType) return;
    this.setData({
      selectedType: type,
      amountEditable: type !== 2,
      applyAmount: type === 2 ? '0.00' : calcSuggestedAmount(this.data.quantity),
      formError: '',
    });
  },

  onReasonChange(e: WechatMiniprogram.PickerChange) {
    const index = Number(e.detail.value ?? 0);
    const labels = this.data.reasonLabels as string[];
    const values = this.data.reasonValues as string[];
    this.setData({
      reasonIndex: index,
      selectedReasonLabel: labels[index] ?? '',
      selectedReasonCode: values[index] ?? '',
      formError: '',
    });
  },

  onQuantityChange(e: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const value = Number(e.detail?.value ?? 1);
    const maxQty = Math.max(1, Number(this.data.maxQty) || 1);
    const quantity = Math.min(Math.max(1, value), maxQty);
    if (quantity === this.data.quantity) return;
    const selectedType = Number(this.data.selectedType);
    this.setData({
      quantity,
      applyAmount: selectedType === 2 ? '0.00' : calcSuggestedAmount(quantity),
      formError: '',
    });
  },

  onAmountInput(e: WechatMiniprogram.Input) {
    this.setData({ applyAmount: e.detail.value ?? '', formError: '' });
  },

  onDescriptionInput(e: WechatMiniprogram.Input) {
    this.setData({ description: e.detail.value ?? '', formError: '' });
  },

  onImagesChange(e: WechatMiniprogram.CustomEvent<{ images: string[] }>) {
    this.setData({ images: e.detail?.images ?? [], formError: '' });
  },

  async onSubmit() {
    if (this.data.submitting) return;
    const item = pageItem;
    const allowed = (this.data.allowedTypes as TypeOption[]).map((option) => option.value);
    const type = Number(this.data.selectedType);
    if (!item) {
      showToast('订单商品信息缺失');
      return;
    }
    if (allowed.length === 0 || !allowed.includes(type)) {
      showToast('请选择售后类型');
      return;
    }

    const reasonCode = String(this.data.selectedReasonCode ?? '');
    const reasonText = String(this.data.selectedReasonLabel ?? '');
    if (!reasonCode) {
      showToast('请选择售后原因');
      return;
    }
    const quantity = Number(this.data.quantity) || 1;
    if (quantity < 1 || quantity > this.data.maxQty) {
      showToast(`申请数量需在 1-${this.data.maxQty} 之间`);
      return;
    }
    const description = String(this.data.description ?? '').trim();
    if (description.length > 500) {
      showToast('问题描述不能超过 500 字');
      return;
    }
    const images = this.data.images as string[];
    if (images.length > 5) {
      showToast('凭证图片最多 5 张');
      return;
    }

    let amount = '0.00';
    if (type !== 2) {
      const raw = String(this.data.applyAmount ?? '').trim();
      if (!raw) {
        showToast('请填写申请退款金额');
        return;
      }
      if (!AMOUNT_PATTERN.test(raw)) {
        showToast('请输入正确的金额（最多两位小数）');
        return;
      }
      if (pageMaxAmountCents <= 0) {
        showToast('该商品已无可退金额，无法申请退款');
        return;
      }
      const cents = yuanToCents(raw);
      if (cents <= 0) {
        showToast('申请退款金额必须大于 0');
        return;
      }
      if (cents > pageMaxAmountCents) {
        showToast(`申请退款金额不能超过 ${formatMoney(centsToYuan(pageMaxAmountCents))}`);
        return;
      }
      amount = centsToYuan(cents);
    }

    const body: ApplyAfterSaleRequest = {
      orderNo: pageOrderNo,
      orderItemId: item.id,
      type,
      reasonCode,
      reasonText,
      description: description || '',
      images,
      quantity,
      applyAmount: amount,
    };

    this.setData({ submitting: true, formError: '' });
    try {
      const detail = await request<AfterSaleDetailDto>('/api/portal/after-sales', {
        method: 'POST',
        data: body,
      });
      showSuccess('售后申请已提交');
      wx.redirectTo({
        url: `${ROUTES.afterSaleDetail}?no=${encodeURIComponent(detail.afterSaleNo)}`,
      });
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, formError: message });
      showError(error);
    }
  },
});
