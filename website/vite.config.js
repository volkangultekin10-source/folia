import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const LIVE_FEED_URL =
  'https://github.com/volkangultekin10-source/folia/releases/latest/download/latest.json';
const VALID_ASSETS = new Set(['setup', 'portable', 'extension']);

async function getReleaseManifestJson() {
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
    return text;
  } catch (_) {
    const fallbackPath = path.resolve(process.cwd(), 'src/release-fallback.json');
    return fs.existsSync(fallbackPath) ? fs.readFileSync(fallbackPath, 'utf8') : '{}';
  }
}

function foliaReleaseMiddleware() {
  const handler = async (req, res, next) => {
    if (!req.url) return next();

    if (req.url.startsWith('/api/latest')) {
      const jsonText = await getReleaseManifestJson();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      return res.end(jsonText);
    }

    if (req.url.startsWith('/api/download')) {
      const urlObj = new URL(req.url, 'http://localhost');
      const rawAsset = (urlObj.searchParams.get('asset') || 'setup').trim().toLowerCase();
      const assetKey = VALID_ASSETS.has(rawAsset) ? rawAsset : 'setup';
      const data = JSON.parse(await getReleaseManifestJson());
      const targetUrl = data?.[assetKey]?.url;
      if (typeof targetUrl === 'string' && targetUrl.startsWith('https://')) {
        res.statusCode = 302;
        res.setHeader('Location', targetUrl);
        return res.end();
      }
      res.statusCode = 404;
      return res.end('Asset not found');
    }

    return next();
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
