import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Icon, Tabs, type TabItem } from '@sylvie/ui';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { BillImportModal } from './reconciliation/BillImportModal';
import { BillsTab } from './reconciliation/BillsTab';
import { DiffsTab } from './reconciliation/DiffsTab';

type ReconciliationTab = 'bills' | 'diffs';

const TAB_ITEMS: TabItem[] = [
  { value: 'bills', label: '对账单', icon: 'file-check' },
  { value: 'diffs', label: '差异处理', icon: 'alert-circle' },
];

/** 财务对账：对账单导入与差异处理。 */
export default function ReconciliationPage() {
  const { hasPerm } = useAdminPerm();
  const queryClient = useQueryClient();
  const canImport = hasPerm('finance:bill_import');

  const [activeTab, setActiveTab] = useState<ReconciliationTab>('bills');
  const [presetBillId, setPresetBillId] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const handleTabChange = (value: string) => {
    const next: ReconciliationTab = value === 'diffs' ? 'diffs' : 'bills';
    if (next === 'diffs') setPresetBillId('');
    setActiveTab(next);
  };

  const handleViewDiffs = (billId: number) => {
    setImportOpen(false);
    setPresetBillId(String(billId));
    setActiveTab('diffs');
  };

  const handleImported = () => {
    void queryClient.invalidateQueries({
      queryKey: ['admin', 'finance', 'reconciliation', 'bills'],
    });
    void queryClient.invalidateQueries({
      queryKey: ['admin', 'finance', 'reconciliation', 'diffs'],
    });
  };

  const actions =
    activeTab === 'bills' && canImport ? (
      <Button leftIcon={<Icon name="upload" size={16} />} onClick={() => setImportOpen(true)}>
        导入对账单
      </Button>
    ) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="对账管理"
        description="导入渠道对账单、查看匹配结果并处理对账差异"
        actions={actions}
      />

      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        items={TAB_ITEMS}
        variant="line"
        contentClassName="mt-5"
      >
        {(activeValue) =>
          activeValue === 'diffs' ? (
            <DiffsTab initialBillId={presetBillId} />
          ) : (
            <BillsTab onViewDiffs={handleViewDiffs} />
          )
        }
      </Tabs>

      {importOpen ? (
        <BillImportModal
          open
          onClose={() => setImportOpen(false)}
          onImported={handleImported}
          onViewDiffs={handleViewDiffs}
        />
      ) : null}
    </div>
  );
}
