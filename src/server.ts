import cors from 'cors';
import express, { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import env from './config/env';
import logger from './logger';
import entityRoutes from './routes/entityRoutes';
import healthRoutes from './routes/healthRoutes';
import syncRoutes from './routes/syncRoutes';
import webhookRoutes from './routes/webhookRoutes';

const app = express();

app.use(cors());

const jsonParser = express.json();
app.use(((req, res, next) => {
  if (req.method === 'POST' && req.originalUrl === '/webhook') {
    return next();
  }
  return jsonParser(req, res, next);
}) as RequestHandler);
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  logger.info({ method: req.method, path: req.originalUrl }, 'Incoming request');
  next();
});

app.post('/webhook', express.raw({ type: 'application/json' }), webhookRoutes);
app.use('/webhook', webhookRoutes);
app.use('/sync', syncRoutes);
app.use('/api', entityRoutes);
app.use(healthRoutes);

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Validation failed', details: err.flatten() });
    return;
  }

  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Internal Server Error' });
};

app.use(errorHandler);

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Server listening');
});

