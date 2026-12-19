import type { FloorRenderDto } from '@/lib/api-types';
import { AnnouncementBar } from './AnnouncementBar';
import { BannerCarousel } from './BannerCarousel';
import { NavGrid } from './NavGrid';
import { ProductWaterfall } from './ProductWaterfall';
import { TopicHero } from './TopicHero';

export interface FloorRendererProps {
  floor: FloorRenderDto;
  className?: string;
}

/**
 * 楼层类型：0 轮播；1 金刚区；2 专题区；3 商品瀑布；4 公告条。
 * 首页与专题页共用。
 */
function resolveMoreHref(floor: FloorRenderDto): string {
  const text = `${floor.title ?? ''} ${floor.name ?? ''}`;
  if (text.includes('新品')) return '/search?sort=newest';
  if (text.includes('热销') || text.includes('热卖')) return '/search?sort=sales';
  return '/search';
}

export function FloorRenderer({ floor, className }: FloorRendererProps) {
  switch (floor.type) {
    case 0:
      return floor.banners.length > 0 ? (
        <BannerCarousel banners={floor.banners} className={className} />
      ) : null;

    case 1:
      return floor.navItems.length > 0 ? (
        <NavGrid
          items={floor.navItems}
          title={floor.title || undefined}
          subtitle={floor.subtitle || undefined}
          className={className}
        />
      ) : null;

    case 2:
      return floor.topic ? <TopicHero topic={floor.topic} className={className} /> : null;

    case 3:
      return floor.products.length > 0 ? (
        <ProductWaterfall
          title={floor.title || floor.name || '精选好物'}
          subtitle={floor.subtitle || undefined}
          products={floor.products}
          moreHref={resolveMoreHref(floor)}
          className={className}
        />
      ) : null;

    case 4:
      return floor.announcements.length > 0 ? (
        <AnnouncementBar announcements={floor.announcements} className={className} />
      ) : null;

    default:
      return null;
  }
}

export default FloorRenderer;
