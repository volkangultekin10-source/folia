import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const LIVE_FEED_URL =
  'https://drive.usercontent.google.com/download?id=1oGcKkV9SKUIxQjCB1vja8LpIzQuah_DS&export=download';

function foliaReleaseMiddleware() {
  const handler = async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/latest')) return next();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(LIVE_FEED_URL, {
        signal: controller.signal,
        headers: { 'User-Agent': 'folia-website/1.0', 'Cache-Control': 'no-cache' }
      });
      clearTimeout(timer);
      if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
      const text = await upstream.text();
      JSON.parse(text);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.end(text);
    } catch (_) {
      const fallbackPath = path.resolve(process.cwd(), 'src/release-fallback.json');
      const fallback = fs.existsSync(fallbackPath)
        ? fs.readFileSync(fallbackPath, 'utf8')
        : '{}';
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(fallback);
    }
  };

  return {
    name: 'folia-release-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
}

export default defineConfig({
  plugins: [react(), foliaReleaseMiddleware()]
});
