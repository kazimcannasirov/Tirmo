import {BRAND_NAME} from './src/config/brand';
import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import { createApi } from './server/app';
import { backendConfig } from './server/firebaseRest';
loadEnv({ path: '.env.local', quiet: true });
loadEnv({ quiet: true });
const app = createApi(backendConfig());
const production = process.env.NODE_ENV === 'production';
if (production) {
  const dist = path.resolve('dist');
  app.use(compression({threshold:1024}));
  app.use('/assets',express.static(path.join(dist,'assets'),{maxAge:'1y',immutable:true,fallthrough:false}));
  app.use(express.static(dist, { index: false }));
  app.get('*', (_req,res) => {res.setHeader('Cache-Control','no-cache');res.sendFile(path.join(dist,'index.html'));});
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT ?? 3000);
app.listen(port,'0.0.0.0',() => { console.log(`${BRAND_NAME} ready on port ${port}`); });
