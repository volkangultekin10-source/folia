const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const EventEmitter = require('events');
const { URL } = require('url');
const { spawn } = require('child_process');

const DEFAULT_UPDATE_URL =
  'https://drive.usercontent.google.com/download?id=1oGcKkV9SKUIxQjCB1vja8LpIzQuah_DS&export=download';

function compareVersions(a, b) {
  const clean = (v) =>
    String(v || '0')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function normalizeAsset(raw, fallbackName) {
  if (!raw || typeof raw !== 'object' || !raw.url) return null;
  return {
    name: raw.name || fallbackName || 'FoliaSetup.exe',
    url: String(raw.url),
    size: typeof raw.size === 'number' ? raw.size : Number(raw.size) || 0,
    sha256: typeof raw.sha256 === 'string' && raw.sha256.trim() ? raw.sha256.trim().toLowerCase() : null
  };
}

function normalizeManifest(raw, fallbackUrl) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Geçersiz güncelleme bildirimi.');
  }

  // GitHub Releases API JSON support
  if (raw.tag_name && Array.isArray(raw.assets)) {
    const version = String(raw.tag_name).trim().replace(/^v/i, '');
    const exeAssets = raw.assets.filter((a) => a && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe'));
    const setupRaw = exeAssets.find((a) => /setup/i.test(a.name)) || exeAssets[0] || null;
    const portableRaw = exeAssets.find((a) => a !== setupRaw) || null;
    const extRaw = raw.assets.find((a) => a && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.zip')) || null;

    return {
      app: 'folia',
      version,
      publishedAt: raw.published_at || null,
      notes: typeof raw.body === 'string' ? raw.body.trim() : '',
      releasePageUrl: raw.html_url || fallbackUrl || null,
      setup: setupRaw
        ? {
            name: setupRaw.name,
            url: setupRaw.browser_download_url,
            size: Number(setupRaw.size) || 0,
            sha256: null
          }
        : null,
      portable: portableRaw
        ? {
            name: portableRaw.name,
            url: portableRaw.browser_download_url,
            size: Number(portableRaw.size) || 0,
            sha256: null
          }
        : null,
      extension: extRaw
        ? {
            name: extRaw.name,
            url: extRaw.browser_download_url,
            size: Number(extRaw.size) || 0,
            sha256: null
          }
        : null
    };
  }

  // folia JSON manifest
  const version = String(raw.version || '').trim().replace(/^v/i, '');
  if (!version) {
    throw new Error('Güncelleme bildiriminde sürüm bilgisi bulunamadı.');
  }

  return {
    app: raw.app || 'folia',
    version,
    publishedAt: raw.publishedAt || null,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    releasePageUrl: raw.releasePageUrl || fallbackUrl || null,
    setup: normalizeAsset(raw.setup, `Folia Setup ${version}.exe`),
    portable: normalizeAsset(raw.portable, `Folia ${version}.exe`),
    extension: normalizeAsset(raw.extension, `folia-tarayici-eklentisi-v${version}.zip`)
  };
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractDriveConfirmUrl(html, baseUrl) {
  const formMatch =
    html.match(/<form[^>]*id=["']download-form["'][^>]*>[\s\S]*?<\/form>/i) ||
    html.match(/<form[^>]*action=["'][^"']*download[^"']*["'][^>]*>[\s\S]*?<\/form>/i) ||
    html.match(/<form[^>]*>[\s\S]*?<\/form>/i);

  if (!formMatch) return null;
  const formHtml = formMatch[0];
  const actionMatch = formHtml.match(/\baction=["']([^"']*)["']/i);
  const rawAction = actionMatch ? decodeHtmlEntities(actionMatch[1]) : baseUrl;
  const target = new URL(rawAction || baseUrl, baseUrl);

  const inputRegex = /<input\b[^>]*>/gi;
  let m;
  while ((m = inputRegex.exec(formHtml)) !== null) {
    const tag = m[0];
    const nameMatch = tag.match(/\bname=["']([^"']+)["']/i);
    if (!nameMatch) continue;
    const valMatch = tag.match(/\bvalue=["']([^"']*)["']/i);
    target.searchParams.set(
      decodeHtmlEntities(nameMatch[1]),
      valMatch ? decodeHtmlEntities(valMatch[1]) : ''
    );
  }

  return target.toString();
}

function mergeCookies(cookieJar, setCookieHeaders) {
  if (!Array.isArray(setCookieHeaders)) return;
  for (const raw of setCookieHeaders) {
    const part = String(raw || '').split(';')[0];
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      cookieJar.set(part.slice(0, eqIdx).trim(), part.slice(eqIdx + 1).trim());
    }
  }
}

function cookieHeader(cookieJar) {
  if (!cookieJar || cookieJar.size === 0) return '';
  return Array.from(cookieJar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function requestWithRedirects(urlStr, opts = {}, redirectLeft = 8, cookieJar = new Map()) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (_) {
      return reject(new Error('Geçersiz güncelleme bağlantısı.'));
    }

    const client = parsed.protocol === 'http:' ? http : https;
    const headers = {
      'User-Agent': opts.userAgent || 'folia/3.0.0',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      Accept: opts.accept || '*/*'
    };
    const ck = cookieHeader(cookieJar);
    if (ck) headers.Cookie = ck;

    const req = client.request(
      parsed,
      {
        method: 'GET',
        headers,
        timeout: opts.timeoutMs || 15000
      },
      (res) => {
        mergeCookies(cookieJar, res.headers['set-cookie']);

        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          if (redirectLeft <= 0) {
            return reject(new Error('Çok fazla yönlendirme (redirect).'));
          }
          const nextUrl = new URL(res.headers.location, parsed).toString();
          return requestWithRedirects(nextUrl, opts, redirectLeft - 1, cookieJar).then(resolve, reject);
        }

        resolve({ res, req, finalUrl: parsed.toString(), cookieJar });
      }
    );

    if (typeof opts.onRequest === 'function') {
      opts.onRequest(req);
    }

    req.on('timeout', () => {
      req.destroy(new Error('Bağlantı zaman aşımına uğradı.'));
    });
    req.on('error', reject);
    req.end();
  });
}

function readResponseText(res, maxBytes = 512 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    res.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        res.destroy();
        return reject(new Error('Yanıt beklenenden büyük.'));
      }
      chunks.push(chunk);
    });
    res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    res.on('error', reject);
  });
}

