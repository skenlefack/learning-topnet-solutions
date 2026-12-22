// ============================================================================
// Topnet Solutions Academy — Tutor Service (academy-tutor)
// Port: 4006
// Manages: course passages index, learner profile, the AI tutor copilot.
// Every model runs on our own AI server (AI_BASE_URL): no external AI service.
// ============================================================================
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import {
  authPlugin,
  tenantScopePlugin,
  metricsPlugin,
  rateLimitPlugin,
  requestLoggerPlugin,
  swaggerPlugin,
  getCorsConfig,
  getJwtSecret,
} from '@topnet-academy/shared';
import { tutorRoutes } from './routes/tutor';
import { runtime } from './services/runtime';

const SERVICE_NAME = 'academy-tutor';
const PORT = parseInt(process.env.SERVICE_PORT || '4006', 10);

async function bootstrap() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
    trustProxy: true,
  });

  // --- Plugins ---
  await app.register(swaggerPlugin, { serviceName: SERVICE_NAME, servicePort: PORT });
  await app.register(metricsPlugin);
  await app.register(cors, getCorsConfig());
  await app.register(rateLimitPlugin);
  await app.register(requestLoggerPlugin);
  await app.register(jwt, { secret: getJwtSecret() });

  // --- Shared auth + tenant scope ---
  await app.register(authPlugin);
  await app.register(tenantScopePlugin);

  // --- Routes ---
  await app.register(tutorRoutes);

  // Health check
  app.get('/health', async () => ({
    status: 'ok',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
  }));

  // --- Error handler ---
  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    return reply.code(error.statusCode || 500).send({
      success: false,
      error: error.message || 'Internal Server Error',
    });
  });

  // --- Start ---
  try {
    await app.listen({ port: PORT, host: '0.0.0.0' });
    app.log.info(`[${SERVICE_NAME}] Running on port ${PORT}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  // --- Non-blocking init: passages already indexed ---
  try {
    const count = await runtime.load();
    app.log.info(`[${SERVICE_NAME}] ${count} passages loaded (model ${runtime.embedder.model})`);
  } catch (err: any) {
    app.log.warn(`[${SERVICE_NAME}] Passages not loaded (non-blocking): ${err.message}`);
  }

  // --- Graceful shutdown ---
  const signals = ['SIGINT', 'SIGTERM'];
  signals.forEach((signal) => {
    process.on(signal, async () => {
      app.log.info(`[${SERVICE_NAME}] Received ${signal}, shutting down...`);
      await app.close();
      process.exit(0);
    });
  });
}

bootstrap();
