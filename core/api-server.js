const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { getToolsStatus, updateYtDlp, ROOT_DIR } = require('./tools');
const { version: APP_VERSION } = require('../package.json');

const HOST = '127.0.0.1';
const DEFAULT_PORT = Number(process.env.HIZLI_INDIR_PORT) || 47821;
const PUBLIC_DIR = path.join(ROOT_DIR, 'server', 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString('utf8');
      if (raw.length > 1024 * 128) {
        reject(new Error('İstek gövdesi çok büyük.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error('Geçersiz JSON verisi.'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const fullPath = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bulunamadı');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
}

function createApiServer({ manager, store, onFocusApp, desktopApp = false, port = DEFAULT_PORT }) {
  const sseClients = new Set();
  const state = {
    listening: false,
    port,
    host: HOST,
    error: null,
    extensionSeenAt: null
  };

  function broadcast(eventName, data) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch (_) {
        sseClients.delete(res);
      }
    }
  }

  const onDownload = (item) => broadcast('download', item);
  const onRemoved = (info) => broadcast('removed', info);
  const onCleared = () => broadcast('cleared', {});
  const onSettings = (settings) => broadcast('settings', settings);

  manager.on('download', onDownload);
  manager.on('removed', onRemoved);
  manager.on('cleared', onCleared);
  store.on('settings', onSettings);

  const pingInterval = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': ping\n\n');
      } catch (_) {
        sseClients.delete(res);
      }
    }
  }, 20000);

  const server = http.createServer(async (req, res) => {
    setCorsHeaders(res);

    const origin = req.headers.origin || '';
    if (origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://')) {
      state.extensionSeenAt = Date.now();
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url, `http://${HOST}:${port}`);
    const pathname = parsedUrl.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        const tools = await getToolsStatus();
        return sendJson(res, 200, {
          ok: true,
          app: 'folia',
          version: APP_VERSION,
          desktopApp,
          port,
          activeCount: manager.getActiveCount(),
          extensionSeenAt: state.extensionSeenAt,
          settings: store.getSettings(),
          tools
        });
      }

      if (req.method === 'POST' && pathname === '/api/focus') {
        const body = await readJsonBody(req);
        if (typeof onFocusApp === 'function') {
          onFocusApp(body && body.tab ? body.tab : 'downloader');
        }
        return sendJson(res, 200, { ok: true, focused: desktopApp });
      }

      if (req.method === 'GET' && pathname === '/api/downloads') {
        return sendJson(res, 200, {
          downloads: manager.getDownloads(),
          settings: store.getSettings()
        });
      }

      if (req.method === 'POST' && pathname === '/api/download') {
        const body = await readJsonBody(req);
        const item = manager.enqueue(body);
        return sendJson(res, 201, { ok: true, download: item });
      }

      if (req.method === 'DELETE' && pathname === '/api/downloads') {
        manager.clearFinished();
        return sendJson(res, 200, { ok: true });
      }

      const retryMatch = pathname.match(/^\/api\/downloads\/([a-zA-Z0-9-]+)\/retry$/);
      if (req.method === 'POST' && retryMatch) {
        const item = manager.retry(retryMatch[1]);
        return sendJson(res, item ? 200 : 404, { ok: Boolean(item), download: item });
      }

      const itemMatch = pathname.match(/^\/api\/downloads\/([a-zA-Z0-9-]+)$/);
      if (req.method === 'DELETE' && itemMatch) {
        const ok = manager.cancelOrRemove(itemMatch[1]);
        return sendJson(res, ok ? 200 : 404, { ok });
      }

      const openMatch = pathname.match(/^\/api\/downloads\/([a-zA-Z0-9-]+)\/open$/);
      if (req.method === 'POST' && openMatch) {
        const result = manager.openInFolder(openMatch[1]);
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (req.method === 'POST' && pathname === '/api/open-folder') {
        const body = await readJsonBody(req).catch(() => ({}));
        const result = manager.openInFolder(null, body && body.kind ? body.kind : 'video');
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (req.method === 'GET' && pathname === '/api/settings') {
        return sendJson(res, 200, { settings: store.getSettings() });
      }

      if (req.method === 'POST' && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        const updated = store.updateSettings(body);
        return sendJson(res, 200, { ok: true, settings: updated });
      }

      if (req.method === 'POST' && pathname === '/api/update-ytdlp') {
        const output = await updateYtDlp();
        store.updateSettings({ lastYtDlpCheck: Date.now() });
        const tools = await getToolsStatus();
        return sendJson(res, 200, { ok: true, output, tools });
      }

      if (req.method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*'
        });
        res.write(
          `event: init\ndata: ${JSON.stringify({
            downloads: manager.getDownloads(),
            settings: store.getSettings()
          })}\n\n`
        );
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (req.method === 'GET') {
        return serveStatic(pathname, res);
      }

      sendJson(res, 404, { ok: false, error: 'Bilinmeyen uç nokta.' });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message || 'Bir hata oluştu.' });
    }
  });

  function start() {
    return new Promise((resolve) => {
      server.once('error', (err) => {
        state.listening = false;
        state.error =
          err.code === 'EADDRINUSE'
            ? `Port ${port} başka bir işlem tarafından kullanılıyor.`
            : err.message;
        resolve({ ...state });
      });

      server.listen(port, HOST, () => {
        state.listening = true;
        state.error = null;
        resolve({ ...state });
      });
    });
  }

  function stop() {
    clearInterval(pingInterval);
    manager.off('download', onDownload);
    manager.off('removed', onRemoved);
    manager.off('cleared', onCleared);
    store.off('settings', onSettings);
    for (const res of sseClients) {
      try {
        res.end();
      } catch (_) {
        // ignore
      }
    }
    sseClients.clear();
    return new Promise((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
    });
  }

  function getStatus() {
    return { ...state };
  }

  return { start, stop, getStatus };
}

module.exports = {
  createApiServer,
  HOST,
  DEFAULT_PORT
};
