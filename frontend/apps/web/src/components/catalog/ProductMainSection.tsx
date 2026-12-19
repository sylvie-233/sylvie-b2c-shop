'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, getActivityTypeMeta, yuanToCents, type Tone } from '@sylvie/shared';
import {
  Button,
  Countdown,
  Icon,
  IconButton,
  PriceText,
  QuantityStepper,
  StatusBadge,
  Tag,
  useToast,
} from '@sylvie/ui';
import { getErrorMessage, portalClient } from '@/lib/api';
import { recordCartPrice } from '@/lib/cart-price';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth';
import { useGuestCartStore } from '@/stores/guest-cart';
import { ProductGallery } from './ProductGallery';
import { SkuSelector } from './SkuSelector';
import {
  findMatchedSku,
  formatSpecsText,
  getInitialSelection,
  getSkuLimitHints,
  getSkuMaxQuantity,
  getSkuPurchaseLimit,
  getStockMeta,
  isPositiveMoney,
  isSelectionComplete,
  type SelectedSpecs,
} from './sku-utils';
import type { ProductDetail, ProductSku } from './types';

const TAG_TONES: Record<string, Tone> = {
  新品: 'brand',
  新品首发: 'brand',
  热销: 'danger',
  秒杀: 'danger',
  限时: 'warning',
  限时特惠: 'warning',
  包邮: 'info',
};

function getTagTone(tag: string): Tone {
  return TAG_TONES[tag] ?? 'neutral';
}

export interface ProductMainSectionProps {
  product: ProductDetail;
  /** 活动到期 / 加购库存错误时刷新商品详情 */
  onRefreshProduct: () => void;
}

function isPriceRange(min: string, max: string): boolean {
  try {
    return yuanToCents(max) > yuanToCents(min);
  } catch {
    return false;
  }
}

/**
 * 商品详情主区（左图库 + 右购买面板）：
 * - SKU 选择、库存/价格/活动/限购联动、图库主图随 SKU 切换；
 * - 登录/游客加购、立即购买、收藏、分享链接；
 * - 登录后静默记录浏览足迹。
 * 由父组件以 product.id 作为 key 渲染，切换商品时状态自动重置。
 */
