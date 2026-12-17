const LIVE_FEED_URL =
  'https://github.com/volkangultekin10-source/folia/releases/latest/download/latest.json';

export default async function handler(req, res) {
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

    if (!upstream.ok) {
      return res.status(502).json({ ok: false, error: `Upstream HTTP ${upstream.status}` });
    }

    const data = await upstream.json();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(data);
  } catch (err) {
    clearTimeout(timer);
    return res.status(504).json({ ok: false, error: err?.message || 'Feed timeout' });
  }
}
