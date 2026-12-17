const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const { spawn, execFile } = require('child_process');
const { getToolPaths } = require('./tools');
const { VALID_FORMATS, PHOTO_FORMATS, VALID_QUALITIES, VALID_BROWSERS } = require('./store');

const AUDIO_FORMATS = new Set(['mp3', 'm4a', 'wav', 'flac']);
const IMAGE_URL_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp']);

function isLikelyImageUrl(urlStr) {
  try {
    const u = new URL(String(urlStr || '').trim());
    const ext = path.extname(u.pathname || '').toLowerCase();
    if (IMAGE_URL_EXTS.has(ext)) return true;
    const hostPath = `${u.hostname}${u.pathname}`.toLowerCase();
    if (
      hostPath.includes('pbs.twimg.com/media/') ||
      hostPath.includes('images.unsplash.com/') ||
      hostPath.includes('i.imgur.com/') ||
      hostPath.includes('i.redd.it/') ||
      hostPath.includes('cdn.discordapp.com/attachments/')
    ) {
      return true;
    }
  } catch (_) {
    return false;
  }
  return false;
}

function upgradeTwitterImageUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.hostname.toLowerCase() === 'pbs.twimg.com' && u.pathname.includes('/media/')) {
      u.searchParams.set('name', 'orig');
      return u.toString();
    }
  } catch (_) {
    // ignore invalid URL
  }
  return urlStr;
}

function detectImageFormat(buffer, contentType = '', urlStr = '') {
  if (Buffer.isBuffer(buffer) && buffer.length >= 12) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return 'png';
    }
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'webp';
    }
    if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') return 'gif';
    if (buffer[0] === 0x42 && buffer[1] === 0x4d) return 'bmp';
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
      const brand = buffer.subarray(8, 12).toString('ascii');
      if (brand === 'avif' || brand === 'avis') return 'avif';
    }
  }

  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return 'jpg';
  if (ct.includes('image/png')) return 'png';
  if (ct.includes('image/webp')) return 'webp';
  if (ct.includes('image/gif')) return 'gif';
  if (ct.includes('image/avif')) return 'avif';
  if (ct.includes('image/bmp')) return 'bmp';

  try {
    const ext = path.extname(new URL(urlStr).pathname || '').replace('.', '').toLowerCase();
    if (ext === 'jpeg') return 'jpg';
    if (['jpg', 'png', 'webp', 'gif', 'avif', 'bmp'].includes(ext)) return ext;
  } catch (_) {}

  return null;
}

