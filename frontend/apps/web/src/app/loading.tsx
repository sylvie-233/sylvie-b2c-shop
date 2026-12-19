import { Skeleton } from '@sylvie/ui';

export default function Loading() {
  return (
    <div
      className="shop-container space-y-5 py-5 sm:space-y-6 md:py-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">页面加载中…</span>

      {/* 公告条 */}
      <div className="flex items-center gap-3 rounded-xl border border-ink-200/70 bg-surface px-4 py-3">
        <Skeleton className="h-6 w-6" radius="lg" />
        <Skeleton className="h-3.5 w-40 sm:w-64" />
      </div>

      {/* 轮播 */}
      <Skeleton className="aspect-[16/6] w-full" radius="xl" />

      {/* 金刚区 */}
      <div className="rounded-2xl border border-ink-200/70 bg-surface p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 sm:gap-6">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex flex-col items-center gap-2">
              <Skeleton className="h-14 w-14 sm:h-16 sm:w-16" radius="xl" />
              <Skeleton className="h-3 w-14" />
            </div>
          ))}
        </div>
      </div>

      {/* 商品瀑布 */}
      <div className="space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-ink-200/70 bg-surface p-2.5 sm:p-3"
            >
              <Skeleton className="aspect-square w-full" radius="xl" />
              <Skeleton className="mt-3 h-4 w-4/5" />
              <Skeleton className="mt-2 h-3 w-3/5" />
              <Skeleton className="mt-3 h-6 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