class AppUpdater extends EventEmitter {
  constructor({ store, currentVersion }) {
    super();
    this.store = store;
    this.currentVersion = String(currentVersion || '3.0.0').replace(/^v/i, '');
    this.activeReq = null;
    this.activeStream = null;
    this.cancelled = false;
    this.checking = false;

    const settings = store ? store.getSettings() : {};
    this.state = {
      status: 'idle',
      currentVersion: this.currentVersion,
      latestVersion: null,
      publishedAt: null,
      notes: '',
      releasePageUrl: null,
      asset: null,
      downloadedPath: null,
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      speedBytesPerSec: 0,
      error: null,
      lastCheckedAt: settings.lastAppUpdateCheck || 0,
      feedUrl: (settings.updateFeedUrl || '').trim() || DEFAULT_UPDATE_URL,
      defaultFeedUrl: DEFAULT_UPDATE_URL
    };
  }

  getState() {
    return { ...this.state };
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    this.emit('state', { ...this.state });
  }

  async checkForUpdates({ silent = false, feedUrl } = {}) {
    if (this.state.status === 'downloading' || this.state.status === 'verifying') {
      return this.getState();
    }
    if (this.checking) {
      return this.getState();
    }

    const settings = this.store ? this.store.getSettings() : {};
    const activeFeedUrl =
      (typeof feedUrl === 'string' && feedUrl.trim()) ||
      (settings.updateFeedUrl || '').trim() ||
      DEFAULT_UPDATE_URL;

    this.checking = true;
    const prevStatus = this.state.status;
    if (!silent) {
      this.setState({
        status: 'checking',
        error: null,
        feedUrl: activeFeedUrl
      });
    } else {
      this.setState({ feedUrl: activeFeedUrl });
    }

    try {
      const { res } = await requestWithRedirects(activeFeedUrl, {
        userAgent: `folia/${this.currentVersion}`,
        accept: 'application/json, text/plain, */*',
        timeoutMs: 15000
      });

      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        throw new Error(`Sunucu yanıtı: HTTP ${res.statusCode || '?'}`);
      }

      const body = await readResponseText(res, 1024 * 1024);
      let raw;
      try {
        raw = JSON.parse(body);
      } catch (_) {
        throw new Error('Güncelleme verisi JSON formatında değil.');
      }

      const manifest = normalizeManifest(raw, activeFeedUrl);
      const checkedAt = Date.now();
      if (this.store) {
        this.store.updateSettings({ lastAppUpdateCheck: checkedAt });
      }

      const asset = manifest.setup || manifest.portable || null;
      const isNewer = compareVersions(manifest.version, this.currentVersion) > 0;

      if (isNewer) {
        const sameVersionReady =
          this.state.status === 'ready' &&
          this.state.latestVersion === manifest.version &&
          this.state.downloadedPath &&
          fs.existsSync(this.state.downloadedPath);

        if (sameVersionReady) {
          this.setState({
            lastCheckedAt: checkedAt,
            publishedAt: manifest.publishedAt,
            notes: manifest.notes || '',
            releasePageUrl: manifest.releasePageUrl || this.state.releasePageUrl,
            asset: asset || this.state.asset,
            error: null
          });
        } else {
          this.setState({
            status: 'available',
            latestVersion: manifest.version,
            publishedAt: manifest.publishedAt,
            notes: manifest.notes || '',
            releasePageUrl: manifest.releasePageUrl,
            asset,
            downloadedPath: null,
            downloadedBytes: 0,
            totalBytes: asset?.size || 0,
            percent: 0,
            speedBytesPerSec: 0,
            error: null,
            lastCheckedAt: checkedAt
          });
        }
      } else {
        this.setState({
          status: 'up-to-date',
          latestVersion: manifest.version,
          publishedAt: manifest.publishedAt,
          notes: manifest.notes || '',
          releasePageUrl: manifest.releasePageUrl,
          asset,
          downloadedBytes: 0,
          totalBytes: 0,
          percent: 0,
          speedBytesPerSec: 0,
          error: null,
          lastCheckedAt: checkedAt
        });
      }

      return this.getState();
    } catch (err) {
      if (silent && prevStatus === 'idle') {
        this.setState({ status: 'idle', error: null });
      } else {
        this.setState({
          status: 'error',
          error: err.message || 'Güncelleme denetlenemedi.'
        });
      }
      return this.getState();
    } finally {
      this.checking = false;
    }
  }

  async downloadUpdate() {
    const asset = this.state.asset;
    if (!asset || !asset.url) {
      this.setState({
        status: 'error',
        error: 'İndirilebilir kurulum dosyası bağlantısı bulunamadı.'
      });
      return this.getState();
    }

    if (this.state.status === 'downloading' || this.state.status === 'verifying') {
      return this.getState();
    }

    const updateDir = path.join(os.tmpdir(), 'folia-updates');
    fs.mkdirSync(updateDir, { recursive: true });
    const safeName = path.basename(asset.name || `Folia Setup ${this.state.latestVersion || 'new'}.exe`).replace(
      /[<>:"/\\|?*]/g,
      '_'
    );
    const finalPath = path.join(updateDir, safeName);
    const partPath = `${finalPath}.part`;

    try {
      if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
    } catch (_) {
      // ignore stale part cleanup error
    }

    this.cancelled = false;
    this.setState({
      status: 'downloading',
      downloadedPath: null,
      downloadedBytes: 0,
      totalBytes: asset.size || 0,
      percent: 0,
      speedBytesPerSec: 0,
      error: null
    });

    try {
      let currentUrl = asset.url;
      let responseObj = null;
      const cookieJar = new Map();

      for (let htmlHop = 0; htmlHop <= 2; htmlHop += 1) {
        const result = await requestWithRedirects(
          currentUrl,
          {
            userAgent: `folia/${this.currentVersion}`,
            accept: '*/*',
            timeoutMs: 60000,
            onRequest: (req) => {
              this.activeReq = req;
            }
          },
          8,
          cookieJar
        );

        const contentType = String(result.res.headers['content-type'] || '').toLowerCase();
        if (contentType.includes('text/html')) {
          const html = await readResponseText(result.res, 512 * 1024);
          if (htmlHop >= 2) {
            throw new Error(
              'Google Drive indirme onayı alınamadı. Lütfen "Tarayıcıda Aç" seçeneğiyle indirin.'
            );
          }
          const confirmUrl = extractDriveConfirmUrl(html, result.finalUrl);
          if (!confirmUrl) {
            throw new Error(
              'İndirme bağlantısı beklenmeyen bir web sayfası döndürdü. "Tarayıcıda Aç" ile deneyin.'
            );
          }
          currentUrl = confirmUrl;
          continue;
        }

        responseObj = result;
        break;
      }

      if (!responseObj || !responseObj.res) {
        throw new Error('İndirme akışı başlatılamadı.');
      }

      const { res } = responseObj;
      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        throw new Error(`İndirme başarısız (HTTP ${res.statusCode || '?'})`);
      }

      const headerLen = parseInt(res.headers['content-length'] || '0', 10) || 0;
      const totalBytes = headerLen > 0 ? headerLen : asset.size || 0;
      if (totalBytes > 0) {
        this.setState({ totalBytes });
      }

      const hash = crypto.createHash('sha256');
      const fileStream = fs.createWriteStream(partPath);
      this.activeStream = fileStream;

      let downloadedBytes = 0;
      let headerBytes = Buffer.alloc(0);
      let lastEmitAt = Date.now();
      let lastEmitBytes = 0;

      await new Promise((resolve, reject) => {
        let settled = false;
        const fail = (err) => {
          if (settled) return;
          settled = true;
          try {
            res.destroy();
          } catch (_) {}
          try {
            fileStream.destroy();
          } catch (_) {}
          reject(err);
        };

        res.on('data', (chunk) => {
          if (this.cancelled) {
            return fail(new Error('CANCELLED'));
          }

          downloadedBytes += chunk.length;
          hash.update(chunk);

          if (headerBytes.length < 2) {
            const need = 2 - headerBytes.length;
            headerBytes = Buffer.concat([headerBytes, chunk.subarray(0, need)]);
          }

          const canContinue = fileStream.write(chunk);
          if (!canContinue) {
            res.pause();
            fileStream.once('drain', () => res.resume());
          }

          const now = Date.now();
          if (now - lastEmitAt >= 250) {
            const dt = (now - lastEmitAt) / 1000;
            const speed = dt > 0 ? Math.round((downloadedBytes - lastEmitBytes) / dt) : 0;
            const percent =
              totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
            lastEmitAt = now;
            lastEmitBytes = downloadedBytes;
            this.setState({
              downloadedBytes,
              totalBytes,
              percent,
              speedBytesPerSec: speed
            });
          }
        });

        res.on('end', () => {
          fileStream.end(() => {
            if (settled) return;
            settled = true;
            resolve();
          });
        });

        res.on('error', fail);
        fileStream.on('error', fail);
      });

      this.activeReq = null;
      this.activeStream = null;

      if (this.cancelled) {
        try {
          if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
        } catch (_) {}
        this.setState({
          status: 'available',
          downloadedBytes: 0,
          percent: 0,
          speedBytesPerSec: 0,
          error: null
        });
        return this.getState();
      }

      this.setState({
        status: 'verifying',
        downloadedBytes,
        totalBytes: totalBytes || downloadedBytes,
        percent: 100,
        speedBytesPerSec: 0
      });

      if (safeName.toLowerCase().endsWith('.exe')) {
        if (headerBytes.length < 2 || headerBytes[0] !== 0x4d || headerBytes[1] !== 0x5a) {
          throw new Error('İndirilen dosya geçerli bir Windows kurulum (.exe) dosyası değil.');
        }
      }

      const actualSha = hash.digest('hex').toLowerCase();
      if (asset.sha256 && actualSha !== asset.sha256.toLowerCase()) {
        throw new Error('SHA-256 doğrulaması başarısız. Dosya bozuk veya eksik inmiş olabilir.');
      }

      if (fs.existsSync(finalPath)) {
        fs.unlinkSync(finalPath);
      }
      fs.renameSync(partPath, finalPath);

      this.setState({
        status: 'ready',
        downloadedPath: finalPath,
        downloadedBytes,
        totalBytes: totalBytes || downloadedBytes,
        percent: 100,
        speedBytesPerSec: 0,
        error: null
      });
      return this.getState();
    } catch (err) {
      this.activeReq = null;
      this.activeStream = null;
      try {
        if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
      } catch (_) {}

      if (this.cancelled || err.message === 'CANCELLED') {
        this.cancelled = false;
        this.setState({
          status: 'available',
          downloadedBytes: 0,
          percent: 0,
          speedBytesPerSec: 0,
          error: null
        });
      } else {
        this.setState({
          status: 'error',
          speedBytesPerSec: 0,
          error: err.message || 'Güncelleme indirilemedi.'
        });
      }
      return this.getState();
    }
  }

  cancelDownload() {
    if (this.state.status !== 'downloading') return this.getState();
    this.cancelled = true;
    try {
      if (this.activeReq) this.activeReq.destroy(new Error('CANCELLED'));
    } catch (_) {}
    try {
      if (this.activeStream) this.activeStream.destroy();
    } catch (_) {}
    this.setState({
      status: 'available',
      downloadedBytes: 0,
      percent: 0,
      speedBytesPerSec: 0,
      error: null
    });
    return this.getState();
  }

  installUpdate({ onBeforeQuit } = {}) {
    const filePath = this.state.downloadedPath;
    if (!filePath || !fs.existsSync(filePath)) {
      this.setState({
        status: 'error',
        error: 'İndirilen kurulum dosyası bulunamadı.'
      });
      return { ok: false, error: 'İndirilen kurulum dosyası bulunamadı.' };
    }

    const child = spawn(filePath, [], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();

    if (typeof onBeforeQuit === 'function') {
      setTimeout(() => {
        onBeforeQuit();
      }, 300);
    }

    return { ok: true, path: filePath };
  }
}

module.exports = {
  AppUpdater,
  DEFAULT_UPDATE_URL,
  compareVersions,
  normalizeManifest
};
