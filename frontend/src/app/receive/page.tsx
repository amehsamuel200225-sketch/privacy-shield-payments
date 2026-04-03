'use client';

import { useState, useCallback } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Search, Loader2, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useWallet } from '@/hooks/useWallet';
import { WalletConnectCard } from '@/components/WalletConnect';
import { scanNotes, deriveSpendingKey, saveNoteLocally, loadLocalNotes } from '@/lib/crypto';
import type { Note, EncryptedNote } from '@/lib/crypto';
import { API_BASE } from '@/lib/constants';
import { formatUsdc } from '@/lib/stellar';

export default function ReceivePage() {
  const { isConnected, address } = useWallet();
  const [scanning, setScanning] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [scanned, setScanned] = useState(false);
  const [showAmounts, setShowAmounts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleScan = useCallback(async () => {
    if (!address) return;
    setScanning(true); setError(null);
    try {
      const spendingKey = await deriveSpendingKey(address);
      const hint = spendingKey.publicKey.slice(0, 16);
      const res = await fetch(`${API_BASE}/api/notes/${hint}`);
      if (!res.ok) throw new Error('Failed to fetch notes');
      const { notes: encNotes } = await res.json();
      const localNotes = loadLocalNotes();
      const encryptedNotes: EncryptedNote[] = encNotes.map((n: any) => {
        try { return JSON.parse(atob(n.encryptedNote)); } catch { return null; }
      }).filter(Boolean);
      const found = await scanNotes(encryptedNotes, spendingKey);
      const all = [...localNotes, ...found].filter((n, i, arr) => arr.findIndex(x => x.nonce === n.nonce) === i);
      all.forEach(saveNoteLocally);
      setNotes(all); setScanned(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally { setScanning(false); }
  }, [address]);

  const totalBalance = notes.filter(n => !n.nullifier).reduce((sum, n) => sum + n.amount, 0n);

  if (!isConnected) return <div className="min-h-screen flex items-center justify-center px-4"><WalletConnectCard /></div>;

  return (
    <div className="min-h-screen px-4 py-12">
      <div className="max-w-lg mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <Link href="/" className="btn-secondary !px-3 !py-2"><ArrowLeft className="w-4 h-4" /></Link>
          <div>
            <h1 className="text-2xl font-bold text-white">Receive</h1>
            <p className="text-slate-400 text-sm">Scan for shielded notes addressed to you</p>
          </div>
        </div>

        {scanned && (
          <div className="card mb-5 border-shield-700/40 animate-fade-in">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm text-slate-400">Private Balance</span>
              <button onClick={() => setShowAmounts(v => !v)} className="text-slate-500 hover:text-slate-300 transition-colors">
                {showAmounts ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="text-3xl font-bold text-white font-mono">
              {showAmounts ? `${formatUsdc(Number(totalBalance))} USDC` : '••••••'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {notes.filter(n => !n.nullifier).length} unspent note(s)
            </div>
          </div>
        )}

        <div className="card mb-5">
          <p className="text-sm text-slate-400 mb-4 leading-relaxed">
            Your spending key decrypts notes locally. Only a public key hint is sent to the server.
          </p>
          {error && <div className="mb-4 bg-red-900/20 border border-red-700/40 rounded-lg px-3 py-2 text-red-400 text-xs">{error}</div>}
          <button onClick={handleScan} disabled={scanning} className="btn-primary w-full flex items-center justify-center gap-2">
            {scanning ? <><Loader2 className="w-4 h-4 animate-spin" />Scanning…</> : scanned ? <><RefreshCw className="w-4 h-4" />Rescan</> : <><Search className="w-4 h-4" />Scan for Notes</>}
          </button>
        </div>

        {scanned && (
          <div className="space-y-3 animate-fade-in">
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Your Notes ({notes.length})</h2>
            {notes.length === 0 && (
              <div className="card text-center text-slate-500 py-10">
                <Download className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No notes found for this address.</p>
              </div>
            )}
            {notes.map((note, i) => (
              <div key={note.nonce} className={`card ${note.nullifier ? 'opacity-50' : ''}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className={`badge ${note.nullifier ? 'badge-red' : 'badge-green'}`}>
                      {note.nullifier ? '✗ Spent' : '✓ Unspent'}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">Note #{i + 1}</span>
                  </div>
                  <div className="font-bold text-white font-mono text-sm">
                    {showAmounts ? `${formatUsdc(Number(note.amount))} USDC` : '••••'}
                  </div>
                </div>
                <div className="text-xs text-slate-500 font-mono truncate">nonce: {note.nonce.slice(0, 24)}…</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
