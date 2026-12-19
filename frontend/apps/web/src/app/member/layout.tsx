'use client';

import type { ReactNode } from 'react';
import { RequireAuth } from '@/components/common/RequireAuth';
import { MemberShell } from '@/components/member/MemberShell';

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <MemberShell>{children}</MemberShell>
    </RequireAuth>
  );
}
