import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';

import { healthRoutes }    from './routes/health.js';
import { proofRoutes }     from './routes/proof.js';
import { notesRoutes }     from './routes/notes.js';
import { treeRoutes }      from './routes/tree.js';
import { disclosureRoutes } from './routes/disclosure.js';
import { enterpriseRoutes } from './routes/enterprise.js';
import { prover }           from './services/prover.js';
import { stellarService }   from './services/stellar.js';
import { db }              from './db/client.js';

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const HOST = process.env.HOST ?? '0.0.0.0';

async function buildServer() {
  const server = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
      transport:
        process.env.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  // ── Security ──────────────────────────────────────────────────────────────
  await server.register(helmet, {
    crossOriginEmbedderPolicy: false, // Allow WASM loading from frontend
  });

  await server.register(cors, {
    origin: process.env.CORS_ORIGIN ?? ['http://localhost:3000'],
    methods: ['GET', 'POST', 'OPTIONS'],
  });

  await server.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });

  // ── Routes ────────────────────────────────────────────────────────────────
  await server.register(healthRoutes,    { prefix: '/api' });
  await server.register(proofRoutes,     { prefix: '/api/proof' });
  await server.register(notesRoutes,     { prefix: '/api/notes' });
  await server.register(treeRoutes,      { prefix: '/api/tree' });
  await server.register(disclosureRoutes, { prefix: '/api/proof' });
  await server.register(enterpriseRoutes, { prefix: '/v1' });

  // ── Background services ───────────────────────────────────────────────────
  prover.initialize().catch(err => server.log.warn('ProverService init failed:', err));
  stellarService.initialize().catch(err => server.log.warn('StellarService init failed:', err));

  // ── Global error handler ──────────────────────────────────────────────────
  server.setErrorHandler((error, _request, reply) => {
    server.log.error(error);
    const statusCode = error.statusCode ?? 500;
    reply.status(statusCode).send({
      error: statusCode >= 500 ? 'Internal Server Error' : error.message,
      statusCode,
    });
  });

  // ── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    server.log.info(`Received ${signal}, shutting down gracefully…`);
    await server.close();
    await stellarService.stop();
    await db.end();
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  return server;
}

async function main() {
  const server = await buildServer();

  try {
    await server.listen({ port: PORT, host: HOST });
    server.log.info(`🔒 Privacy-Shield API running at http://${HOST}:${PORT}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
}

main();
