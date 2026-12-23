import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import userRoutes from './routes/user.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';

const API_PREFIX = '/api/v1';
const JSON_BODY_LIMIT = '10kb';
const URL_ENCODED_BODY_LIMIT = '10kb';

const app = express();

// Only opt in behind a verified, single-hop reverse proxy.
if (config.trustProxyHops === 1) app.set('trust proxy', 1);

app.disable('x-powered-by');

app.use(helmet());
app.use(
  cors({
    origin: config.clientUrl,
  })
);

if (config.isDevelopment) {
  // Morgan's default URL token includes query parameters.
  morgan.token('path', (req) => req.path);
  app.use(morgan(':method :path :status :response-time ms'));
}

app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: URL_ENCODED_BODY_LIMIT }));

app.use(`${API_PREFIX}/health`, healthRoutes);
app.use(`${API_PREFIX}/auth`, authRoutes);
app.use(`${API_PREFIX}/incidents`, incidentRoutes);
app.use(`${API_PREFIX}/users`, userRoutes);
app.use(`${API_PREFIX}/dashboard`, dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
