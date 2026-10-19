import { useState, useEffect } from 'react';
import { Dialog, SegmentedControl } from '@/components/ui';
import { useUI } from '@/store/ui';
import { TransactionForm, type FormMode } from './TransactionForm';
import { useT } from '@/i18n';

export function QuickAddDialog() {
  const { quickAddOpen, quickAddType, closeQuickAdd } = useUI();
  const { t } = useT();
  const [mode, setMode] = useState<FormMode>('expense');
  useEffect(() => { if (quickAddOpen) setMode(quickAddType ?? 'expense'); }, [quickAddOpen, quickAddType]);
  return (
    <Dialog open={quickAddOpen} onClose={closeQuickAdd} title={mode === 'expense' ? t('qa.recordExpense') : mode === 'income' ? t('qa.addIncome') : mode === 'transfer' ? t('qa.transfer') : 'Send money home'} size="md">
      <div className="mb-4">
        <SegmentedControl label="Transaction type" value={mode} onChange={setMode} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }, { value: 'remittance', label: 'Remittance' }]} className="w-full [&>button]:flex-1" />
      </div>
      <TransactionForm key={mode} mode={mode} onSaved={closeQuickAdd} />
    </Dialog>
  );
}
