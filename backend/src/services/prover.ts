/**
 * ProverService — Phase 2 server-side Groth16 proof generation
 *
 * Uses snarkjs to generate real Groth16 proofs for:
 *   - transfer_proof circuit
 *   - balance_proof circuit
 *   - commitment circuit
 *
 * Circuit artifacts loaded once at startup from /circuits/*.
 */

import path from 'path';
import fs from 'fs';

// snarkjs types
interface SnarkjsProof {
  pi_a: string[];
  pi_b: string[][];
  pi_c: string[];
  protocol: string;
  curve: string;
}

interface ProofResult {
  proof: SnarkjsProof;
  publicSignals: string[];
}

interface TransferWitness {
  merkle_root: string;
  nullifier: string;
  commitment_new: string;
  fee: string;
  amount: string;
  spending_key: string;
  nonce_old: string;
  nonce_new: string;
  receiver_pk: string;
  pathElements: string[];
  pathIndices: number[];
}

interface WithdrawWitness {
  merkle_root: string;
  nullifier: string;
  amount: string;
  spending_key: string;
  nonce: string;
  pathElements: string[];
  pathIndices: number[];
}

interface BalanceWitness {
  merkle_root: string;
  min_amount: string;
  amount: string;
  spending_key: string;
  nonce: string;
  pathElements: string[];
  pathIndices: number[];
}

const CIRCUITS_DIR = process.env.CIRCUITS_DIR
  ?? path.join(process.cwd(), '..', 'circuits', 'build');

export class ProverService {
  private snarkjs: typeof import('snarkjs') | null = null;
  private zkeyPaths: Record<string, string> = {};
  private wasmPaths: Record<string, string> = {};
  private ready = false;

