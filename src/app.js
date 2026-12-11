import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { contentRouter } from './modules/content/content.routes.js';
import { fractionIslandRouter } from './modules/fraction-island/fraction-island.routes.js';
import { errorHandler } from './shared/errors/error-handler.js';

export const app = express();
app.use(cors({ origin: env.CLIENT_ORIGIN }));
app.use(express.json({ limit: '32kb' }));
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/content', contentRouter);
app.use('/api/students/:studentId/fraction-island', fractionIslandRouter);
app.use((_req, _res, next) => next(Object.assign(new Error('Route not found.'), { status: 404 })));
app.use(errorHandler);
