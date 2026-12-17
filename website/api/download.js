import fs from 'node:fs';

const LIVE_FEED_URL =
  'https://github.com/volkangultekin10-source/folia/releases/latest/download/latest.json';
const VALID_ASSETS = new Set(['setup', 'portable', 'extension']);

async function loadReleaseManifest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(LIVE_FEED_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'folia-website/1.0',
        'Cache-Control': 'no-cache'
      }
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const data = await upstream.json();
      if (data && typeof data === 'object' && data.setup?.url) {
        return data;
      }
    }
  } catch (_) {
    clearTimeout(timer);
  }

  const fallbackRaw = fs.readFileSync(new URL('../src/release-fallback.json', import.meta.url), 'utf8');
  return JSON.parse(fallbackRaw);
}

export default async function handler(req, res) {
  try {
    const rawAsset = String(req.query?.asset || 'setup').trim().toLowerCase();
    const assetKey = VALID_ASSETS.has(rawAsset) ? rawAsset : 'setup';
    const data = await loadReleaseManifest();
    const targetUrl = data?.[assetKey]?.url;

    if (typeof targetUrl !== 'string' || !targetUrl.startsWith('https://')) {
      return res.status(404).json({ ok: false, error: 'Requested release asset URL not found.' });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
    if (typeof res.redirect === 'function') {
      return res.redirect(302, targetUrl);
    }
    res.statusCode = 302;
    res.setHeader('Location', targetUrl);
    return res.end();
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Download redirect error' });
  }
}