  async initialize(): Promise<void> {
    // Dynamically import snarkjs (ESM)
    const { default: snarkjs } = await import('snarkjs') as any;
    this.snarkjs = snarkjs;

    const circuits = ['transfer_proof', 'balance_proof', 'commitment'];

    for (const name of circuits) {
      const zkeyPath = path.join(CIRCUITS_DIR, `${name}_final.zkey`);
      const wasmPath = path.join(CIRCUITS_DIR, `${name}_js`, `${name}.wasm`);

      if (fs.existsSync(zkeyPath) && fs.existsSync(wasmPath)) {
        this.zkeyPaths[name] = zkeyPath;
        this.wasmPaths[name] = wasmPath;
      } else {
        console.warn(`[ProverService] Circuit artifacts not found for ${name}. Run ./scripts/generate_keys.sh`);
      }
    }

    this.ready = Object.keys(this.zkeyPaths).length > 0;
    if (this.ready) {
      console.log(`[ProverService] Ready with circuits: ${Object.keys(this.zkeyPaths).join(', ')}`);
    } else {
      console.warn('[ProverService] No circuits loaded — running in placeholder mode');
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  /**
   * Generate a Groth16 proof for a private transfer.
   */
  async generateTransferProof(witness: TransferWitness): Promise<ProofResult> {
    if (!this.ready || !this.snarkjs) {
      return this.placeholderProof(['transfer', witness.merkle_root, witness.nullifier, witness.commitment_new, witness.fee]);
    }

    const startTime = Date.now();
    const { proof, publicSignals } = await (this.snarkjs as any).groth16.fullProve(
      witness,
      this.wasmPaths['transfer_proof'],
      this.zkeyPaths['transfer_proof'],
    ) as ProofResult;

    console.log(`[ProverService] Transfer proof generated in ${Date.now() - startTime}ms`);
    return { proof, publicSignals };
  }

  /**
   * Generate a Groth16 proof for a withdrawal.
   */
  async generateWithdrawProof(witness: WithdrawWitness): Promise<ProofResult> {
    if (!this.ready || !this.snarkjs) {
      return this.placeholderProof(['withdraw', witness.nullifier]);
    }

    const startTime = Date.now();
    // Withdraw uses balance_proof circuit — proves ownership without spending
    const { proof, publicSignals } = await (this.snarkjs as any).groth16.fullProve(
      witness,
      this.wasmPaths['balance_proof'],
      this.zkeyPaths['balance_proof'],
    ) as ProofResult;

    console.log(`[ProverService] Withdraw proof generated in ${Date.now() - startTime}ms`);
    return { proof, publicSignals };
  }

  /**
   * Generate a balance proof (proves ownership of >= min_amount).
   */
  async generateBalanceProof(witness: BalanceWitness): Promise<ProofResult> {
    if (!this.ready || !this.snarkjs) {
      return this.placeholderProof(['balance', witness.min_amount]);
    }

    const startTime = Date.now();
    const { proof, publicSignals } = await (this.snarkjs as any).groth16.fullProve(
      witness,
      this.wasmPaths['balance_proof'],
      this.zkeyPaths['balance_proof'],
    ) as ProofResult;

    console.log(`[ProverService] Balance proof generated in ${Date.now() - startTime}ms`);
    return { proof, publicSignals };
  }

  /**
   * Verify a proof against its verification key.
   */
  async verifyProof(
    circuitName: string,
    proof: SnarkjsProof,
    publicSignals: string[],
  ): Promise<boolean> {
    if (!this.snarkjs) return false;

    const vkeyPath = path.join(CIRCUITS_DIR, `${circuitName}_verification_key.json`);
    if (!fs.existsSync(vkeyPath)) {
      console.warn(`[ProverService] Verification key not found: ${vkeyPath}`);
      return false;
    }

    const vkey = JSON.parse(fs.readFileSync(vkeyPath, 'utf8'));
    return (this.snarkjs as any).groth16.verify(vkey, publicSignals, proof);
  }

  /**
   * Serialize a snarkjs proof to bytes for on-chain submission.
   * Encodes pi_a (64B) + pi_b (128B) + pi_c (64B) = 256 bytes total.
   */
  serializeProofToBytes(proof: SnarkjsProof): Uint8Array {
    const buf = Buffer.alloc(256, 0);
    // Simplified: encode first coordinate of each point as 32-byte big-endian
    const writeBigInt = (hex: string, offset: number) => {
      const cleaned = hex.startsWith('0x') ? hex.slice(2) : hex;
      const padded = cleaned.padStart(64, '0').slice(-64);
      Buffer.from(padded, 'hex').copy(buf, offset);
    };

    if (proof.pi_a?.[0]) writeBigInt(proof.pi_a[0], 0);
    if (proof.pi_a?.[1]) writeBigInt(proof.pi_a[1], 32);
    if (proof.pi_b?.[0]?.[0]) writeBigInt(proof.pi_b[0][0], 64);
    if (proof.pi_b?.[0]?.[1]) writeBigInt(proof.pi_b[0][1], 96);
    if (proof.pi_b?.[1]?.[0]) writeBigInt(proof.pi_b[1][0], 128);
    if (proof.pi_b?.[1]?.[1]) writeBigInt(proof.pi_b[1][1], 160);
    if (proof.pi_c?.[0]) writeBigInt(proof.pi_c[0], 192);
    if (proof.pi_c?.[1]) writeBigInt(proof.pi_c[1], 224);

    return new Uint8Array(buf);
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private placeholderProof(seeds: string[]): ProofResult {
    const seed = seeds.join(':');
    const hash = (s: string) => {
      const { createHash } = require('crypto');
      return '0x' + createHash('sha256').update(s).digest('hex');
    };

    return {
      proof: {
        pi_a: [hash(seed + 'a0'), hash(seed + 'a1'), '0x01'],
        pi_b: [
          [hash(seed + 'b00'), hash(seed + 'b01')],
          [hash(seed + 'b10'), hash(seed + 'b11')],
          ['0x01', '0x00'],
        ],
        pi_c: [hash(seed + 'c0'), hash(seed + 'c1'), '0x01'],
        protocol: 'groth16',
        curve: 'bn128',
      },
      publicSignals: seeds.slice(1),
    };
  }
}

// Singleton
export const prover = new ProverService();