function extractImageUrlFromHtml(html, baseUrl) {
  const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) || [];
  const attrsOf = (tag) => {
    const map = {};
    const re = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(tag)) !== null) {
      map[m[1].toLowerCase()] = (m[2] ?? m[3] ?? '').replace(/&amp;/g, '&').trim();
    }
    return map;
  };

  const candidates = [];
  for (const tag of tags) {
    const a = attrsOf(tag);
    const prop = (a.property || a.name || '').toLowerCase();
    if ((prop === 'og:image:secure_url' || prop === 'og:image' || prop === 'twitter:image') && a.content) {
      candidates.push(a.content);
    }
    if ((a.rel || '').toLowerCase() === 'image_src' && a.href) {
      candidates.push(a.href);
    }
  }

  for (const raw of candidates) {
    try {
      const resolved = new URL(raw, baseUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch (_) {}
  }
  return null;
}

function resolvePhotoDestinationDir(settings) {
  const fallbackDir = path.join(os.homedir(), 'Pictures', 'Folia');
  const rawPhoto =
    settings && typeof settings.photoDir === 'string' && settings.photoDir.trim()
      ? path.resolve(settings.photoDir.trim())
      : fallbackDir;
  const rawVideo =
    settings && typeof settings.downloadDir === 'string' && settings.downloadDir.trim()
      ? path.resolve(settings.downloadDir.trim())
      : '';

  if (rawVideo && rawPhoto.toLowerCase() === rawVideo.toLowerCase()) {
    return path.join(rawPhoto, 'Fotograflar');
  }
  return rawPhoto;
}

function buildSafePhotoPath(dir, title, urlStr, ext) {
  fs.mkdirSync(dir, { recursive: true });
  let base = '';
  if (typeof title === 'string' && title.trim()) {
    base = title.trim();
  } else {
    try {
      const p = new URL(urlStr).pathname || '';
      base = path.basename(p, path.extname(p));
    } catch (_) {}
  }

  let clean = (base || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
    .replace(/[. ]+$/, '');

  if (!clean) clean = `folia-photo-${Date.now()}`;
  const cleanExt = String(ext || 'jpg').replace(/^\./, '').toLowerCase();

  let candidate = path.join(dir, `${clean}.${cleanExt}`);
  let n = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${clean} (${n}).${cleanExt}`);
    n += 1;
  }
  return candidate;
}

function decodeYtDlpJson(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'NA' || trimmed === 'null') return '';
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === 'string' ? parsed : String(parsed);
    } catch (_) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function classifyDownloadError(rawError) {
  const raw = String(rawError || '').trim();
  const lower = raw.toLowerCase();

  if (
    lower.includes('confirm you’re not a bot') ||
    lower.includes("confirm you're not a bot") ||
    lower.includes('sign in to confirm') ||
    lower.includes('cookies-from-browser')
  ) {
    return {
      code: 'BOT_CHECK',
      raw,
      messageTr: 'YouTube bot doğrulaması istiyor.',
      messageEn: 'YouTube requested bot verification.',
      hintTr: 'Ayarlar → Tarayıcı Çerezleri bölümünden kullandığınız tarayıcıyı (Opera / Opera GX / Brave) seçin.',
      hintEn: 'Select your browser (Opera / Opera GX / Brave) in Settings → Browser Cookies.',
      suggestedAction: 'cookies'
    };
  }

  if (lower.includes('http error 403') || lower.includes('unable to extract') || lower.includes('nsig')) {
    return {
      code: 'EXTRACTOR_OUTDATED',
      raw,
      messageTr: 'Site yapısı değişmiş olabilir veya erişim reddedildi (403).',
      messageEn: 'Site extraction failed or access was denied (403).',
      hintTr: 'yt-dlp sürümünü güncelleyip tekrar deneyin.',
      hintEn: 'Update yt-dlp and try again.',
      suggestedAction: 'update'
    };
  }

  if (lower.includes('private video') || lower.includes('video unavailable') || lower.includes('removed')) {
    return {
      code: 'UNAVAILABLE',
      raw,
      messageTr: 'Video gizli, silinmiş veya bölgenizde kullanılamıyor.',
      messageEn: 'Video is private, removed, or unavailable in your region.',
      hintTr: 'Tarayıcıda videoyu izleyebiliyorsanız çerez desteğini açmayı deneyin.',
      hintEn: 'If you can watch it in your browser, try enabling browser cookies.',
      suggestedAction: 'cookies'
    };
  }

  if (lower.includes('unsupported url')) {
    return {
      code: 'UNSUPPORTED_URL',
      raw,
      messageTr: 'Bu bağlantı desteklenen bir medya sayfası değil.',
      messageEn: 'This URL is not a supported media page.',
      hintTr: 'Doğrudan video veya gönderi bağlantısını yapıştırın.',
      hintEn: 'Paste a direct video or post link.',
      suggestedAction: null
    };
  }

  if (lower.includes('timed out') || lower.includes('getaddrinfo') || lower.includes('network') || lower.includes('connection')) {
    return {
      code: 'NETWORK_ERROR',
      raw,
      messageTr: 'Ağ bağlantısı kurulamadı veya zaman aşımına uğradı.',
      messageEn: 'Network connection failed or timed out.',
      hintTr: 'İnternet bağlantınızı kontrol edip tekrar deneyin.',
      hintEn: 'Check your internet connection and retry.',
      suggestedAction: 'retry'
    };
  }

  return {
    code: 'UNKNOWN',
    raw,
    messageTr: raw || 'İndirme başarısız oldu.',
    messageEn: raw || 'Download failed.',
    hintTr: 'yt-dlp güncellemesi yapıp tekrar deneyebilirsiniz.',
    hintEn: 'Try updating yt-dlp and retrying.',
    suggestedAction: 'retry'
  };
}

class DownloadManager extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.activeProcs = new Map(); // id -> ChildProcess
    this.activePhotoAborts = new Map(); // id -> AbortController
    this.cancelledIds = new Set();

    this.store.on('settings', () => {
      this.processQueue();
    });
  }

  getDownloads() {
    return this.store.getDownloads();
  }

  getActiveCount() {
    return this.getDownloads().filter(
      (i) => i.status === 'downloading' || i.status === 'queued'
    ).length;
  }

  emitItem(item) {
    item.updatedAt = Date.now();
    this.emit('download', item);
  }

  enqueue({ url, format, quality, title, subtitles = false, cookiesBrowser, kind, pageUrl }) {
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Geçerli bir video veya fotoğraf adresi (URL) gerekli.');
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url.trim());
    } catch (_) {
      throw new Error('URL biçimi geçersiz.');
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error('Yalnızca http:// veya https:// adresleri indirilebilir.');
    }

    const settings = this.store.getSettings();
    const cleanUrlStr = parsedUrl.toString();
    const isPhoto =
      kind === 'photo' ||
      PHOTO_FORMATS.has(format) ||
      (!format && isLikelyImageUrl(cleanUrlStr));

    const chosenFormat = isPhoto
      ? PHOTO_FORMATS.has(format)
        ? format
        : 'photo'
      : VALID_FORMATS.has(format)
      ? format
      : settings.defaultFormat;

    const itemKind = isPhoto
      ? 'photo'
      : AUDIO_FORMATS.has(chosenFormat)
      ? 'audio'
      : 'video';

    const chosenQuality = VALID_QUALITIES.has(String(quality))
      ? String(quality)
      : settings.defaultQuality;
    const chosenCookies = VALID_BROWSERS.has(cookiesBrowser) ? cookiesBrowser : null;

    let defaultTitle = parsedUrl.hostname + parsedUrl.pathname.slice(0, 40);
    if (isPhoto) {
      const urlBase = path.basename(parsedUrl.pathname || '');
      if (urlBase) defaultTitle = path.basename(urlBase, path.extname(urlBase));
    }

    const cleanTitle =
      typeof title === 'string' && title.trim()
        ? title.trim().replace(/\s*-\s*YouTube$/i, '')
        : defaultTitle;

    const item = {
      id: crypto.randomUUID(),
      kind: itemKind,
      url: cleanUrlStr,
      pageUrl: typeof pageUrl === 'string' && pageUrl.trim() ? pageUrl.trim() : null,
      title: cleanTitle,
      format: chosenFormat,
      quality: chosenQuality,
      subtitles: Boolean(subtitles),
      cookiesBrowser: chosenCookies,
      status: 'queued',
      percent: 0,
      speed: '',
      eta: '',
      stage: 'Sırada bekleniyor...',
      filepath: null,
      thumbnail: null,
      uploader: null,
      duration: 0,
      error: null,
      errorInfo: null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const list = this.getDownloads();
    list.unshift(item);
    this.store.saveDownloads(list);
    this.emitItem(item);
    this.processQueue();
    return item;
  }

  retry(id) {
    const item = this.getDownloads().find((i) => i.id === id);
    if (!item) return null;
    if (item.status === 'downloading' || item.status === 'queued') return item;

    item.status = 'queued';
    item.percent = 0;
    item.speed = '';
    item.eta = '';
    item.stage = 'Sırada bekleniyor...';
    item.error = null;
    item.errorInfo = null;

    this.store.saveDownloads();
    this.emitItem(item);
    this.processQueue();
    return item;
  }

  processQueue() {
    const settings = this.store.getSettings();
    while (this.activeProcs.size + this.activePhotoAborts.size < settings.maxConcurrent) {
      const next = [...this.getDownloads()].reverse().find((i) => i.status === 'queued');
      if (!next) break;
      this.startDownload(next);
    }
  }

  buildArgs(item, tools, settings) {
    const args = [
      '--no-playlist',
      '--no-simulate',
      '--newline',
      '--windows-filenames',
      '--encoding', 'utf-8',
      '--js-runtimes', 'node',
      '--progress',
      '--progress-template', 'download:PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(info.title)j',
      '--progress-template', 'postprocess:POST|%(progress.status)s|%(info.title)j',
      '--print', 'before_dl:META_TITLE:%(title)j',
      '--print', 'before_dl:META_THUMB:%(thumbnail)j',
      '--print', 'before_dl:META_UPLOADER:%(uploader)j',
      '--print', 'before_dl:META_DURATION:%(duration)s',
      '--print', 'after_move:FINAL_FILE:%(filepath)j',
      '-P', settings.downloadDir,
      '-o', '%(title).120B [%(id)s].%(ext)s'
    ];

    if (tools.ffmpegDir) {
      args.push('--ffmpeg-location', tools.ffmpegDir);
    }

    const browser = item.cookiesBrowser || settings.cookiesBrowser;
    if (browser && browser !== 'none') {
      if (browser === 'opera_gx') {
        const gxProfile = path.join(process.env.APPDATA || '', 'Opera Software', 'Opera GX Stable');
        args.push('--cookies-from-browser', `opera:${gxProfile}`);
      } else {
        args.push('--cookies-from-browser', browser);
      }
    }

    if (AUDIO_FORMATS.has(item.format)) {
      args.push(
        '-x',
        '--audio-format', item.format,
        '--audio-quality', '0',
        '--add-metadata'
      );
    } else {
      const ext = item.format || 'mp4';
      if (tools.ffmpeg) {
        if (item.quality === 'best') {
          args.push('-f', `bv*[ext=${ext}]+ba[ext=m4a]/bv*+ba/b`);
        } else {
          const h = item.quality;
          args.push(
            '-f',
            `bv*[height<=${h}][ext=${ext}]+ba[ext=m4a]/bv*[height<=${h}]+ba/b[height<=${h}]/b`
          );
        }
        args.push('--merge-output-format', ext, '--add-metadata');
      } else {
        if (item.quality === 'best') {
          args.push('-f', `b[ext=${ext}]/b`);
        } else {
          const h = item.quality;
          args.push('-f', `b[height<=${h}][ext=${ext}]/b[height<=${h}]/b`);
        }
      }

      if (item.subtitles) {
        args.push('--write-subs', '--write-auto-subs', '--sub-langs', 'tr,en', '--embed-subs');
      }
    }

    args.push('--', item.url);
    return args;
  }

  startDownload(item) {
    if (item.kind === 'photo' || PHOTO_FORMATS.has(item.format)) {
      this.startPhotoDownload(item);
      return;
    }

    const tools = getToolPaths();
    const settings = this.store.getSettings();

    if (!tools.ytdlp) {
      const errInfo = {
        code: 'MISSING_YTDLP',
        raw: 'yt-dlp.exe missing',
        messageTr: 'yt-dlp motoru bulunamadı.',
        messageEn: 'yt-dlp binary not found.',
        hintTr: 'bin/yt-dlp.exe dosyasını kontrol edin.',
        hintEn: 'Check bin/yt-dlp.exe.',
        suggestedAction: null
      };
      item.status = 'error';
      item.stage = 'Hata';
      item.error = errInfo.messageTr;
      item.errorInfo = errInfo;
      this.store.saveDownloads();
      this.emitItem(item);
      return;
    }

    if (AUDIO_FORMATS.has(item.format) && !tools.ffmpeg) {
      const errInfo = {
        code: 'MISSING_FFMPEG',
        raw: 'ffmpeg.exe missing',
        messageTr: `${item.format.toUpperCase()} dönüşümü için ffmpeg gerekli.`,
        messageEn: `ffmpeg is required for ${item.format.toUpperCase()} conversion.`,
        hintTr: 'bin/ffmpeg.exe dosyasını kontrol edin.',
        hintEn: 'Check bin/ffmpeg.exe.',
        suggestedAction: null
      };
      item.status = 'error';
      item.stage = 'Hata';
      item.error = errInfo.messageTr;
      item.errorInfo = errInfo;
      this.store.saveDownloads();
      this.emitItem(item);
      return;
    }

    try {
      fs.mkdirSync(settings.downloadDir, { recursive: true });
    } catch (err) {
      item.status = 'error';
      item.stage = 'Hata';
      item.error = `İndirme klasörü oluşturulamadı: ${err.message}`;
      this.store.saveDownloads();
      this.emitItem(item);
      return;
    }

    item.status = 'downloading';
    item.stage = 'Video bilgileri alınıyor...';
    item.percent = 0;
    this.emitItem(item);

    const args = this.buildArgs(item, tools, settings);
    const proc = spawn(tools.ytdlp, args, {
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1'
      }
    });

    this.activeProcs.set(item.id, proc);

    let stdoutBuf = '';
    let stderrLines = [];
    let lastEmitTime = 0;
    let sawCompleteStream = false;

    const handleLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line) return;

      if (line.startsWith('META_TITLE:')) {
        const t = decodeYtDlpJson(line.slice('META_TITLE:'.length));
        if (t) {
          item.title = t;
          item.stage = 'İndirme başlıyor...';
          this.emitItem(item);
        }
        return;
      }

      if (line.startsWith('META_THUMB:')) {
        const thumb = decodeYtDlpJson(line.slice('META_THUMB:'.length));
        if (thumb && /^https?:\/\//i.test(thumb)) {
          item.thumbnail = thumb;
          this.emitItem(item);
        }
        return;
      }

      if (line.startsWith('META_UPLOADER:')) {
        const up = decodeYtDlpJson(line.slice('META_UPLOADER:'.length));
        if (up) {
          item.uploader = up;
        }
        return;
      }

      if (line.startsWith('META_DURATION:')) {
        const dur = parseFloat(line.slice('META_DURATION:'.length).trim());
        if (!Number.isNaN(dur) && dur > 0) {
          item.duration = Math.round(dur);
        }
        return;
      }

      if (line.startsWith('FINAL_FILE:')) {
        const fp = decodeYtDlpJson(line.slice('FINAL_FILE:'.length));
        if (fp) {
          item.filepath = fp;
        }
        return;
      }

      if (line.startsWith('PROG|')) {
        const parts = line.split('|');
        const pctStr = (parts[1] || '').replace('%', '').trim();
        const speed = (parts[2] || '').trim();
        const eta = (parts[3] || '').trim();
        const title = decodeYtDlpJson(parts.slice(4).join('|'));

        const pct = parseFloat(pctStr);
        if (!Number.isNaN(pct)) {
          if (pct >= 99.5) sawCompleteStream = true;
          item.percent = Math.min(99, Math.max(0, Math.round(pct * 10) / 10));
        }
        item.speed = speed && speed !== 'NA' ? speed : '';
        item.eta = eta && eta !== 'NA' ? eta : '';
        if (title) item.title = title;
        item.stage =
          sawCompleteStream && item.percent < 95 ? 'Ses akışı indiriliyor...' : 'İndiriliyor...';

        const now = Date.now();
        if (now - lastEmitTime >= 220) {
          lastEmitTime = now;
          this.emitItem(item);
        }
        return;
      }

      if (line.startsWith('POST|')) {
        item.stage = AUDIO_FORMATS.has(item.format)
          ? `${item.format.toUpperCase()} dönüştürülüyor...`
          : 'Video ve ses birleştiriliyor...';
        item.percent = 99;
        item.speed = '';
        item.eta = '';
        this.emitItem(item);
      }
    };

    proc.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';
      for (const l of lines) handleLine(l);
    });

    proc.stderr.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) {
          stderrLines.push(trimmed);
          if (stderrLines.length > 30) stderrLines.shift();
        }
      }
    });

    proc.on('error', (err) => {
      this.activeProcs.delete(item.id);
      item.status = 'error';
      item.stage = 'Hata';
      item.errorInfo = classifyDownloadError(err.message);
      item.error = item.errorInfo.messageTr;
      this.store.saveDownloads();
      this.emitItem(item);
      this.processQueue();
    });

    proc.on('close', (code) => {
      if (stdoutBuf.trim()) handleLine(stdoutBuf);
      this.activeProcs.delete(item.id);

      if (this.cancelledIds.has(item.id)) {
        this.cancelledIds.delete(item.id);
        item.status = 'cancelled';
        item.stage = 'İptal edildi';
        item.speed = '';
        item.eta = '';
      } else if (code === 0) {
        item.status = 'completed';
        item.percent = 100;
        item.stage = 'Tamamlandı';
        item.speed = '';
        item.eta = '';
        item.error = null;
        item.errorInfo = null;

        if (item.filepath && fs.existsSync(item.filepath)) {
          try {
            const stat = fs.statSync(item.filepath);
            item.fileSize = stat.size;
            this.store.addLibraryItem({
              id: item.id,
              kind: 'download',
              title: item.title,
              sourceUrl: item.url,
              outputPath: item.filepath,
              format: item.format,
              outputSize: stat.size,
              createdAt: Date.now()
            });
          } catch (_) {
            // ignore stat error
          }
        }
      } else {
        item.status = 'error';
        item.stage = 'Hata';
        item.speed = '';
        item.eta = '';
        const errMsg =
          stderrLines.find((l) => l.startsWith('ERROR:')) ||
          stderrLines[stderrLines.length - 1] ||
          `İndirme başarısız (çıkış kodu ${code}).`;
        const cleanRaw = errMsg.replace(/^ERROR:\s*/, '');
        item.errorInfo = classifyDownloadError(cleanRaw);
        item.error = item.errorInfo.messageTr;
      }

      this.store.saveDownloads();
      this.emitItem(item);
      this.processQueue();
    });
  }

  async startPhotoDownload(item) {
    const controller = new AbortController();
    this.activePhotoAborts.set(item.id, controller);
    const timeoutId = setTimeout(() => controller.abort(new Error('İndirme zaman aşımına uğradı.')), 25000);

    item.status = 'downloading';
    item.percent = 5;
    item.speed = '';
    item.eta = '';
    item.stage = 'Fotoğraf indiriliyor...';
    item.error = null;
    item.errorInfo = null;
    this.emitItem(item);

    const fetchWithHeaders = async (targetUrl) => {
      let referer = item.pageUrl || '';
      if (!referer) {
        try {
          referer = new URL(targetUrl).origin + '/';
        } catch (_) {}
      }
      const headers = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
      };
      if (referer) headers.Referer = referer;
      return fetch(targetUrl, {
        headers,
        redirect: 'follow',
        signal: controller.signal
      });
    };

    try {
      const preferredUrl = upgradeTwitterImageUrl(item.url);
      let res = await fetchWithHeaders(preferredUrl);
      if (!res.ok && preferredUrl !== item.url) {
        res = await fetchWithHeaders(item.url);
      }

      if (!res.ok) {
        throw new Error(`Sunucu yanıtı: HTTP ${res.status}`);
      }

      let contentType = String(res.headers.get('content-type') || '').toLowerCase();
      let finalUrl = res.url || preferredUrl;

      if (contentType.includes('text/html')) {
        const html = (await res.text()).slice(0, 512 * 1024);
        const extracted = extractImageUrlFromHtml(html, finalUrl);
        if (!extracted) {
          throw new Error(
            'Bu sayfada doğrudan görsel bulunamadı. Tarayıcıda fotoğrafın üzerine sağ tıklayıp Folia ile indirmeyi deneyin.'
          );
        }
        const resolvedUrl = upgradeTwitterImageUrl(extracted);
        res = await fetchWithHeaders(resolvedUrl);
        if (!res.ok && resolvedUrl !== extracted) {
          res = await fetchWithHeaders(extracted);
        }
        if (!res.ok) {
          throw new Error(`Görsel bağlantısı alınamadı (HTTP ${res.status}).`);
        }
        contentType = String(res.headers.get('content-type') || '').toLowerCase();
        finalUrl = res.url || resolvedUrl;
      }

      const totalBytes = parseInt(res.headers.get('content-length') || '0', 10) || 0;
      const chunks = [];
      let received = 0;

      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(Buffer.from(value));
          received += value.length;
          if (received > 120 * 1024 * 1024) {
            throw new Error('Görsel dosyası çok büyük (120 MB sınırı).');
          }
          if (totalBytes > 0) {
            item.percent = Math.min(95, Math.round((received / totalBytes) * 100));
            this.emitItem(item);
          }
        }
      } else {
        const ab = await res.arrayBuffer();
        chunks.push(Buffer.from(ab));
      }

      const buffer = Buffer.concat(chunks);
      const detectedExt = detectImageFormat(buffer, contentType, finalUrl);
      if (!detectedExt) {
        throw new Error(
          'Bağlantı geçerli bir görsel dosyası döndürmedi. Fotoğrafın üzerine sağ tıklayıp Folia’ya gönderin.'
        );
      }

      const settings = this.store.getSettings();
      const targetDir = resolvePhotoDestinationDir(settings);
      const requested = PHOTO_FORMATS.has(item.format) ? item.format : 'photo';

      let savedExt = detectedExt;
      let outBuffer = buffer;

      if (requested !== 'photo' && requested !== detectedExt) {
        item.stage = `${requested.toUpperCase()} dönüştürülüyor...`;
        item.percent = 96;
        this.emitItem(item);

        const sharp = require('sharp');
        let pipe = sharp(buffer).rotate();
        if (requested === 'jpg') {
          pipe = pipe.flatten({ background: { r: 255, g: 255, b: 255 } }).jpeg({ quality: 92, mozjpeg: true });
        } else if (requested === 'png') {
          pipe = pipe.png({ compressionLevel: 9 });
        } else if (requested === 'webp') {
          pipe = pipe.webp({ quality: 90, effort: 5 });
        }
        outBuffer = await pipe.toBuffer();
        savedExt = requested;
      }

      const outputPath = buildSafePhotoPath(targetDir, item.title, finalUrl, savedExt);
      fs.writeFileSync(outputPath, outBuffer);

      const stat = fs.statSync(outputPath);
      item.filepath = outputPath;
      item.fileSize = stat.size;
      item.format = savedExt;
      item.status = 'completed';
      item.percent = 100;
      item.stage = 'Tamamlandı';
      item.error = null;
      item.errorInfo = null;

      this.store.addLibraryItem({
        id: item.id,
        kind: 'photo',
        title: item.title,
        sourceUrl: item.url,
        outputPath,
        format: savedExt,
        outputSize: stat.size,
        createdAt: Date.now()
      });
    } catch (err) {
      if (this.cancelledIds.has(item.id) || controller.signal.reason === 'CANCELLED') {
        this.cancelledIds.delete(item.id);
        item.status = 'cancelled';
        item.stage = 'İptal edildi';
      } else {
        item.status = 'error';
        item.stage = 'Hata';
        const msg = err?.message || 'Fotoğraf indirilemedi.';
        item.errorInfo = {
          code: 'PHOTO_ERROR',
          raw: msg,
          messageTr: msg,
          messageEn: msg,
          hintTr: 'Tarayıcıda fotoğrafın üzerine sağ tıklayıp Folia ile indirmeyi deneyin.',
          hintEn: 'Try right-clicking directly on the photo in your browser.',
          suggestedAction: 'retry'
        };
        item.error = msg;
      }
    } finally {
      clearTimeout(timeoutId);
      this.activePhotoAborts.delete(item.id);
      this.store.saveDownloads();
      this.emitItem(item);
      this.processQueue();
    }
  }

  cancelOrRemove(id) {
    const list = this.getDownloads();
    const idx = list.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    const item = list[idx];

    if (item.status === 'downloading') {
      this.cancelledIds.add(id);
      const photoAbort = this.activePhotoAborts.get(id);
      if (photoAbort) {
        photoAbort.abort('CANCELLED');
      }
      const proc = this.activeProcs.get(id);
      if (proc && proc.pid) {
        if (process.platform === 'win32') {
          execFile('taskkill', ['/pid', String(proc.pid), '/t', '/f'], () => {});
        } else {
          proc.kill('SIGTERM');
        }
      }
      item.status = 'cancelled';
      item.stage = 'İptal ediliyor...';
      this.emitItem(item);
      return true;
    }

    if (item.status === 'queued') {
      item.status = 'cancelled';
      item.stage = 'İptal edildi';
      this.store.saveDownloads();
      this.emitItem(item);
      return true;
    }

    list.splice(idx, 1);
    this.store.saveDownloads(list);
    this.emit('removed', { id });
    return true;
  }

  clearFinished() {
    const filtered = this.getDownloads().filter(
      (i) => i.status === 'downloading' || i.status === 'queued'
    );
    this.store.saveDownloads(filtered);
    this.emit('cleared');
  }

  stopAll() {
    for (const [id, ctrl] of this.activePhotoAborts.entries()) {
      this.cancelledIds.add(id);
      ctrl.abort('CANCELLED');
    }
    for (const [id, proc] of this.activeProcs.entries()) {
      this.cancelledIds.add(id);
      if (proc && proc.pid && process.platform === 'win32') {
        execFile('taskkill', ['/pid', String(proc.pid), '/t', '/f'], () => {});
      } else if (proc) {
        proc.kill('SIGTERM');
      }
    }
  }

  openInFolder(id, folderKind = 'video') {
    const settings = this.store.getSettings();
    const item = id ? this.getDownloads().find((i) => i.id === id) : null;
    if (item && item.filepath && fs.existsSync(item.filepath)) {
      spawn('explorer.exe', [`/select,${item.filepath}`], {
        detached: true,
        stdio: 'ignore'
      }).unref();
      return { opened: item.filepath };
    }
    const targetDir =
      folderKind === 'photo' ? resolvePhotoDestinationDir(settings) : settings.downloadDir;
    fs.mkdirSync(targetDir, { recursive: true });
    spawn('explorer.exe', [targetDir], {
      detached: true,
      stdio: 'ignore'
    }).unref();
    return { opened: targetDir };
  }
}

module.exports = {
  DownloadManager,
  decodeYtDlpJson,
  classifyDownloadError,
  resolvePhotoDestinationDir,
  isLikelyImageUrl,
  extractImageUrlFromHtml,
  detectImageFormat
};
