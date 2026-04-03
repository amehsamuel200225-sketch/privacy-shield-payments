'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Send, Shield, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useWallet } from '@/hooks/useWallet';
import { useProof } from '@/hooks/useProof';
import { WalletConnectCard } from '@/components/WalletConnect';
import { ProofStatusPanel } from '@/components/ProofStatus';
import { generateNonce, generateStealthAddress } from '@/lib/crypto';
import { API_BASE } from '@/lib/constants';

export default function SendPage() {
  const { isConnected } = useWallet();
  const proof = useProof();
  const [form, setForm] = useState({ recipient: '', amount: '', memo: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.recipient || form.recipient.length !== 56) e.recipient = 'Enter a valid Stellar address (56 chars)';
    if (!form.amount || isNaN(Number(form.amount)) || Number(form.amount) <= 0) e.amount = 'Enter a valid positive amount';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSend = async () => {
    if (!validate()) return;
    proof.reset();
    const nonceOld = generateNonce();
    const nonceNew = generateNonce();
    const { stealthPk } = await generateStealthAddress(form.recipient);
    let merkleRoot = '0'.repeat(64);
    let pathElements = Array(20).fill('0'.repeat(64));
    let pathIndices = Array(20).fill(0);
    try {
      const r = await fetch(`${API_BASE}/api/tree/root`);
      const d = await r.json();
      merkleRoot = d.root ?? merkleRoot;
    } catch {}
    await proof.generateTransferProof({
      amount: BigInt(Math.round(Number(form.amount) * 1e7)),
      spendingKey: '0'.repeat(64),
      nonceOld, nonceNew,
      receiverPk: stealthPk,
      merkleRoot, pathElements, pathIndices, fee: 0n,
    });
  };

  if (!isConnected) return <div className="min-h-screen flex items-center justify-center px-4"><WalletConnectCard /></div>;

  return (
    <div className="min-h-screen px-4 py-12">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <Link href="/" className="btn-secondary !px-3 !py-2"><ArrowLeft className="w-4 h-4" /></Link>
          <div>
            <h1 className="text-2xl font-bold text-white">Private Send</h1>
            <p className="text-slate-400 text-sm">ZK-shielded USDC transfer — amounts hidden on-chain</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 bg-shield-900/30 border border-shield-700/40 rounded-xl px-4 py-3 mb-6 text-shield-300 text-sm">
          <Shield className="w-4 h-4 flex-shrink-0 mt-0.5" />
          Amount, sender, and receiver are hidden. Only a ZK validity proof is recorded on-chain.
        </div>

        <div className="card mb-4">
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Recipient Address</label>
              <input className="input-field" placeholder="G…" value={form.recipient}
                onChange={e => setForm(f => ({ ...f, recipient: e.target.value.trim() }))}
                disabled={proof.status !== 'idle' && proof.status !== 'error'} />
              {errors.recipient && <p className="mt-1 text-xs text-red-400">{errors.recipient}</p>}
              <p className="mt-1 text-xs text-slate-500">A stealth address is generated — receiver address never exposed.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Amount (USDC)</label>
              <div className="relative">
                <input className="input-field pr-16" placeholder="0.00" type="number" value={form.amount}
                  onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  disabled={proof.status !== 'idle' && proof.status !== 'error'} />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm">USDC</span>
              </div>
              {errors.amount && <p className="mt-1 text-xs text-red-400">{errors.amount}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Private memo <span className="text-slate-500 font-normal">(optional)</span></label>
              <input className="input-field" placeholder="What's this for?" value={form.memo}
                onChange={e => setForm(f => ({ ...f, memo: e.target.value }))}
                disabled={proof.status !== 'idle' && proof.status !== 'error'} />
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 text-amber-400 text-xs bg-amber-900/20 border border-amber-700/30 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
            Testnet only — do not send real funds.
          </div>
        </div>

        {proof.status !== 'idle' && (
          <div className="mb-4">
            <ProofStatusPanel status={proof.status} progress={proof.progress}
              message={proof.message} txHash={proof.txHash} error={proof.error} />
          </div>
        )}

        {(proof.status === 'idle' || proof.status === 'error') && (
          <button onClick={handleSend} className="btn-primary w-full flex items-center justify-center gap-2">
            <Send className="w-4 h-4" /> Generate Proof & Send
          </button>
        )}
        {proof.status === 'done' && (
          <button onClick={proof.reset} className="btn-secondary w-full flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Send Another
          </button>
        )}
      </div>
    </div>
  );
}
