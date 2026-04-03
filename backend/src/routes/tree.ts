import type { FastifyInstance } from 'fastify';
import { db } from '../db/client.js';

const TREE_DEPTH = 20;
const ZERO_HASH  = '0'.repeat(64); // Poseidon(0) placeholder

export async function treeRoutes(server: FastifyInstance) {
  /**
   * GET /api/tree/root
   * Returns the current Merkle root and tree size.
   */
  server.get('/root', async (_req, reply) => {
    try {
      const sizeResult = await db.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM commitments',
      );
      const treeSize = parseInt(sizeResult.rows[0]?.count ?? '0', 10);

      const rootResult = await db.query<{ hash: string }>(
        `SELECT hash FROM merkle_nodes WHERE level = $1 AND idx = 0 LIMIT 1`,
        [TREE_DEPTH],
      );
      const root = rootResult.rows[0]?.hash ?? ZERO_HASH;

      return reply.send({ root, treeSize });
    } catch (err) {
      server.log.error(err);
      return reply.status(500).send({ error: 'Failed to fetch tree root' });
    }
  });

  /**
   * GET /api/tree/path/:commitment
   * Returns the Merkle inclusion proof for a given commitment.
   * Phase 1: returns placeholder zeros. Phase 2: real incremental Merkle tree.
   */
  server.get<{ Params: { commitment: string } }>('/path/:commitment', async (req, reply) => {
    const { commitment } = req.params;

    if (!commitment || commitment.length !== 64) {
      return reply.status(400).send({ error: 'commitment must be 32-byte hex (64 chars)' });
    }

    try {
      const row = await db.query<{ tree_index: string }>(
        'SELECT tree_index FROM commitments WHERE commitment = $1',
        [commitment],
      );

      if (!row.rows[0]) {
        return reply.status(404).send({ error: 'Commitment not found in tree' });
      }

      const treeIndex = parseInt(row.rows[0].tree_index, 10);

      // Phase 1: return zeroed-out path (Phase 2 computes real Merkle siblings)
      const pathElements = Array(TREE_DEPTH).fill(ZERO_HASH);
      const pathIndices  = Array(TREE_DEPTH).fill(0).map((_, i) =>
        (treeIndex >> i) & 1,
      );

      return reply.send({
        commitment,
        treeIndex,
        pathElements,
        pathIndices,
        _phase1Note: 'Merkle path is placeholder zeros. Phase 2 computes real siblings.',
      });
    } catch (err) {
      server.log.error(err);
      return reply.status(500).send({ error: 'Failed to compute Merkle path' });
    }
  });

  /**
   * GET /api/tree/commitment/:index
   * Returns the commitment at a given tree index.
   */
  server.get<{ Params: { index: string } }>('/commitment/:index', async (req, reply) => {
    const index = parseInt(req.params.index, 10);
    if (isNaN(index) || index < 0) {
      return reply.status(400).send({ error: 'index must be a non-negative integer' });
    }

    try {
      const result = await db.query<{ commitment: string; inserted_at: string }>(
        'SELECT commitment, inserted_at FROM commitments WHERE tree_index = $1',
        [index],
      );

      if (!result.rows[0]) {
        return reply.status(404).send({ error: 'No commitment at this index' });
      }

      return reply.send(result.rows[0]);
    } catch (err) {
      server.log.error(err);
      return reply.status(500).send({ error: 'Failed to fetch commitment' });
    }
  });
}
