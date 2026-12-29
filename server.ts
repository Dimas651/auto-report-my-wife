import dotenv from 'dotenv';
dotenv.config();

import express, {type Request, type Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import fs from 'fs';
import {
  handleExpandBackground,
  handleExtractParameters,
  handleGenerateConclusion,
  handlePolishResult,
} from './server/aiHandlers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({limit: '25mb'}));

app.post('/api/ai/expand-background', async (req: Request, res: Response) => {
  const result = await handleExpandBackground(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/polish-result', async (req: Request, res: Response) => {
  const result = await handlePolishResult(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/generate-conclusion', async (req: Request, res: Response) => {
  const result = await handleGenerateConclusion(req.body);
  res.status(result.status).json(result.body);
});

app.post('/api/ai/extract-parameters', async (req: Request, res: Response) => {
  const result = await handleExtractParameters(req.body);
  res.status(result.status).json(result.body);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Trial Report Builder server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
