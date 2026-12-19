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
    <section className="rounded-xl border border-ink-200 bg-surface px-6 py-12 text-center sm:py-16">
      <div className="mx-auto flex max-w-md flex-col items-center">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-ink-100 text-ink-600">
          <Icon name={isError ? 'alert-circle' : 'package'} size={20} />
        </span>
        <h2 className="mt-4 text-lg font-semibold tracking-tight text-ink-900 sm:text-xl">
          {isError ? '首页内容暂时无法加载' : '首页内容准备中'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-ink-500">
          {isError
            ? '可能是网络或服务暂时不可用，请稍后重试，或直接逛逛全部商品。'
            : '运营正在配置首页内容，你可以先逛逛全部商品。'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-500 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-600"
          >
            <Icon name="refresh" size={15} />
            重新加载
          </a>
          <Link
            href="/search"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ink-300 bg-surface px-4 text-sm font-medium text-ink-700 transition-colors hover:bg-ink-50"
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

      <div className="shop-container space-y-5 py-4 sm:space-y-6 md:py-6">
        {hasTopAnnouncements ? <AnnouncementBar announcements={topAnnouncements} /> : null}

        {home ? (
          floors.length > 0 ? (
            <div className="space-y-5 sm:space-y-7 md:space-y-8">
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
