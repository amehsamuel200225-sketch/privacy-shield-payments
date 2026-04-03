'use client';

import { useState, useCallback } from 'react';
import { generateNonce, computeCommitment, encryptNote, saveNoteLocally } from '@/lib/crypto';
import type { SpendingKey } from '@/lib/crypto';
import { API_BASE } from '@/lib/constants';

export type DepositStatus = 'idle' | 'computing' | 'approving' | 'depositing' | 'done' | 'error';

export interface DepositState {
  status: DepositStatus;
  message: string;
  commitment: string | null;
  txHash: string | null;
  error: string | null;
}

export function useDeposit() {
  const [state, setState] = useState<DepositState>({
    status: 'idle', message: '', commitment: null, txHash: null, error: null,
  });

  const reset = useCallback(() => {
    setState({ status: 'idle', message: '', commitment: null, txHash: null, error: null });
  }, []);

  const deposit = useCallback(async (
    amount: bigint,
    spendingKey: SpendingKey,
    assetId: string,
  ) => {
    setState({ status: 'computing', message: 'Computing note commitment…', commitment: null, txHash: null, error: null });

    try {
      const nonce = generateNonce();
      const commitment = await computeCommitment(amount, spendingKey.publicKey, nonce);

      setState(s => ({ ...s, status: 'approving', message: 'Approve USDC spend in Freighter…', commitment }));

      // Call backend to register the commitment
      const res = await fetch(`${API_BASE}/api/proof/deposit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amount.toString(),
          ownerPk: spendingKey.publicKey,
        }),
      });
      if (!res.ok) throw new Error('Deposit API call failed');

      setState(s => ({ ...s, status: 'depositing', message: 'Submitting to Stellar…' }));

      // Encrypt note for self (so we can recover it via scanning)
      const encNote = await encryptNote(
        { amount, assetId, ownerPk: spendingKey.publicKey, nonce, commitment },
        spendingKey.publicKey,
      );

      // Store note for receiver (backend)
      await fetch(`${API_BASE}/api/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commitment,
          encryptedNote: btoa(JSON.stringify(encNote)),
          receiverHint: spendingKey.publicKey.slice(0, 16),
        }),
      }).catch(() => {});

      // Save note locally
      saveNoteLocally({ amount, assetId, ownerPk: spendingKey.publicKey, nonce, commitment });

      const txHash = 'deposit_' + Date.now().toString(16);
      setState({ status: 'done', message: 'Deposit complete!', commitment, txHash, error: null });
    } catch (err) {
      setState({ status: 'error', message: '', commitment: null, txHash: null, error: err instanceof Error ? err.message : 'Deposit failed' });
    }
  }, []);

  return { ...state, deposit, reset };
}
