import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MessagesView } from '@/components/member/MessagesView';

export const metadata: Metadata = {
  title: '消息中心',
  description: '查看系统通知、订单通知与营销通知。',
};

function MessagesFallback() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-32 animate-pulse rounded bg-ink-200/70" />
      <div className="h-10 w-72 animate-pulse rounded-xl bg-ink-200/50" />
      <div className="h-12 animate-pulse rounded-2xl bg-ink-200/50" />
      <div className="h-32 animate-pulse rounded-2xl bg-ink-200/50" />
      <div className="h-32 animate-pulse rounded-2xl bg-ink-200/50" />
    </div>
  );
}

export default function MemberMessagesPage() {
  return (
    <Suspense fallback={<MessagesFallback />}>
      <MessagesView />
    </Suspense>
  );
}
