'use client';

import { CheckCircle2, Loader2, XCircle, Shield, Zap, Send } from 'lucide-react';
import type { ProofStatus } from '@/hooks/useProof';

interface Props {
  status: ProofStatus;
  progress: number;
  message: string;
  txHash: string | null;
  error: string | null;
}

const STEPS = [
  { key: 'preparing',  label: 'Prepare witness',    icon: Shield },
  { key: 'generating', label: 'Generate ZK proof',  icon: Zap },
  { key: 'verifying',  label: 'Verify proof',       icon: CheckCircle2 },
  { key: 'submitting', label: 'Submit to Stellar',  icon: Send },
  { key: 'done',       label: 'Complete',           icon: CheckCircle2 },
] as const;

const STATUS_ORDER: ProofStatus[] = ['idle', 'preparing', 'generating', 'verifying', 'submitting', 'done', 'error'];

function stepIndex(status: ProofStatus) {
  return STATUS_ORDER.indexOf(status) - 1; // -1 offset for idle
}

export function ProofStatusPanel({ status, progress, message, txHash, error }: Props) {
  if (status === 'idle') return null;

  const currentStep = stepIndex(status);

  return (
    <div className="card border-shield-700/40 animate-fade-in">
      <div className="flex items-center gap-2 mb-4">
        {status === 'error' ? (
          <XCircle className="w-5 h-5 text-red-400" />
        ) : status === 'done' ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        ) : (
          <Loader2 className="w-5 h-5 text-shield-400 animate-spin" />
        )}
        <h3 className="font-semibold text-white text-sm">
          {status === 'error' ? 'Proof Failed' : status === 'done' ? 'Transfer Complete' : 'Generating Proof…'}
        </h3>
      </div>

      {/* Progress bar */}
      {status !== 'error' && (
        <div className="mb-4">
          <div className="flex justify-between text-xs text-slate-400 mb-1.5">
            <span>{message}</span>
            <span>{progress}%</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-1.5">
            <div
              className="bg-shield-500 h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Steps */}
      <div className="space-y-2 mb-4">
        {STEPS.filter(s => s.key !== 'idle').map((step, i) => {
          const Icon = step.icon;
          const isActive  = i === currentStep;
          const isDone    = i < currentStep || status === 'done';
          const isPending = i > currentStep && status !== 'done';

          return (
            <div key={step.key} className={`flex items-center gap-2.5 text-sm ${
              isPending ? 'text-slate-500' :
              isDone    ? 'text-emerald-400' :
              isActive  ? 'text-shield-300' :
                          'text-slate-400'
            }`}>
              {isActive && status !== 'done' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
              ) : isDone ? (
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
              ) : (
                <Icon className="w-3.5 h-3.5 flex-shrink-0 opacity-40" />
              )}
              {step.label}
            </div>
          );
        })}
      </div>

      {/* Error */}
      {status === 'error' && error && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-lg px-3 py-2 text-red-400 text-xs">
          {error}
        </div>
      )}

      {/* Success */}
      {status === 'done' && txHash && (
        <div className="bg-emerald-900/20 border border-emerald-700/40 rounded-lg px-3 py-2">
          <div className="text-emerald-400 text-xs font-medium mb-0.5">Transaction confirmed</div>
          <div className="font-mono text-xs text-emerald-300 truncate">{txHash}</div>
        </div>
      )}
    </div>
  );
}
