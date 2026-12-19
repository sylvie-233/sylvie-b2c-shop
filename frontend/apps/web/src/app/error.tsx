'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Button, Icon } from '@sylvie/ui';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[web] 页面渲染异常：', error);
  }, [error]);

  return (
    <section
      role="alert"
      className="shop-container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center"
    >
      <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-danger-100 bg-danger-50 text-danger-600 shadow-xs">
        <Icon name="alert-circle" size={28} strokeWidth={1.7} />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
        页面加载出了点小问题
      </h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-ink-500">
        可能是网络波动或服务暂时不可用。你可以点击重试，若问题持续存在，请稍后再访问或返回首页。
      </p>
      {error.digest ? (
        <p className="mt-2 text-xs text-ink-400">错误编号：{error.digest}</p>
      ) : null}

      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button
          size="md"
          onClick={reset}
          leftIcon={<Icon name="refresh" size={15} />}
          className="h-10 rounded-xl px-5"
        >
          重试
        </Button>
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink-200 bg-surface px-5 text-sm font-medium text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Icon name="home" size={16} />
          返回首页
        </Link>
      </div>
    </section>
  );
}
