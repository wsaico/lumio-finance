import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TransactionComposer } from '@/components/transactions/TransactionComposer';

export default function NewTransactionScreen() {
  const params = useLocalSearchParams<{
    type?: string;
    accountId?: string;
    toAccountId?: string;
    mode?: string;
    scan?: string;
    capture?: string;
  }>();

  const initialType =
    params.type === 'INCOME' || params.type === 'TRANSFER' ? params.type : 'EXPENSE';
  const initialMode =
    params.mode === 'SUBSCRIPTION' || params.mode === 'RECURRING' || params.mode === 'UPCOMING'
      ? params.mode
      : undefined;

  return (
    <TransactionComposer
      initialType={initialType}
      initialAccountId={params.accountId}
      initialToAccountId={params.toAccountId}
      initialMode={initialMode}
      autoStartScan={params.scan === '1' || params.capture === 'scan'}
      autoStartVoice={params.capture === 'voice'}
    />
  );
}
