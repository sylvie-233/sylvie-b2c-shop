import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@sylvie/ui';

export const metadata: Metadata = {
  title: '页面未找到',
};

export default function NotFound() {
  return (
    <section className="shop-container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute inset-x-4 top-1/2 h-20 -translate-y-1/2 rounded-full bg-brand-500/15 blur-2xl"
        />
        <p className="relative bg-gradient-to-br from-brand-500 to-brand-700 bg-clip-text text-7xl font-black tracking-tighter text-transparent sm:text-8xl">
          404
        </p>
      </div>

      <h1 className="mt-6 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
        页面走丢了
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-ink-500">
        你访问的页面可能已下架、被移动，或从未存在。可以返回首页，或去搜索你想要的商品。
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="home" size={16} />
          返回首页
        </Link>
        <Link
          href="/search"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="search" size={16} />
          搜索商品
        </Link>
      </div>
    </section>
  );
}
