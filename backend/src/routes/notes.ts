import type { FastifyInstance } from 'fastify';
import { db } from '../db/client.js';

export async function notesRoutes(server: FastifyInstance) {
  /**
   * GET /api/notes/:receiverHint
   *
   * Returns encrypted notes for a given receiver hint (public key prefix).
   * The client decrypts these locally with their spending key.
   */
  server.get<{ Params: { receiverHint: string } }>('/:receiverHint', async (req, reply) => {
    const { receiverHint } = req.params;

    if (!receiverHint || receiverHint.length < 8) {
      return reply.status(400).send({ error: 'receiverHint must be at least 8 hex characters' });
    }

    try {
      const result = await db.query<{
        commitment: string;
        encrypted_note: string;
        created_at: string;
        tx_hash: string | null;
        block_height: string | null;
      }>(
        `SELECT commitment, encrypted_note, created_at, tx_hash, block_height
         FROM encrypted_notes
         WHERE receiver_hint = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [receiverHint],
      );

      return reply.send({
        notes: result.rows.map(row => ({
          commitment:    row.commitment,
          encryptedNote: row.encrypted_note,
          createdAt:     row.created_at,
          txHash:        row.tx_hash,
          blockHeight:   row.block_height ? parseInt(row.block_height) : null,
        })),
        count: result.rowCount ?? 0,
      });
    } catch (err) {
      server.log.error(err, 'Failed to fetch notes');
      return reply.status(500).send({ error: 'Failed to fetch notes' });
    }
  });

  /**
   * POST /api/notes
   *
   * Store an encrypted note (called after a transfer is confirmed on-chain).
   */
  server.post<{
    Body: {
      commitment: string;
      encryptedNote: string;
      receiverHint?: string;
      txHash?: string;
      blockHeight?: number;
    };
  }>('/', async (req, reply) => {
    const { commitment, encryptedNote, receiverHint, txHash, blockHeight } = req.body;

    if (!commitment || commitment.length !== 64) {
      return reply.status(400).send({ error: 'commitment must be 32-byte hex (64 chars)' });
    }
    if (!encryptedNote) {
      return reply.status(400).send({ error: 'encryptedNote is required' });
    }

    try {
      await db.query(
        `INSERT INTO encrypted_notes (commitment, encrypted_note, receiver_hint, tx_hash, block_height)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (commitment) DO NOTHING`,
        [commitment, encryptedNote, receiverHint ?? null, txHash ?? null, blockHeight ?? null],
      );

      return reply.status(201).send({ ok: true });
    } catch (err) {
      server.log.error(err, 'Failed to store note');
      return reply.status(500).send({ error: 'Failed to store note' });
    }
  });
}
