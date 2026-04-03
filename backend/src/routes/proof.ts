import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

// ── Input schemas ────────────────────────────────────────────────────────────

const DepositProofSchema = z.object({
  amount: z.number().positive(),
  ownerPk: z.string().length(64, 'ownerPk must be 32-byte hex (64 chars)'),
});

const TransferProofSchema = z.object({
  note: z.object({
    amount: z.number().positive(),
    nonce: z.string().length(64),
    commitment: z.string().length(64),
    treeIndex: z.number().nonnegative(),
  }),
  receiverPk: z.string().length(64),
  merkleRoot: z.string().length(64),
  merkleProof: z.object({
    pathElements: z.array(z.string().length(64)).length(20),
    pathIndices: z.array(z.union([z.literal(0), z.literal(1)])).length(20),
  }),
});

const WithdrawProofSchema = z.object({
  note: z.object({
    amount: z.number().positive(),
    nonce: z.string().length(64),
    commitment: z.string().length(64),
    treeIndex: z.number().nonnegative(),
  }),
  recipientAddress: z.string().min(56).max(56), // Stellar G-address
  merkleProof: z.object({
    pathElements: z.array(z.string().length(64)).length(20),
    pathIndices: z.array(z.union([z.literal(0), z.literal(1)])).length(20),
  }),
});

// ── Routes ───────────────────────────────────────────────────────────────────

export async function proofRoutes(server: FastifyInstance) {
  /**
   * POST /api/proof/deposit
   *
   * Compute a note commitment for a deposit.
   * Phase 1: returns a placeholder commitment.
   * Phase 2: computes real Poseidon(amount, ownerPk, nonce).
   */
  server.post('/deposit', async (req, reply) => {
    const parse = DepositProofSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parse.error.flatten() });
    }

    const { amount, ownerPk } = parse.data;

    // Phase 1 placeholder — real Poseidon hash computed in Phase 2
    const nonce = randomHex(32);
    const commitment = sha256Placeholder(`${amount}:${ownerPk}:${nonce}`);

    return reply.send({
      commitment,
      nonce,
      encryptedNote: encryptNotePlaceholder({ amount, ownerPk, nonce }),
      _phase1Note: 'Commitment is SHA-256 placeholder. Phase 2 replaces with Poseidon hash.',
    });
  });

  /**
   * POST /api/proof/transfer
   *
   * Generate a Groth16 ZK proof for a private transfer.
   * Phase 1: returns a placeholder proof structure.
   * Phase 2: runs full snarkjs Groth16 prover.
   */
  server.post('/transfer', async (req, reply) => {
    const parse = TransferProofSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parse.error.flatten() });
    }

    const { note, receiverPk, merkleRoot } = parse.data;

    // Phase 1: return stub — Phase 2 calls snarkjs.groth16.fullProve()
    const nullifier = sha256Placeholder(`nullifier:${note.nonce}`);
    const nonceNew  = randomHex(32);
    const commitmentNew = sha256Placeholder(`${note.amount}:${receiverPk}:${nonceNew}`);

    return reply.send({
      proof: {
        pi_a: ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)],
        pi_b: [['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)], ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)]],
        pi_c: ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)],
        protocol: 'groth16',
      },
      publicSignals: [merkleRoot, nullifier, commitmentNew],
      nullifier,
      commitmentNew,
      encryptedNote: encryptNotePlaceholder({ amount: note.amount, ownerPk: receiverPk, nonce: nonceNew }),
      _phase1Note: 'Proof is placeholder. Phase 2 integrates snarkjs Groth16 prover.',
    });
  });

  /**
   * POST /api/proof/withdraw
   *
   * Generate a ZK proof for withdrawing a shielded note to a plaintext address.
   * Phase 1: returns placeholder.
   * Phase 2: full snarkjs proof.
   */
  server.post('/withdraw', async (req, reply) => {
    const parse = WithdrawProofSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parse.error.flatten() });
    }

    const { note } = parse.data;
    const nullifier = sha256Placeholder(`nullifier:${note.nonce}`);

    return reply.send({
      proof: {
        pi_a: ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)],
        pi_b: [['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)], ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)]],
        pi_c: ['0x' + '0'.repeat(64), '0x' + '0'.repeat(64)],
        protocol: 'groth16',
      },
      publicSignals: [nullifier],
      nullifier,
      _phase1Note: 'Proof is placeholder. Phase 2 integrates snarkjs Groth16 prover.',
    });
  });
}

// ── Utilities (Phase 1 placeholders) ────────────────────────────────────────

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined') crypto.getRandomValues(arr);
  else {
    const { randomBytes } = require('crypto');
    const buf = randomBytes(bytes);
    return buf.toString('hex');
  }
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

function sha256Placeholder(input: string): string {
  const { createHash } = require('crypto');
  return createHash('sha256').update(input).digest('hex');
}

function encryptNotePlaceholder(note: { amount: number; ownerPk: string; nonce: string }): string {
  // Phase 2: replace with ChaCha20-Poly1305 authenticated encryption
  return Buffer.from(JSON.stringify(note)).toString('base64');
}
