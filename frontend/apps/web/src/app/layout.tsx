import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Footer } from '@/components/layout/Footer';
import { TrafficTracker } from '@/components/common/TrafficTracker';
import { Header } from '@/components/layout/Header';
import { MobileTabBar } from '@/components/layout/MobileTabBar';
import { Providers } from './providers';
import './globals.css';

const SITE_TITLE = 'Sylvie 商城';
const SITE_DESCRIPTION =
  'Sylvie 商城精选手机数码、电脑办公、智能穿戴与品质家电，正品保障、极速发货、7 天无理由退换，畅享品质生活。';

export const metadata: Metadata = {
  title: {
    default: 'Sylvie 商城 · 科技好物',
    template: `%s | ${SITE_TITLE}`,
  },
  description: SITE_DESCRIPTION,
  keywords: ['Sylvie 商城', '科技好物', '手机数码', '电脑办公', '智能穿戴', '品质家电'],
  applicationName: SITE_TITLE,
  authors: [{ name: 'Sylvie' }],
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    title: 'Sylvie 商城 · 科技好物',
    description: SITE_DESCRIPTION,
    siteName: SITE_TITLE,
    locale: 'zh_CN',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#ff5a1f',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-surface-subtle text-ink-900 antialiased">
        <Providers>
          <TrafficTracker />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-surface focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-brand-700 focus:shadow-popover focus:ring-2 focus:ring-brand-500/40"
          >
            跳到主要内容
          </a>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <Footer />
            <MobileTabBar />
          </div>
        </Providers>
      </body>
    </html>
  );
}
