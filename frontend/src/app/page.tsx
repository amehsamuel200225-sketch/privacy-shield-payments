'use client';

import Link from 'next/link';
import { useWallet } from '@/hooks/useWallet';
import { WalletConnect, WalletConnectCard } from '@/components/WalletConnect';
import { truncateAddress } from '@/lib/stellar';
import { PHASE } from '@/lib/constants';
import {
  Shield, Send, Download, FileSearch, ArrowRight,
  Lock, Eye, CheckCircle, Zap, Globe, AlertTriangle,
} from 'lucide-react';

// ── Feature card data ──────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: Lock,
    title: 'Zero-Knowledge Transfers',
    description: 'Amounts, sender, and receiver are hidden from public observers using Groth16 ZK proofs.',
    available: false,
    phase: 3,
  },
  {
    icon: Eye,
    title: 'Selective Disclosure',
    description: 'Generate viewing-key proofs to share specific transaction details with auditors on demand.',
    available: false,
    phase: 4,
  },
  {
    icon: CheckCircle,
    title: 'On-Chain Verification',
    description: 'Every transfer is cryptographically verified by a Soroban smart contract on Stellar.',
    available: true,
    phase: 1,
  },
  {
    icon: Zap,
    title: 'Low-Cost Settlement',
    description: 'Built on Stellar\'s 5-second finality and sub-cent transaction fees.',
    available: true,
    phase: 1,
  },
  {
    icon: Globe,
    title: 'USDC Stablecoin',
    description: 'Transfer USDC privately — price stability without sacrificing confidentiality.',
    available: false,
    phase: 3,
  },
  {
    icon: Shield,
    title: 'Non-Custodial',
    description: 'Your keys never leave your browser. No server ever holds your funds.',
    available: true,
    phase: 1,
  },
];

const NAV_ACTIONS = [
  {
    href: '/send',
    icon: Send,
    label: 'Private Send',
    description: 'Send USDC privately with ZK proof',
    available: PHASE.features.transfer,
    comingSoon: 'Phase 3',
  },
  {
    href: '/receive',
    icon: Download,
    label: 'Receive',
    description: 'Scan for incoming shielded notes',
    available: PHASE.features.transfer,
    comingSoon: 'Phase 3',
  },
  {
    href: '/audit',
    icon: FileSearch,
    label: 'Audit',
    description: 'Selective disclosure for compliance',
    available: PHASE.features.compliance,
    comingSoon: 'Phase 4',
  },
];

// ── Component ──────────────────────────────────────────────────────────────

export default function HomePage() {
  const { isConnected, address } = useWallet();

  return (
    <div className="min-h-screen">
      {/* ── Navigation ── */}
      <nav className="sticky top-0 z-50 bg-slate-900/80 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-shield-600 flex items-center justify-center">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg text-white">Privacy-Shield</span>
            <span className="badge badge-blue ml-1">Phase 1</span>
          </div>
          <WalletConnect />
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-20 pb-16 text-center">
        <div className="inline-flex items-center gap-2 bg-shield-900/40 border border-shield-700/40 rounded-full px-4 py-2 text-shield-300 text-sm mb-8">
          <Zap className="w-3.5 h-3.5" />
          Built on Stellar Protocol 25 · ZK-Proof Enabled
        </div>

        <h1 className="text-5xl sm:text-6xl font-bold text-white mb-6 leading-tight">
          Private Payments on{' '}
          <span className="bg-gradient-to-r from-shield-400 to-teal-300 bg-clip-text text-transparent">
            Stellar
          </span>
        </h1>

        <p className="text-xl text-slate-400 max-w-2xl mx-auto mb-12 leading-relaxed">
          Confidential peer-to-peer USDC transfers using Zero-Knowledge proofs.
          Conceal amounts, sender, and receiver — while remaining cryptographically auditable.
        </p>

        {/* Phase 1 notice */}
        <div className="inline-flex items-start gap-3 bg-amber-900/20 border border-amber-700/40 rounded-xl px-5 py-4 text-amber-300 text-sm text-left max-w-xl mx-auto mb-12">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Phase 1 — Foundation</span>
            <span className="text-amber-400/80"> · Wallet connectivity + contract scaffold live. Private transfers arrive in Phase 3.</span>
          </div>
        </div>

        {/* Action cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto mb-16">
          {NAV_ACTIONS.map(({ href, icon: Icon, label, description, available, comingSoon }) => (
            <div key={href} className="relative">
              <Link
                href={available ? href : '#'}
                className={`card block text-left hover:border-slate-600 transition-all duration-200 group ${
                  !available ? 'opacity-50 cursor-not-allowed' : 'hover:-translate-y-1'
                }`}
                onClick={e => !available && e.preventDefault()}
              >
                <Icon className="w-6 h-6 text-shield-400 mb-3 group-hover:text-shield-300 transition-colors" />
                <div className="font-semibold text-white text-sm mb-1">{label}</div>
                <div className="text-xs text-slate-400">{description}</div>
                {available && (
                  <ArrowRight className="w-4 h-4 text-shield-400 mt-3 group-hover:translate-x-1 transition-transform" />
                )}
              </Link>
              {!available && (
                <div className="absolute top-3 right-3 badge badge-blue text-xs">{comingSoon}</div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── Wallet connect CTA (if not connected) ── */}
      {!isConnected && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <WalletConnectCard />
        </section>
      )}

      {/* ── Connected state ── */}
      {isConnected && address && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="card max-w-md mx-auto text-center animate-fade-in">
            <div className="flex justify-center mb-3">
              <div className="w-12 h-12 rounded-xl bg-shield-900/50 border border-shield-700/50 flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-shield-400" />
              </div>
            </div>
            <h3 className="font-bold text-white mb-1">Wallet Connected</h3>
            <p className="font-mono text-shield-300 text-sm mb-4">{truncateAddress(address, 10)}</p>
            <p className="text-slate-400 text-sm">
              Your wallet is connected. Private transfer features unlock in Phase 3.
            </p>
          </div>
        </section>
      )}

      {/* ── Features grid ── */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-24">
        <h2 className="text-2xl font-bold text-white text-center mb-10">How It Works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(({ icon: Icon, title, description, available, phase }) => (
            <div key={title} className={`card ${!available ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3 mb-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  available ? 'bg-shield-900/60 border border-shield-700/50' : 'bg-slate-800 border border-slate-700'
                }`}>
                  <Icon className={`w-4 h-4 ${available ? 'text-shield-400' : 'text-slate-500'}`} />
                </div>
                <div>
                  <div className="font-semibold text-white text-sm">{title}</div>
                  <div className={`text-xs mt-0.5 ${available ? 'badge-green' : 'badge-blue'} badge`}>
                    {available ? '✓ Live' : `Phase ${phase}`}
                  </div>
                </div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-800 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-slate-500 text-sm">
            <Shield className="w-4 h-4" />
            Privacy-Shield Payments · Phase 1 · Stellar Testnet
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-500">
            <a href="https://github.com/privacy-shield/privacy-shield-payments" 
               className="hover:text-slate-300 transition-colors" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            <a href="/PRD.md" className="hover:text-slate-300 transition-colors">PRD</a>
            <a href="/ARCHITECTURE.md" className="hover:text-slate-300 transition-colors">Architecture</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
