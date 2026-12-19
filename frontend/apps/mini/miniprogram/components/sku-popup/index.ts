import type { ProductDetailDto, SkuDto } from '../../types/api';
import { showToast } from '../../services/request';
import { formatCountdown, formatMoney, formatSpecValues, remainingMs, yuanToCents } from '../../utils/format';
import {
  buildSkuSnapshot,
  getInitialSelection,
  getSkuDisplayName,
  type SelectedSpecs,
  type SpecDimensionView,
} from '../../utils/sku';
import { resolveMediaUrl } from '../../utils/url';

interface SkuPopupData {
  selectedMap: SelectedSpecs;
  specsView: SpecDimensionView[];
  missingDims: string[];
  quantity: number;
  maxQuantity: number;
  image: string;
  price: string;
  marketPriceText: string;
  skuName: string;
  selectedSummary: string;
  stockLabel: string;
  stockTone: string;
  stockAvailable: boolean;
  limitHints: string[];
  limitHintText: string;
  activityText: string;
  countdownText: string;
  offshelf: boolean;
  soldOut: boolean;
  confirmLabel: string;
  confirmDisabled: boolean;
  hasSpecs: boolean;
  arrivalMode: boolean;
}

const EMPTY_DATA: SkuPopupData = {
  selectedMap: {},
  specsView: [],
  missingDims: [],
  quantity: 1,
  maxQuantity: 1,
  image: '',
  price: '0.00',
  marketPriceText: '',
  skuName: '',
  selectedSummary: '',
  stockLabel: '',
  stockTone: 'neutral',
  stockAvailable: false,
  limitHints: [],
  limitHintText: '',
  activityText: '',
  countdownText: '',
  offshelf: false,
  soldOut: false,
  confirmLabel: '确定',
  confirmDisabled: true,
  hasSpecs: false,
  arrivalMode: false,
};

let countdownTimer: ReturnType<typeof setInterval> | null = null;
let countdownEndAt = '';

