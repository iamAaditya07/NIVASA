import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { env } from './config/env.js';
import { initStore } from './data/store.js';
import { getSupabaseStatus } from './data/supabase.js';
import { adminRouter } from './routes/admin.js';
import { assistantRouter } from './routes/assistant.js';
import { authRouter } from './routes/auth.js';
import { communityRouter } from './routes/community.js';
import { complaintsRouter } from './routes/complaints.js';
import { dashboardRouter } from './routes/dashboard.js';
import { feesRouter } from './routes/fees.js';
import { messRouter } from './routes/mess.js';
import { faceRouter, outpassRouter } from './routes/outpass.js';

const app = express();

app.use(
  cors({
    origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  const supabase = getSupabaseStatus();
  res.json({
    service: 'NIVASA API',
    status: 'ok',
    database: supabase.connected && supabase.tableReady ? 'SUPABASE' : 'LOCAL_JSON',
    supabase,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/mess', messRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/outpasses', outpassRouter);
app.use('/api/face', faceRouter);
app.use('/api/fees', feesRouter);
app.use('/api/community', communityRouter);
app.use('/api/admin', adminRouter);
app.use('/api/assistant', assistantRouter);

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler — never leak stack traces in production
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[NIVASA Server Error]', err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

async function start() {
  await initStore();
  app.listen(env.port, () => {
    console.log(`NIVASA API running on http://localhost:${env.port}`);
  });
}

void start();
