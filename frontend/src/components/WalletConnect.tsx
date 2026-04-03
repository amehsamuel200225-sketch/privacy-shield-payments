'use client';

import { useWallet } from '@/hooks/useWallet';
import { truncateAddress } from '@/lib/stellar';
import { Shield, Wallet, AlertCircle, Loader2, LogOut, CheckCircle2 } from 'lucide-react';

export function WalletConnect() {
  const { status, address, network, error, connect, disconnect } = useWallet();

  if (status === 'connected' && address) {
    return (
      <div className="flex items-center gap-3">
        {/* Network badge */}
        <span className={`badge ${network === 'testnet' ? 'badge-yellow' : 'badge-green'}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
          {network ?? 'unknown'}
        </span>

        {/* Address */}
        <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2">
          <CheckCircle2 className="w-4 h-4 text-shield-400" />
          <span className="font-mono text-sm text-slate-200">{truncateAddress(address)}</span>
        </div>

        {/* Disconnect */}
        <button
          onClick={disconnect}
          className="btn-secondary !px-3 !py-2"
          title="Disconnect wallet"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (status === 'connecting') {
    return (
      <button disabled className="btn-primary flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        Connecting…
      </button>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-red-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="max-w-xs truncate">{error}</span>
        </div>
        <button onClick={connect} className="btn-secondary text-sm !py-2">
          Retry
        </button>
      </div>
    );
  }

  return (
    <button onClick={connect} className="btn-primary flex items-center gap-2">
      <Wallet className="w-4 h-4" />
      Connect Freighter
    </button>
  );
}

/**
 * Inline wallet connect card — shown in the middle of the page
 * when the user hasn't connected yet.
 */
export function WalletConnectCard() {
  const { connect, status, error } = useWallet();

  return (
    <div className="card max-w-md mx-auto text-center animate-fade-in">
      <div className="flex justify-center mb-4">
        <div className="w-16 h-16 rounded-2xl bg-shield-900/50 border border-shield-700/50 flex items-center justify-center">
          <Shield className="w-8 h-8 text-shield-400" />
        </div>
      </div>

      <h2 className="text-xl font-bold text-white mb-2">Connect Your Wallet</h2>
      <p className="text-slate-400 text-sm mb-6 leading-relaxed">
        Connect your Freighter wallet to start sending private payments on Stellar.
        Make sure you&apos;re on the <span className="text-amber-400 font-medium">Testnet</span> network.
      </p>

      {error && (
        <div className="mb-4 flex items-start gap-2 bg-red-900/20 border border-red-700/40 rounded-lg px-4 py-3 text-red-400 text-sm text-left">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        onClick={connect}
        disabled={status === 'connecting'}
        className="btn-primary w-full flex items-center justify-center gap-2"
      >
        {status === 'connecting' ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Connecting…
          </>
        ) : (
          <>
            <Wallet className="w-4 h-4" />
            Connect Freighter
          </>
        )}
      </button>

      <p className="mt-4 text-xs text-slate-500">
        Don&apos;t have Freighter?{' '}
        <a
          href="https://freighter.app"
          target="_blank"
          rel="noopener noreferrer"
          className="text-shield-400 hover:text-shield-300 underline"
        >
          Install it here
        </a>
      </p>
    </div>
  );
}
