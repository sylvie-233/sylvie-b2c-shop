import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import Link from 'next/link';
import { apiCall } from '@sylvie/api-client';
import { Icon } from '@sylvie/ui';
import { AnnouncementBar } from '@/components/home/AnnouncementBar';
import { FloorRenderer } from '@/components/home/FloorRenderer';
import { ProductWaterfall } from '@/components/home/ProductWaterfall';
import { ServicePromises } from '@/components/home/ServicePromises';
import { createServerClient } from '@/lib/api';
import type {
  HomeAnnouncementDto,
  HomeFloorsResponse,
  ProductCardDto,
} from '@/lib/api-types';

// 首页按请求渲染（数据层 60s 缓存），避免 Docker 构建期后端不可达时把降级页固化为静态 HTML
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'Sylvie 商城 · 科技好物' },
  description:
    'Sylvie 商城精选手机数码、电脑办公、智能穿戴与品质家电，正品保障、极速发货、7 天无理由退换，畅享品质生活。',
};

async function loadHomeFloors(): Promise<HomeFloorsResponse | null> {
  try {
    const client = createServerClient();
    return await apiCall(client.GET('/api/portal/home/floors'));
  } catch (error) {
    console.warn(
      '[home] 首页楼层加载失败，使用降级展示：',
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

async function loadRecommendations(): Promise<ProductCardDto[]> {
  try {
    const client = createServerClient();
    return await apiCall(
      client.GET('/api/portal/products/recommend', {
        params: { query: { type: 'forYou', limit: 8 } },
      }),
    );
  } catch (error) {
    console.warn(
      '[home] 推荐商品加载失败，隐藏推荐区：',
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

const loadHomeData = unstable_cache(
  async (): Promise<{ home: HomeFloorsResponse | null; recommendations: ProductCardDto[] }> => {
    const [home, recommendations] = await Promise.all([loadHomeFloors(), loadRecommendations()]);
    return { home, recommendations };
  },
  ['portal-home-data'],
  { revalidate: 60 },
);

function HomeFallback({ variant }: { variant: 'error' | 'empty' }) {
  const isError = variant === 'error';

  return (
    <section className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-surface to-ink-50 px-6 py-12 text-center shadow-xs sm:rounded-3xl sm:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-brand-200/40 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-warning-200/30 blur-3xl"
      />

      <div className="relative mx-auto flex max-w-xl flex-col items-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-brand-500 shadow-card ring-1 ring-brand-100">
          <Icon
            name={isError ? 'alert-circle' : 'sparkles'}
            size={26}
            strokeWidth={1.7}
          />
        </span>
        <h2 className="mt-5 text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
          {isError ? '首页内容暂时走丢了' : '首页内容准备中'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          {isError
            ? '首页楼层加载失败，可能是网络或服务暂时不可用。你可以刷新重试，或直接逛逛全部商品。'
            : '运营同学正在精心布置首页，你可以先逛逛全部商品，发现更多科技好物。'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Icon name="refresh" size={15} />
            重新加载
          </a>
          <Link
            href="/search"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            逛逛全部商品
            <Icon name="arrow-right" size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}

export default async function HomePage() {
  const { home, recommendations } = await loadHomeData();

  const floorAnnouncements: HomeAnnouncementDto[] =
    home?.floors.find((floor) => floor.type === 4)?.announcements ?? [];
  const topAnnouncements: HomeAnnouncementDto[] =
    home && home.announcements.length > 0 ? home.announcements : floorAnnouncements;
  const hasTopAnnouncements = topAnnouncements.length > 0;

  // 首页顶部统一展示公告条；若后端同时下发了独立的 type=4 公告楼层则避免重复渲染
  const floors = home
    ? hasTopAnnouncements
      ? home.floors.filter((floor) => floor.type !== 4)
      : home.floors
    : [];

  return (
    <>
      <h1 className="sr-only">Sylvie 商城 · 科技好物</h1>

      <div className="shop-container space-y-5 py-5 sm:space-y-6 md:py-8">
        {hasTopAnnouncements ? <AnnouncementBar announcements={topAnnouncements} /> : null}

        {home ? (
          floors.length > 0 ? (
            <div className="space-y-6 sm:space-y-8 md:space-y-10">
              {floors.map((floor) => (
                <FloorRenderer key={floor.id} floor={floor} />
              ))}
            </div>
          ) : (
            <HomeFallback variant="empty" />
          )
        ) : (
          <HomeFallback variant="error" />
        )}

        <ServicePromises />

        {recommendations.length > 0 ? (
          <ProductWaterfall
            title="为你推荐"
            subtitle="懂你的喜好，精选科技好物"
            products={recommendations}
            moreHref="/search"
          />
        ) : null}
      </div>
    </>
  );
}
