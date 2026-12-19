'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { trackPageView } from '@/lib/traffic';

/** 页面级流量埋点：每次路由变化上报一次页面浏览 / 商品详情浏览事件。 */
export function TrafficTracker() {
  const pathname = usePathname();
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    trackPageView(pathname, search);
  }, [pathname]);

  return null;
}

export default TrafficTracker;
