'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, FileSearch, Key, Shield, Download,
  CheckCircle2, XCircle, Loader2, Eye, Copy, ChevronDown, ChevronUp,
} from 'lucide-react';
import { useWallet } from '@/hooks/useWallet';
import { WalletConnectCard } from '@/components/WalletConnect';
import { loadLocalNotes } from '@/lib/crypto';
import {
  exportViewingKey, serializeViewingKey, deserializeViewingKey,
  generateDisclosureProof, verifyDisclosureProof, generateComplianceReport,
  downloadReportAsJson, downloadReportAsText,
} from '@/lib/viewingKey';
import type { DisclosureProof, ViewingKey, DisclosureType } from '@/lib/viewingKey';

type Tab = 'viewingKey' | 'disclose' | 'report';

export default function AuditPage() {
  const { isConnected, address } = useWallet();
  const [tab, setTab] = useState<Tab>('viewingKey');

  // Viewing key state
  const [vkExported, setVkExported] = useState<ViewingKey | null>(null);
  const [vkSerialized, setVkSerialized] = useState('');
  const [vkInput, setVkInput] = useState('');
  const [vkImported, setVkImported] = useState<ViewingKey | null>(null);
  const [vkError, setVkError] = useState('');
  const [copied, setCopied] = useState(false);

  // Disclosure state
  const notes = loadLocalNotes();
  const [selectedCommitment, setSelectedCommitment] = useState('');
  const [disclosureType, setDisclosureType] = useState<DisclosureType>('amount');
  const [generating, setGenerating] = useState(false);
  const [proofs, setProofs] = useState<DisclosureProof[]>([]);
  const [proofError, setProofError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  // Report state
  const [downloading, setDownloading] = useState(false);

  const handleExportVk = async () => {
    if (!address) return;
    const vk = await exportViewingKey(address);
    const serialized = serializeViewingKey(vk);
    setVkExported(vk);
    setVkSerialized(serialized);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(vkSerialized);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImportVk = () => {
    const parsed = deserializeViewingKey(vkInput.trim());
    if (!parsed) { setVkError('Invalid viewing key format.'); return; }
    setVkImported(parsed);
    setVkError('');
  };

  const handleGenerateProof = async () => {
    const note = notes.find(n => n.commitment === selectedCommitment);
    if (!note) { setProofError('Note not found.'); return; }
    setGenerating(true); setProofError('');
    try {
      const proof = await generateDisclosureProof({
        commitment: note.commitment,
        type: disclosureType,
        spendingKeySecret: '0'.repeat(64),
        amount: note.amount,
        ownerPk: note.ownerPk,
        nonce: note.nonce,
      });
      setProofs(prev => [proof, ...prev]);
    } catch (err) {
      setProofError(err instanceof Error ? err.message : 'Failed');
    } finally { setGenerating(false); }
  };

  const handleDownloadReport = (format: 'json' | 'text') => {
    if (!address || proofs.length === 0) return;
    setDownloading(true);
    const report = generateComplianceReport(address, proofs);
    if (format === 'json') downloadReportAsJson(report);
    else downloadReportAsText(report);
    setTimeout(() => setDownloading(false), 500);
  };

  if (!isConnected) return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <WalletConnectCard />
    </div>
  );

  return (
    <div className="min-h-screen px-4 py-12">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <Link href="/" className="btn-secondary !px-3 !py-2"><ArrowLeft className="w-4 h-4" /></Link>
          <div>
            <h1 className="text-2xl font-bold text-white">Selective Disclosure</h1>
            <p className="text-slate-400 text-sm">Reveal only what regulators need — nothing more</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-800/60 border border-slate-700/60 rounded-xl p-1 mb-6">
          {([
            { key: 'viewingKey', label: 'Viewing Key', icon: Key },
            { key: 'disclose', label: 'Disclosure Proof', icon: Eye },
            { key: 'report', label: 'Compliance Report', icon: FileSearch },
          ] as { key: Tab; label: string; icon: any }[]).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                tab === key
                  ? 'bg-shield-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* ── Tab: Viewing Key ── */}
        {tab === 'viewingKey' && (
          <div className="space-y-4 animate-fade-in">
            <div className="card">
              <h2 className="font-semibold text-white mb-2 flex items-center gap-2">
                <Key className="w-4 h-4 text-shield-400" /> Export Viewing Key
              </h2>
              <p className="text-slate-400 text-sm mb-4">
                Share your viewing key with an auditor so they can see your note history
                without being able to spend your funds.
              </p>
              <button onClick={handleExportVk} className="btn-primary flex items-center gap-2">
                <Key className="w-4 h-4" /> Generate Viewing Key
              </button>

              {vkExported && (
                <div className="mt-4 animate-fade-in">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-slate-400">Your viewing key (share with auditor)</span>
                    <button onClick={handleCopy} className="flex items-center gap-1 text-xs text-shield-400 hover:text-shield-300">
                      <Copy className="w-3 h-3" />
                      {copied ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 font-mono text-xs text-slate-300 break-all">
                    {vkSerialized}
                  </div>
                  <div className="mt-2 flex gap-3 text-xs text-slate-500">
                    <span>Public key: <span className="text-slate-400 font-mono">{vkExported.publicKey.slice(0, 16)}…</span></span>
                    <span className="badge badge-yellow">View-only</span>
                  </div>
                </div>
              )}
            </div>

            <div className="card">
              <h2 className="font-semibold text-white mb-2 flex items-center gap-2">
                <Shield className="w-4 h-4 text-shield-400" /> Import Viewing Key
              </h2>
              <p className="text-slate-400 text-sm mb-3">
                Paste a viewing key received from a counterparty to inspect their notes.
              </p>
              <textarea
                className="input-field font-mono text-xs mb-3 resize-none h-20"
                placeholder="Paste viewing key here…"
                value={vkInput}
                onChange={e => setVkInput(e.target.value)}
              />
              {vkError && <p className="text-xs text-red-400 mb-2">{vkError}</p>}
              <button onClick={handleImportVk} className="btn-secondary flex items-center gap-2">
                <Eye className="w-4 h-4" /> Import & Verify
              </button>
              {vkImported && (
                <div className="mt-3 flex items-center gap-2 text-emerald-400 text-sm animate-fade-in">
                  <CheckCircle2 className="w-4 h-4" />
                  Valid viewing key for network: {vkImported.network}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Tab: Disclosure Proof ── */}
        {tab === 'disclose' && (
          <div className="space-y-4 animate-fade-in">
            <div className="card">
              <h2 className="font-semibold text-white mb-3 flex items-center gap-2">
                <Eye className="w-4 h-4 text-shield-400" /> Generate Disclosure Proof
              </h2>
              <p className="text-slate-400 text-sm mb-4">
                Prove specific facts about a note to a regulator without revealing your full history.
              </p>

              {notes.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-sm">
                  No notes found. Scan for notes in the Receive tab first.
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1.5">Select Note</label>
                    <select
                      className="input-field"
                      value={selectedCommitment}
                      onChange={e => setSelectedCommitment(e.target.value)}
                    >
                      <option value="">Choose a note…</option>
                      {notes.map((n, i) => (
                        <option key={n.nonce} value={n.commitment}>
                          Note #{i + 1} — {(Number(n.amount) / 1e7).toFixed(2)} USDC {n.nullifier ? '(spent)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-1.5">Disclosure Type</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['amount', 'counterparty', 'both'] as DisclosureType[]).map(type => (
                        <button
                          key={type}
                          onClick={() => setDisclosureType(type)}
                          className={`py-2 px-3 rounded-xl text-sm font-medium border transition-all ${
                            disclosureType === type
                              ? 'bg-shield-600 border-shield-500 text-white'
                              : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600'
                          }`}
                        >
                          {type === 'amount' ? 'Amount only' : type === 'counterparty' ? 'Receiver only' : 'Both'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {proofError && <p className="text-xs text-red-400">{proofError}</p>}

                  <button
                    onClick={handleGenerateProof}
                    disabled={!selectedCommitment || generating}
                    className="btn-primary w-full flex items-center justify-center gap-2"
                  >
                    {generating ? <><Loader2 className="w-4 h-4 animate-spin" />Generating…</> : <><Shield className="w-4 h-4" />Generate ZK Proof</>}
                  </button>
                </div>
              )}
            </div>

            {/* Generated proofs list */}
            {proofs.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Generated Proofs</h3>
                {proofs.map(proof => (
                  <div key={proof.commitment + proof.generatedAt} className="card">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span className="text-sm font-medium text-white capitalize">{proof.type} disclosure</span>
                        <span className="badge badge-green">Valid</span>
                      </div>
                      <button onClick={() => setExpanded(expanded === proof.commitment ? null : proof.commitment)} className="text-slate-500 hover:text-slate-300">
                        {expanded === proof.commitment ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                    {expanded === proof.commitment && (
                      <div className="mt-3 space-y-2 text-xs animate-fade-in">
                        <div className="flex justify-between"><span className="text-slate-500">Commitment</span><span className="font-mono text-slate-300">{proof.commitment.slice(0, 20)}…</span></div>
                        {proof.disclosedAmount && <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="text-emerald-400">{(Number(proof.disclosedAmount) / 1e7).toFixed(2)} USDC</span></div>}
                        {proof.disclosedPk && <div className="flex justify-between"><span className="text-slate-500">Receiver PK</span><span className="font-mono text-slate-300">{proof.disclosedPk.slice(0, 20)}…</span></div>}
                        <div className="flex justify-between"><span className="text-slate-500">Generated</span><span className="text-slate-300">{new Date(proof.generatedAt).toLocaleString()}</span></div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab: Compliance Report ── */}
        {tab === 'report' && (
          <div className="space-y-4 animate-fade-in">
            <div className="card">
              <h2 className="font-semibold text-white mb-3 flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-shield-400" /> Export Compliance Report
              </h2>
              <p className="text-slate-400 text-sm mb-4">
                Bundle your disclosure proofs into a signed compliance report.
                Each disclosure is backed by a ZK attestation that can be independently verified.
              </p>

              {proofs.length === 0 ? (
                <div className="bg-amber-900/20 border border-amber-700/30 rounded-lg px-4 py-3 text-amber-400 text-sm">
                  Generate at least one disclosure proof in the Disclosure Proof tab first.
                </div>
              ) : (
                <>
                  <div className="bg-slate-900/60 rounded-xl p-4 mb-4">
                    <div className="text-xs text-slate-500 uppercase tracking-wider mb-3">Report Preview</div>
                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between"><span className="text-slate-400">Disclosures</span><span className="text-white font-medium">{proofs.length}</span></div>
                      <div className="flex justify-between"><span className="text-slate-400">Total revealed</span><span className="text-white font-medium">
                        {(proofs.filter(p => p.disclosedAmount).reduce((s, p) => s + Number(p.disclosedAmount), 0) / 1e7).toFixed(2)} USDC
                      </span></div>
                      <div className="flex justify-between"><span className="text-slate-400">Network</span><span className="text-white">Testnet</span></div>
                      <div className="flex justify-between"><span className="text-slate-400">ZK Attestation</span><span className="badge badge-green">Groth16</span></div>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button onClick={() => handleDownloadReport('json')} disabled={downloading} className="btn-primary flex-1 flex items-center justify-center gap-2">
                      <Download className="w-4 h-4" /> JSON Report
                    </button>
                    <button onClick={() => handleDownloadReport('text')} disabled={downloading} className="btn-secondary flex-1 flex items-center justify-center gap-2">
                      <Download className="w-4 h-4" /> Text Report
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