export function ProductMainSection({ product, onRefreshProduct }: ProductMainSectionProps) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();

  const hydrated = useAuthStore((state) => state.hydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const loggedIn = Boolean(accessToken);

  const specsRef = useRef<HTMLDivElement>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const prevSkuImageRef = useRef<string | null>(null);
  const footprintRecordedRef = useRef(false);

  const [selected, setSelected] = useState<SelectedSpecs>(() =>
    getInitialSelection(product.specs, product.skus),
  );
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(
    () => product.mainImage || product.images?.[0] || '',
  );
  const [specHighlight, setSpecHighlight] = useState(false);
  const [arrivalSubscribed, setArrivalSubscribed] = useState(false);

  const offshelf = product.status !== 1;
  const productSoldOut = product.soldOut;

  const baseImages = useMemo(() => {
    const list: string[] = [];
    const push = (raw?: string) => {
      const url = (raw ?? '').trim();
      if (url && !list.includes(url)) list.push(url);
    };
    push(product.mainImage);
    for (const url of product.images ?? []) push(url);
    return list;
  }, [product.mainImage, product.images]);

  const complete = isSelectionComplete(product.specs, selected);
  const matchedSku = useMemo(
    () => findMatchedSku(product.specs, product.skus, selected),
    [product.specs, product.skus, selected],
  );
  const stockMeta = getStockMeta(matchedSku);
  const skuAvailable = Boolean(
    matchedSku && matchedSku.status === 1 && matchedSku.stockAvailable > 0,
  );
  const maxQuantity = getSkuMaxQuantity(matchedSku);
  const safeQuantity = Math.min(Math.max(1, quantity), maxQuantity);
  const purchaseLimit = matchedSku ? getSkuPurchaseLimit(matchedSku) : 0;
  const limitHints = getSkuLimitHints(matchedSku);
  const skuImage = (matchedSku?.imageUrl ?? '').trim();
  const hasPriceRange = isPriceRange(product.priceMin, product.priceMax);
  const hasActivitySku = product.skus.some((sku) =>
    Boolean(sku.activityName || sku.activityId != null || sku.activityType != null),
  );
  const matchedHasActivity = Boolean(
    matchedSku &&
    (matchedSku.activityName || matchedSku.activityId != null || matchedSku.activityType != null),
  );

  // 收藏初始状态：登录后查询收藏列表（最多前 100 条），并用于收藏/取消收藏切换
  const favoritesQuery = useQuery({
    queryKey: queryKeys.memberFavorites({ page: 1, size: 100 }),
    queryFn: () =>
      apiCall(
        portalClient.GET('/api/portal/member/favorites', {
          params: { query: { page: 1, size: 100 } },
        }),
      ),
    enabled: hydrated && loggedIn,
    staleTime: 30_000,
    refetchOnMount: 'always',
  });
  const favorited =
    hydrated &&
    loggedIn &&
    Boolean(favoritesQuery.data?.list.some((item) => item.productId === product.id));

  const arrivalMutation = useMutation({
    mutationFn: (skuId: number) =>
      apiCall(
        portalClient.POST('/api/portal/products/{id}/arrival-subscribe', {
          params: { path: { id: product.id } },
          body: { skuId },
        }),
      ),
    onSuccess: () => {
      setArrivalSubscribed(true);
      toast.success('已订阅到货提醒，补货后将通过站内信通知您');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const favoriteMutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) {
        await apiCall(
          portalClient.POST('/api/portal/member/favorites/{productId}', {
            params: { path: { productId: product.id } },
          }),
        );
      } else {
        await apiCall(
          portalClient.DELETE('/api/portal/member/favorites/{productId}', {
            params: { path: { productId: product.id } },
          }),
        );
      }
      return next;
    },
    onSuccess: async (next) => {
      await queryClient.invalidateQueries({ queryKey: ['member', 'favorites'] });
      toast.success(next ? '已收藏商品' : '已取消收藏');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const addCartMutation = useMutation({
    mutationFn: (payload: { skuId: number; quantity: number }) =>
      apiCall(portalClient.POST('/api/portal/cart/items', { body: payload })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.cartCount });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      toast.success('已加入购物车');
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
      onRefreshProduct();
    },
  });

  // 浏览记录：登录后静默上报，失败不打扰用户
  useEffect(() => {
    if (!hydrated || !loggedIn || footprintRecordedRef.current) return;
    footprintRecordedRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        await apiCall(
          portalClient.POST('/api/portal/member/footprints', {
            body: { productId: product.id },
          }),
        );
        if (!cancelled) {
          void queryClient.invalidateQueries({ queryKey: ['member', 'footprints'] });
        }
      } catch {
        // 浏览记录静默失败
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, loggedIn, product.id, queryClient]);

  // SKU 切换时：若 sku.imageUrl 变化则更新主图
  useEffect(() => {
    if (!matchedSku) return;
    const target = (matchedSku.imageUrl || '').trim() || product.mainImage;
    if (!target) return;
    if (prevSkuImageRef.current !== skuImage) {
      prevSkuImageRef.current = skuImage;
      setActiveImage(target);
    }
  }, [matchedSku, skuImage, product.mainImage]);

  // 限购/库存变化导致可买上限下降时同步数量
  useEffect(() => {
    if (quantity > maxQuantity) setQuantity(maxQuantity);
  }, [maxQuantity, quantity]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    },
    [],
  );

  const highlightSpecs = () => {
    setSpecHighlight(true);
    specsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setSpecHighlight(false);
      highlightTimerRef.current = null;
    }, 1800);
  };

  const handleSelectSpec = (dimName: string, value: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[dimName] === value) delete next[dimName];
      else next[dimName] = value;
      return next;
    });
  };

  /** 校验规格是否选齐且可售；未选齐或售罄时给出 Toast 并滚动到规格区。 */
  const resolveSelectedSku = (): ProductSku | null => {
    if (product.specs.length > 0 && !complete) {
      toast.warning('请先选择商品规格');
      highlightSpecs();
      return null;
    }
    if (!matchedSku) {
      toast.warning('请先选择商品规格');
      highlightSpecs();
      return null;
    }
    if (matchedSku.status !== 1 || matchedSku.stockAvailable <= 0) {
      toast.warning('该规格暂时缺货，请选择其他规格');
      highlightSpecs();
      return null;
    }
    return matchedSku;
  };

  const handleToggleFavorite = () => {
    if (!hydrated || favoriteMutation.isPending) return;
    if (!loggedIn) {
      toast.info('登录后即可收藏商品');
      router.push(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    favoriteMutation.mutate(!favorited);
  };

  const handleShare = async () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/product/${product.id}`
        : `/product/${product.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement('input');
        input.value = url;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(input);
        if (!copied) throw new Error('复制失败');
      }
      toast.success('商品链接已复制，快去分享吧');
    } catch {
      toast.error('复制失败，请手动复制浏览器地址栏链接');
    }
  };

  const handleAddToCart = () => {
    if (!hydrated || offshelf || productSoldOut || addCartMutation.isPending) return;
    const sku = resolveSelectedSku();
    if (!sku) return;
    const qty = safeQuantity;

    try {
      recordCartPrice(sku.id, yuanToCents(sku.effectivePrice));
    } catch {
      // 忽略价格快照记录失败
    }

    if (!loggedIn) {
      useGuestCartStore.getState().addItem({
        skuId: sku.id,
        productId: product.id,
        productName: product.name,
        skuName: sku.name || formatSpecsText(sku.specValues),
        specValues: sku.specValues,
        imageUrl: sku.imageUrl || product.mainImage,
        price: sku.effectivePrice,
        originalPrice: sku.marketPrice,
        quantity: qty,
        selected: true,
      });
      toast.success('已加入购物车');
      return;
    }

    addCartMutation.mutate({ skuId: sku.id, quantity: qty });
  };

  const handleBuyNow = () => {
    if (!hydrated || offshelf || productSoldOut) return;
    const sku = resolveSelectedSku();
    if (!sku) return;
    if (!loggedIn) {
      toast.info('请先登录后购买');
      router.push(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    router.push(`/checkout?skuId=${sku.id}&quantity=${safeQuantity}`);
  };

  const actionDisabled =
    !hydrated || offshelf || productSoldOut || (Boolean(matchedSku) && !skuAvailable);

  const canSubscribeArrival = Boolean(!offshelf && matchedSku && !skuAvailable);

  const handleSubscribeArrival = () => {
    if (!hydrated || arrivalMutation.isPending) return;
    if (!matchedSku) return;
    if (!loggedIn) {
      toast.info('请先登录后订阅到货提醒');
      router.push(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    arrivalMutation.mutate(matchedSku.id);
  };

  const disabledReason = offshelf
    ? '该商品已下架，暂不支持购买'
    : productSoldOut
      ? '商品已售罄，看看其他好物吧'
      : matchedSku && !skuAvailable
        ? '该规格已售罄，请选择其他规格'
        : null;

  const memberPrice =
    matchedSku && isPositiveMoney(matchedSku.memberPrice) ? matchedSku.memberPrice : undefined;
  const memberPriceMin = isPositiveMoney(product.memberPriceMin)
    ? product.memberPriceMin
    : undefined;

  return (
    <div className="grid gap-6 min-[992px]:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,500px)_minmax(0,1fr)] xl:gap-8">
      {/* 左：图库 */}
      <div className="mx-auto w-full min-w-0 max-w-[480px] min-[992px]:sticky min-[992px]:top-24 min-[992px]:mx-0 min-[992px]:max-w-none min-[992px]:self-start">
        <ProductGallery
          name={product.name}
          images={baseImages}
          skuImage={skuImage || undefined}
          activeImage={activeImage}
          onActiveImageChange={setActiveImage}
          videoUrl={product.videoUrl}
          priority
        />
      </div>

      {/* 右：商品信息与购买 */}
      <div className="min-w-0">
        {offshelf ? (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm font-medium text-warning-700"
          >
            <Icon name="alert-circle" size={16} className="shrink-0" />
            该商品已下架，暂不支持购买
          </div>
        ) : null}

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {(product.tags ?? []).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {product.tags.map((tag) => (
                  <Tag key={tag} tone={getTagTone(tag)} variant="soft" size="sm">
                    {tag}
                  </Tag>
                ))}
              </div>
            ) : null}
            <h1 className="mt-2 text-2xl leading-snug font-bold tracking-tight text-ink-900 sm:text-[28px]">
              {product.name}
            </h1>
            {product.subtitle ? (
              <p className="mt-2 text-sm leading-6 text-ink-500">{product.subtitle}</p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <IconButton
              icon="heart"
              label={favorited ? '取消收藏' : '收藏商品'}
              variant={favorited ? 'secondary' : 'outline'}
              size="md"
              loading={
                favoriteMutation.isPending || (hydrated && loggedIn && favoritesQuery.isPending)
              }
              disabled={!hydrated}
              onClick={handleToggleFavorite}
              className={cn(favorited && 'text-brand-600')}
            />
            <IconButton
              icon="copy"
              label="复制商品链接"
              variant="outline"
              size="md"
              onClick={() => void handleShare()}
            />
          </div>
        </div>

        <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
          <span>品牌：{product.brandName || '—'}</span>
          <span>商品编号：{product.productNo}</span>
          <span>
            类目：
            <Link
              href={`/category/${product.categoryId}`}
              className="text-brand-600 transition-colors hover:text-brand-700 hover:underline"
            >
              {product.categoryName}
            </Link>
          </span>
        </p>

        {(product.serviceTags ?? []).length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-600">
            {product.serviceTags.map((tag) => (
              <li key={tag} className="inline-flex items-center gap-1">
                <Icon name="check-circle" size={14} className="text-success-600" />
                {tag}
              </li>
            ))}
          </ul>
        ) : null}

        {/* 价格区 */}
        <div className="mt-4 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-surface to-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {matchedSku ? (
              <PriceText
                price={matchedSku.effectivePrice}
                originalPrice={matchedSku.marketPrice}
                memberPrice={memberPrice}
                size="xl"
                className="gap-x-2.5"
              />
            ) : (
              <>
                <PriceText
                  price={product.priceMin}
                  originalPrice={product.marketPrice}
                  memberPrice={memberPriceMin}
                  size="xl"
                  className="gap-x-2.5"
                />
                {hasPriceRange ? (
                  <span className="inline-flex items-baseline gap-1.5 text-ink-400">
                    <span aria-hidden="true">-</span>
                    <PriceText price={product.priceMax} size="lg" />
                  </span>
                ) : null}
              </>
            )}
          </div>

          {matchedSku && matchedHasActivity ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl border border-brand-200/70 bg-surface/90 px-3 py-2">
              {matchedSku.activityType !== null && matchedSku.activityType !== undefined ? (
                <StatusBadge
                  meta={getActivityTypeMeta(matchedSku.activityType)}
                  size="sm"
                  variant="solid"
                  dot={false}
                />
              ) : null}
              {matchedSku.activityName ? (
                <span className="min-w-[8rem] flex-1 text-xs font-medium text-ink-800">
                  {matchedSku.activityName}
                </span>
              ) : (
                <span className="flex-1" />
              )}
              {matchedSku.activityEndAt ? (
                <Countdown
                  target={matchedSku.activityEndAt}
                  prefix="距结束"
                  onEnd={onRefreshProduct}
                  className="shrink-0"
                />
              ) : null}
            </div>
          ) : null}

          {limitHints.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {limitHints.map((hint) => (
                <Tag key={hint} tone="warning" size="sm" icon="clock">
                  {hint}
                </Tag>
              ))}
            </div>
          ) : null}

          {!complete && product.specs.length > 0 ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
              <Icon name="info" size={13} className="text-ink-400" />
              请选择商品规格查看最终价格与库存
            </p>
          ) : null}

          {productSoldOut ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger-600">
              <Icon name="alert-circle" size={14} />
              商品已售罄，补货中{matchedSku ? '，可订阅到货提醒' : '，选择规格后可订阅到货提醒'}
            </p>
          ) : matchedSku && !skuAvailable ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger-600">
              <Icon name="alert-circle" size={14} />
              该规格暂时缺货，请选择其他规格或订阅到货提醒
            </p>
          ) : null}

          {!matchedSku && !complete && hasActivitySku ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-brand-700">
              <Icon name="zap" size={13} />
              部分规格参与限时活动，选择规格查看活动价
            </p>
          ) : null}
        </div>

        {/* 规格选择 */}
        <div
          ref={specsRef}
          className={cn(
            'mt-4 rounded-2xl border bg-surface p-4 transition-all duration-200 sm:p-5',
            specHighlight ? 'border-danger-400 ring-2 ring-danger-400/30' : 'border-ink-200/70',
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink-900">选择规格</h2>
            {matchedSku ? (
              <span className="text-xs text-ink-500">库存：{stockMeta.label}</span>
            ) : null}
          </div>
          <SkuSelector
            specs={product.specs}
            skus={product.skus}
            selected={selected}
            onSelect={handleSelectSpec}
            matchedSku={matchedSku}
            complete={complete}
            disabled={offshelf}
          />
        </div>

        {/* 数量 */}
        <div className="mt-4 rounded-2xl border border-ink-200/70 bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-medium text-ink-800">购买数量</span>
              {matchedSku ? (
                <span className="text-xs text-ink-500">
                  {purchaseLimit > 0
                    ? `限购 ${purchaseLimit} 件`
                    : `库存 ${matchedSku.stockAvailable} 件`}
                </span>
              ) : (
                <span className="text-xs text-ink-400">选择规格后可调整</span>
              )}
            </div>
            <QuantityStepper
              value={safeQuantity}
              onChange={setQuantity}
              min={1}
              max={maxQuantity}
              disabled={!matchedSku || !skuAvailable || offshelf || !hydrated}
              size="md"
              inputLabel="购买数量"
            />
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              variant="secondary"
              size="lg"
              className="flex-1"
              loading={addCartMutation.isPending}
              disabled={actionDisabled}
              leftIcon={<Icon name="shopping-cart" size={18} className="hidden sm:block" />}
              onClick={handleAddToCart}
            >
              加入购物车
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              disabled={actionDisabled || addCartMutation.isPending}
              leftIcon={<Icon name="zap" size={18} className="hidden sm:block" />}
              onClick={handleBuyNow}
            >
              立即购买
            </Button>
          </div>
          {canSubscribeArrival ? (
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              disabled={arrivalSubscribed || arrivalMutation.isPending}
              loading={arrivalMutation.isPending}
              leftIcon={<Icon name="bell" size={17} />}
              onClick={handleSubscribeArrival}
            >
              {arrivalSubscribed ? '已订阅到货提醒' : '到货提醒'}
            </Button>
          ) : null}
          {disabledReason ? (
            <p role="status" className="text-xs font-medium text-danger-600">
              {disabledReason}
            </p>
          ) : !complete && product.specs.length > 0 ? (
            <p className="text-xs text-ink-400">请先选择完整规格后加入购物车或立即购买</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ProductMainSection;
