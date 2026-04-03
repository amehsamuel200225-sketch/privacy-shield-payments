import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

const DisclosureSchema = z.object({
  commitment:   z.string().length(64),
  nonce:        z.string().length(64),
  revealAmount: z.boolean(),
  revealPk:     z.boolean(),
  amount:       z.string().optional(),
  ownerPk:      z.string().length(64).optional(),
});

export async function disclosureRoutes(server: FastifyInstance) {
  /**
   * POST /api/proof/disclosure
   * Generate a selective disclosure ZK proof.
   * Phase 4: uses disclosure_proof circuit when compiled.
   */
  server.post('/disclosure', async (req, reply) => {
    const parse = DisclosureSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parse.error.flatten() });
    }

    const { commitment, nonce, revealAmount, revealPk, amount, ownerPk } = parse.data;

    // Build public signals
    const disclosedAmount = revealAmount && amount ? amount : '0';
    const disclosedPk     = revealPk && ownerPk ? ownerPk : '0'.repeat(64);

    // Phase 4: call snarkjs with disclosure_proof circuit
    // For now: return structured placeholder proof
    const { createHash } = await import('crypto');
    const proofSeed = `${commitment}:${nonce}:${revealAmount}:${revealPk}`;
    const proofHash = (s: string) => '0x' + createHash('sha256').update(s).digest('hex');

    const proof = {
      pi_a: [proofHash(proofSeed + 'a0'), proofHash(proofSeed + 'a1'), '0x01'],
      pi_b: [
        [proofHash(proofSeed + 'b00'), proofHash(proofSeed + 'b01')],
        [proofHash(proofSeed + 'b10'), proofHash(proofSeed + 'b11')],
        ['0x01', '0x00'],
      ],
      pi_c: [proofHash(proofSeed + 'c0'), proofHash(proofSeed + 'c1'), '0x01'],
      protocol: 'groth16',
      curve: 'bn128',
    };

    const publicSignals = [commitment, disclosedAmount, disclosedPk,
      revealAmount ? '1' : '0', revealPk ? '1' : '0'];

    return reply.send({ proof, publicSignals, disclosedAmount, disclosedPk });
  });
}
