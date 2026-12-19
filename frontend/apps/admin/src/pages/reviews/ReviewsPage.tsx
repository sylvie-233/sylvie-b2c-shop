import { useState } from 'react';
import { Tabs, type TabItem } from '@sylvie/ui';
import { PageHeader } from '@/components/PageHeader';
import { ReviewsTab } from './components/ReviewsTab';
import { QuestionsTab } from './components/QuestionsTab';
import { SensitiveWordsTab } from './components/SensitiveWordsTab';

const TABS: TabItem[] = [
  { value: 'reviews', label: '评价管理', icon: 'star' },
  { value: 'questions', label: '商品问答', icon: 'message-square' },
  { value: 'words', label: '敏感词库', icon: 'shield' },
];

/** 评价管理：评价审核/隐藏/回复、商品问答管理与敏感词库维护。 */
export default function ReviewsPage() {
  const [tab, setTab] = useState('reviews');

  return (
    <div className="space-y-5">
      <PageHeader
        title="评价管理"
        description="审核与回复商品评价、管理商品问答与敏感词库；违规内容可隐藏或驳回"
      />
      <Tabs items={TABS} value={tab} onValueChange={setTab} variant="line" listClassName="pb-px">
        {(active) => {
          if (active === 'questions') return <QuestionsTab />;
          if (active === 'words') return <SensitiveWordsTab />;
          return <ReviewsTab />;
        }}
      </Tabs>
    </div>
  );
}
