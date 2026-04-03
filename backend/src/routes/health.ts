import type { FastifyInstance } from 'fastify';
import { db } from '../db/client.js';

export async function healthRoutes(server: FastifyInstance) {
  server.get('/health', async (_req, reply) => {
    // Check DB connectivity
    let dbOk = false;
    try {
      await db.query('SELECT 1');
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const status = dbOk ? 'ok' : 'degraded';
    const statusCode = dbOk ? 200 : 503;

    return reply.status(statusCode).send({
      status,
      version: '0.1.0',
      phase: 1,
      timestamp: new Date().toISOString(),
      services: {
        database: dbOk ? 'ok' : 'unavailable',
        stellar: 'not_checked', // Phase 2: add Horizon connectivity check
        zkProver: 'not_initialized', // Phase 2: add snarkjs readiness check
      },
      network: process.env.STELLAR_NETWORK ?? 'testnet',
    });
  });

  // Liveness probe (k8s style)
  server.get('/healthz', async (_req, reply) => {
    return reply.send({ alive: true });
  });
}
