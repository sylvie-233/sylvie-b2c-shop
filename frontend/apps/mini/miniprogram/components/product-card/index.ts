import type { ProductCardDto } from '../../types/api';
import { getProductTagTone } from '../../utils/constants';
import { formatMoney, formatSales, yuanToCents } from '../../utils/format';
import { goProduct } from '../../utils/navigate';
import { resolveMediaUrl } from '../../utils/url';

interface ProductCardView {
  id: number;
  name: string;
  subtitle: string;
  image: string;
  priceMin: string;
  marketPriceText: string;
  isRange: boolean;
  salesText: string;
  soldOut: boolean;
  tags: Array<{ label: string; tone: string }>;
}

const EMPTY_VIEW: ProductCardView = {
  id: 0,
  name: '',
  subtitle: '',
  image: '',
  priceMin: '0.00',
  marketPriceText: '',
  isRange: false,
  salesText: '0',
  soldOut: false,
  tags: [],
};

function buildView(product: ProductCardDto | null | undefined): ProductCardView {
  if (!product) return { ...EMPTY_VIEW };
  const priceMinCents = yuanToCents(product.priceMin);
  const priceMaxCents = yuanToCents(product.priceMax);
  const marketCents = yuanToCents(product.marketPrice);
  const hasMarket = marketCents > priceMinCents && marketCents > 0;
  return {
    id: product.id,
    name: product.name || '',
    subtitle: product.subtitle || '',
    image: resolveMediaUrl(product.mainImage),
    priceMin: product.priceMin || '0.00',
    marketPriceText: hasMarket ? formatMoney(product.marketPrice) : '',
    isRange: priceMaxCents > priceMinCents,
    salesText: formatSales(product.salesCount),
    soldOut: Boolean(product.soldOut),
    tags: (product.tags ?? [])
      .filter(Boolean)
      .slice(0, 3)
      .map((label) => ({ label, tone: getProductTagTone(label) })),
  };
}

Component({
  properties: {
    product: { type: Object, value: null },
    size: { type: String, value: 'md' },
  },

  data: {
    view: EMPTY_VIEW,
  },

  observers: {
    product(product: ProductCardDto | null) {
      this.setData({ view: buildView(product) });
    },
  },

  methods: {
    onTap() {
      const id = this.data.view.id;
      if (id) goProduct(id);
    },
  },
});
