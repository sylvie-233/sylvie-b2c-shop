import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginView } from '@/components/member/LoginView';

export const metadata: Metadata = {
  title: '登录 / 注册',
  description: '登录 Sylvie 商城会员账号，同步购物车、查看订单与会员专属优惠。',
};

function LoginFallback() {
  return (
    <div className="shop-container py-6 pb-24 sm:py-8 md:py-12 md:pb-12">
      <div className="mx-auto max-w-5xl">
        <div className="grid min-h-[480px] animate-pulse overflow-hidden rounded-3xl border border-ink-200/70 bg-surface shadow-card md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:grid-cols-[1.05fr_minmax(0,1fr)]">
          <div className="hidden bg-ink-100 md:block" />
          <div className="space-y-4 p-6 sm:p-8 lg:p-10">
            <div className="h-6 w-32 rounded bg-ink-200/70" />
            <div className="h-4 w-56 rounded bg-ink-200/60" />
            <div className="h-12 w-full rounded-xl bg-ink-100" />
            <div className="h-12 w-full rounded-xl bg-ink-100" />
            <div className="h-12 w-full rounded-xl bg-ink-200/70" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginView />
    </Suspense>
  );
}
