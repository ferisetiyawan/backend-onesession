import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { config } from './config.js';
import authRoutes from './routes/auth';
import appsRoutes from './routes/apps';
import adminRoutes from './routes/admin';
import sessionsRoutes from './routes/sessions';

const app = express();
app.use(express.json({ limit: '2mb' }));

// ---------------------------------------------------------------------------
// CORS
// Portal (config.CORS_ORIGINS) dan semua origin chrome-extension:// diizinkan.
// ---------------------------------------------------------------------------
function isAllowedOrigin(origin: string): boolean {
  if (origin.startsWith('chrome-extension://')) return true;
  if (origin.startsWith('moz-extension://')) return true;
  return config.corsOrigins.includes(origin) || config.corsOrigins.includes('*');
}

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    if (isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') {
    return res.status(origin && !isAllowedOrigin(origin) ? 403 : 204).end();
  }
  return next();
});

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/apps', appsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/sessions', sessionsRoutes);

// 404
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[backend] error:', err);
  res.status(500).json({ error: 'Internal server error', detail: err?.message });
});

app.listen(config.port, () => {
  console.log(`✓ Backend API running at http://localhost:${config.port}`);
  console.log(`  Health check : http://localhost:${config.port}/api/health`);
});
