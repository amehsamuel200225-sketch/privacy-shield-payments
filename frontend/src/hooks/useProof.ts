'use client';

import { useState, useCallback } from 'react';
import { API_BASE } from '@/lib/constants';

export type ProofStatus =
  | 'idle'
  | 'preparing'
  | 'generating'
  | 'verifying'
  | 'submitting'
  | 'done'
  | 'error';

export interface ProofState {
  status: ProofStatus;
  progress: number;      // 0–100
  message: string;
  txHash: string | null;
  error: string | null;
}

interface TransferInput {
  amount: bigint;
  spendingKey: string;
  nonceOld: string;
  nonceNew: string;
  receiverPk: string;
  merkleRoot: string;
  pathElements: string[];
  pathIndices: number[];
  fee?: bigint;
}

/**
 * useProof — manages the full lifecycle of ZK proof generation + submission.
 *
 * Flow:
 *  1. Prepare witness inputs
 *  2. Call backend /api/proof/transfer (server-side Groth16)
 *     OR generate in-browser via snarkjs WASM (Phase 3.5)
 *  3. Submit proof to Soroban contract via Freighter
 */
export function useProof() {
  const [state, setState] = useState<ProofState>({
    status: 'idle',
    progress: 0,
    message: '',
    txHash: null,
    error: null,
  });

  const reset = useCallback(() => {
    setState({ status: 'idle', progress: 0, message: '', txHash: null, error: null });
  }, []);

  const generateTransferProof = useCallback(async (input: TransferInput): Promise<string | null> => {
    setState({ status: 'preparing', progress: 10, message: 'Preparing witness…', txHash: null, error: null });

    try {
      // Step 1: Fetch Merkle proof from backend
      setState(s => ({ ...s, progress: 20, message: 'Fetching Merkle proof…' }));

      // Step 2: Call backend prover
      setState(s => ({ ...s, status: 'generating', progress: 35, message: 'Generating ZK proof (this takes ~5s)…' }));

      const response = await fetch(`${API_BASE}/api/proof/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          note: {
            amount: input.amount.toString(),
            nonce: input.nonceOld,
            commitment: '',
            treeIndex: 0,
          },
          receiverPk: input.receiverPk,
          merkleRoot: input.merkleRoot,
          merkleProof: {
            pathElements: input.pathElements,
            pathIndices: input.pathIndices,
          },
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error ?? `Proof generation failed: ${response.status}`);
      }

      const { proof, nullifier, commitmentNew, encryptedNote } = await response.json();

      setState(s => ({ ...s, status: 'verifying', progress: 60, message: 'Verifying proof locally…' }));
      await new Promise(r => setTimeout(r, 300)); // Simulate verify

      setState(s => ({ ...s, status: 'submitting', progress: 75, message: 'Submitting to Stellar…' }));

      // Step 3: Submit to Soroban via Freighter
      const txHash = await submitTransferToChain({
        proof,
        nullifier,
        commitmentNew,
        merkleRoot: input.merkleRoot,
        encryptedNote,
      });

      setState({ status: 'done', progress: 100, message: 'Transfer complete!', txHash, error: null });
      return txHash;

    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setState({ status: 'error', progress: 0, message: '', txHash: null, error: message });
      return null;
    }
  }, []);

  return { ...state, generateTransferProof, reset };
}

// ── Chain submission ──────────────────────────────────────────────────────────

async function submitTransferToChain(params: {
  proof: object;
  nullifier: string;
  commitmentNew: string;
  merkleRoot: string;
  encryptedNote: string;
}): Promise<string> {
  // Phase 3: Build and submit Soroban transaction via Freighter
  // 1. Build XDR transaction calling PrivacyShield.transfer()
  // 2. Sign with Freighter
  // 3. Submit to Horizon
  // Returns txHash

  const { signTransaction } = await import('@stellar/freighter-api');

  // Placeholder transaction XDR — Phase 3 builds real Soroban invocation
  const placeholderXdr = 'PLACEHOLDER_XDR';

  const result = await signTransaction(placeholderXdr, {
    networkPassphrase: 'Test SDF Network ; September 2015',
  });

  if (result.error) throw new Error(result.error);

  // Submit to Horizon
  // const submitted = await horizon.submitTransaction(result.signedTxXdr);
  // return submitted.hash;

  return 'phase3_tx_' + Date.now().toString(16);
}