function clearCountdownTimer(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

Component({
  properties: {
    visible: { type: Boolean, value: false },
    product: { type: Object, value: null },
    mode: { type: String, value: 'cart' },
    confirmText: { type: String, value: '' },
    allowSoldOutSelect: { type: Boolean, value: false },
    initialSkuId: { type: Number, value: 0 },
    initialQuantity: { type: Number, value: 1 },
  },

  data: EMPTY_DATA,

  observers: {
    'visible, product, initialSkuId, initialQuantity, mode, confirmText': function (
      visible: boolean,
      product: ProductDetailDto | null,
    ) {
      if (visible && product) {
        const specs = product.specs ?? [];
        const skus = product.skus ?? [];
        let initial = getInitialSelection(specs, skus);
        if (this.data.allowSoldOutSelect && skus.length === 1) {
          const only = skus[0];
          if (only) {
            initial = {};
            for (const dim of specs) {
              const value = only.specValues[dim.name];
              if (value) initial[dim.name] = value;
            }
          }
        }
        const initialSkuId = Number(this.data.initialSkuId) || 0;
        if (initialSkuId > 0) {
          const target = skus.find((sku) => sku.id === initialSkuId);
          if (target) {
            const matchedSelection: SelectedSpecs = {};
            for (const dim of specs) {
              const value = target.specValues[dim.name];
              if (value) matchedSelection[dim.name] = value;
            }
            initial = matchedSelection;
          }
        }
        const qty = Math.max(1, Number(this.data.initialQuantity) || 1);
        this.applySelection(initial, qty, String(this.data.confirmText || ''));
      } else {
        clearCountdownTimer();
        countdownEndAt = '';
      }
    },
  },

  lifetimes: {
    detached() {
      clearCountdownTimer();
      countdownEndAt = '';
    },
  },

  methods: {
    resolveConfirmLabel(
      confirmText: string,
      offshelf: boolean,
      matched: SkuDto | null,
      arrivalMode: boolean,
    ): string {
      if (offshelf) return '商品已下架';
      if (matched && matched.status !== 1) return '已售罄';
      if (arrivalMode) return '到货提醒';
      if (confirmText) return confirmText;
      return this.data.mode === 'buy' ? '立即购买' : '加入购物车';
    },

    applySelection(selected: SelectedSpecs, quantity: number, confirmText: string) {
      const product = this.data.product as ProductDetailDto | null;
      if (!product) return;
      const specs = product.specs ?? [];
      const skus = product.skus ?? [];
      const snapshot = buildSkuSnapshot(specs, skus, selected);
      const matched = snapshot.matchedSku;
      const maxQuantity = snapshot.maxQuantity;
      const safeQty = Math.min(Math.max(1, quantity || 1), maxQuantity);
      let specsView = snapshot.specsView;
      if (this.data.allowSoldOutSelect) {
        specsView = specs.map((dim) => ({
          name: dim.name,
          selectedValue: selected[dim.name] ?? '',
          values: dim.values.map((value) => ({
            value,
            selected: selected[dim.name] === value,
            available: skus.some(
              (sku) =>
                sku.status === 1 &&
                sku.specValues[dim.name] === value &&
                specs.every(
                  (other) =>
                    other.name === dim.name ||
                    !selected[other.name] ||
                    sku.specValues[other.name] === selected[other.name],
                ),
            ),
          })),
        }));
      }
      const price = matched ? matched.effectivePrice : product.priceMin;
      const marketRaw = matched?.marketPrice || product.marketPrice;
      const showMarket = yuanToCents(marketRaw) > yuanToCents(price);
      const imageRaw = matched?.imageUrl || product.mainImage || product.images?.[0] || '';
      const offshelf = product.status !== 1;
      const arrivalMode = Boolean(matched && matched.status === 1 && matched.stockAvailable <= 0 && !offshelf);
      const skuUnavailable = Boolean(matched && (matched.status !== 1 || matched.stockAvailable <= 0));
      const soldOut = offshelf || (Boolean(matched) && skuUnavailable) || Boolean(product.soldOut && !matched);
      const skuName = getSkuDisplayName(matched);
      const selectedSummary =
        formatSpecValues(selected) || skuName || (specs.length === 0 ? '默认规格' : '请选择规格');
      const hasActivity = Boolean(
        matched && (matched.activityName || (matched.activityId && matched.activityId > 0)),
      );
      const confirmLabel = confirmText || (this.data.mode === 'buy' ? '立即购买' : '加入购物车');

      this.setData({
        selectedMap: selected,
        specsView,
        missingDims: snapshot.missingDims,
        quantity: safeQty,
        maxQuantity,
        image: resolveMediaUrl(imageRaw),
        price: price || '0.00',
        marketPriceText: showMarket ? formatMoney(marketRaw) : '',
        skuName,
        selectedSummary,
        stockLabel: matched ? snapshot.stock.label : specs.length > 0 ? '请选择规格' : '已售罄',
        stockTone: matched ? snapshot.stock.tone : 'neutral',
        stockAvailable: Boolean(matched && matched.status === 1 && matched.stockAvailable > 0),
        limitHints: snapshot.limitHints,
        limitHintText: snapshot.limitHints.join(' · '),
        activityText: hasActivity ? matched?.activityName || '限时活动' : '',
        offshelf,
        soldOut: Boolean(soldOut),
        hasSpecs: specs.length > 0,
        arrivalMode,
        confirmDisabled: offshelf || Boolean(matched && matched.status !== 1),
        confirmLabel: this.resolveConfirmLabel(confirmLabel, offshelf, matched, arrivalMode),
      });

      this.syncCountdown(hasActivity && matched ? matched.activityEndAt || '' : '');
    },

    syncCountdown(endAt: string) {
      if (!endAt) {
        clearCountdownTimer();
        countdownEndAt = '';
        if (this.data.countdownText) this.setData({ countdownText: '' });
        return;
      }
      countdownEndAt = endAt;
      const update = () => {
        if (countdownEndAt !== endAt) return;
        const ms = remainingMs(endAt);
        this.setData({
          countdownText: ms > 0 ? formatCountdown(ms) : '已结束',
        });
      };
      clearCountdownTimer();
      update();
      countdownTimer = setInterval(update, 1000);
    },

    onMaskTap() {
      this.triggerEvent('close');
    },

    onSheetTap() {
      // 阻止冒泡到遮罩
    },

    onClose() {
      clearCountdownTimer();
      countdownEndAt = '';
      this.triggerEvent('close');
    },

    onSelectValue(e: WechatMiniprogram.TouchEvent) {
      const dimName = String(e.currentTarget.dataset.dim ?? '');
      const value = String(e.currentTarget.dataset.value ?? '');
      const available = e.currentTarget.dataset.available;
      if (!dimName || !value) return;
      if (!available) {
        showToast('该规格暂时缺货');
        return;
      }
      const nextSelected: SelectedSpecs = { ...this.data.selectedMap };
      if (nextSelected[dimName] === value) {
        // 再次点击已选值保持选中，避免用户误触导致规格被清空
        return;
      }
      nextSelected[dimName] = value;
      this.applySelection(nextSelected, this.data.quantity, String(this.data.confirmText || ''));
    },

    onQuantityChange(e: WechatMiniprogram.CustomEvent<{ value: number }>) {
      const value = Number(e.detail?.value ?? 1);
      const clamped = Math.min(Math.max(1, value), Math.max(1, this.data.maxQuantity));
      if (clamped !== this.data.quantity) {
        this.setData({ quantity: clamped });
      }
    },

    onConfirm() {
      const product = this.data.product as ProductDetailDto | null;
      if (!product) return;
      if (this.data.offshelf) {
        showToast('商品已下架');
        return;
      }
      if (this.data.missingDims.length > 0) {
        showToast(`请选择：${this.data.missingDims.join('、')}`);
        return;
      }
      const allSpecs = product.specs ?? [];
      const allSkus = product.skus ?? [];
      const snapshot = buildSkuSnapshot(allSpecs, allSkus, this.data.selectedMap);
      const sku = snapshot.matchedSku;
      if (!sku || sku.status !== 1) {
        showToast('该规格暂时缺货');
        return;
      }
      if (sku.stockAvailable <= 0) {
        this.triggerEvent('arrival', { sku });
        return;
      }
      const quantity = Math.min(Math.max(1, this.data.quantity), snapshot.maxQuantity);
      this.triggerEvent('confirm', { sku, quantity });
    },
  },
});
