const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const { spawn, execFile } = require('child_process');
const { getToolPaths } = require('./tools');

const DATA_DIR = path.join(__dirname, 'data');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const HISTORY_PATH = path.join(DATA_DIR, 'history.json');

const DEFAULT_SETTINGS = {
  downloadDir: path.join(os.homedir(), 'Downloads', 'HizliIndir'),
  defaultFormat: 'mp4',
  defaultQuality: 'best',
  maxConcurrent: 3
};

class DownloadManager extends EventEmitter {
  constructor() {
    super();
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.settings = this.loadSettings();
    this.history = this.loadHistory();
    this.activeProcs = new Map(); // id -> ChildProcess
    this.cancelledIds = new Set();
  }

  loadSettings() {
    try {
      if (fs.existsSync(SETTINGS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
        return { ...DEFAULT_SETTINGS, ...parsed };
      }
    } catch (_) {
      // fallback to defaults
    }
    this.saveSettingsFile(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }

  saveSettingsFile(settings) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf8');
  }

  updateSettings(patch) {
    const next = { ...this.settings };
    if (typeof patch.downloadDir === 'string' && patch.downloadDir.trim()) {
      const cleaned = path.resolve(patch.downloadDir.trim());
      fs.mkdirSync(cleaned, { recursive: true });
      next.downloadDir = cleaned;
    }
    if (patch.defaultFormat === 'mp4' || patch.defaultFormat === 'mp3') {
      next.defaultFormat = patch.defaultFormat;
    }
    if (['best', '2160', '1080', '720', '480'].includes(String(patch.defaultQuality))) {
      next.defaultQuality = String(patch.defaultQuality);
    }
    if (patch.maxConcurrent !== undefined) {
      const n = Number(patch.maxConcurrent);
      if (Number.isInteger(n) && n >= 1 && n <= 6) {
        next.maxConcurrent = n;
      }
    }
    this.settings = next;
    this.saveSettingsFile(next);
    this.emit('settings', next);
    this.processQueue();
    return next;
  }

  loadHistory() {
    try {
      if (fs.existsSync(HISTORY_PATH)) {
        const list = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
        if (Array.isArray(list)) {
          let dirty = false;
          const cleaned = list.slice(0, 100).map((item) => {
            if (item.status === 'downloading' || item.status === 'queued') {
              dirty = true;
              return {
                ...item,
                status: 'cancelled',
                stage: 'Sunucu kapatıldığı için yarıda kaldı'
              };
            }
            return item;
          });
          if (dirty) this.saveHistoryFile(cleaned);
          return cleaned;
        }
      }
    } catch (_) {
      // ignore corrupt history
    }
    return [];
  }

  saveHistoryFile(list = this.history) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(HISTORY_PATH, JSON.stringify(list.slice(0, 100), null, 2), 'utf8');
    } catch (_) {
      // ignore disk write race
    }
  }

  getDownloads() {
    return this.history;
  }

  getActiveCount() {
    return this.history.filter(
      (i) => i.status === 'downloading' || i.status === 'queued'
    ).length;
  }

  emitItem(item) {
    item.updatedAt = Date.now();
    this.emit('download', item);
  }

  enqueue({ url, format, quality, title }) {
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Geçerli bir video adresi (URL) gerekli.');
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

    const chosenFormat =
      format === 'mp3' || format === 'mp4' ? format : this.settings.defaultFormat;
    const chosenQuality = ['best', '2160', '1080', '720', '480'].includes(String(quality))
      ? String(quality)
      : this.settings.defaultQuality;

    const cleanTitle =
      typeof title === 'string' && title.trim()
        ? title.trim().replace(/\s*-\s*YouTube$/i, '')
        : parsedUrl.hostname + parsedUrl.pathname.slice(0, 40);

    const item = {
      id: crypto.randomUUID(),
      url: parsedUrl.toString(),
      title: cleanTitle,
      format: chosenFormat,
      quality: chosenQuality,
      status: 'queued',
      percent: 0,
      speed: '',
      eta: '',
      stage: 'Sırada bekleniyor...',
      filepath: null,
      error: null,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    this.history.unshift(item);
    if (this.history.length > 100) {
      this.history = this.history.slice(0, 100);
    }
    this.saveHistoryFile();
    this.emitItem(item);
    this.processQueue();
    return item;
  }

  processQueue() {
    while (this.activeProcs.size < this.settings.maxConcurrent) {
      const next = [...this.history].reverse().find((i) => i.status === 'queued');
      if (!next) break;
      this.startDownload(next);
    }
  }

  buildArgs(item, tools) {
    const args = [
      '--no-playlist',
      '--no-simulate',
      '--newline',
      '--windows-filenames',
      '--encoding', 'utf-8',
      '--js-runtimes', 'node',
      '--progress',
      '--progress-template', 'download:PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s|%(info.title)s',
      '--progress-template', 'postprocess:POST|%(progress.status)s|%(info.title)s',
      '--print', 'before_dl:META_TITLE:%(title)s',
      '--print', 'after_move:FINAL_FILE:%(filepath)s',
      '-P', this.settings.downloadDir,
      '-o', '%(title).120B [%(id)s].%(ext)s'
    ];

    if (tools.ffmpegDir) {
      args.push('--ffmpeg-location', tools.ffmpegDir);
    }

    if (item.format === 'mp3') {
      args.push(
        '-x',
        '--audio-format', 'mp3',
        '--audio-quality', '0',
        '--add-metadata'
      );
    } else {
      if (tools.ffmpeg) {
        if (item.quality === 'best') {
          args.push('-f', 'bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b');
        } else {
          const h = item.quality;
          args.push(
            '-f',
            `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/bv*[height<=${h}]+ba/b[height<=${h}]/b`
          );
        }
        args.push('--merge-output-format', 'mp4', '--add-metadata');
      } else {
        if (item.quality === 'best') {
          args.push('-f', 'b[ext=mp4]/b');
        } else {
          const h = item.quality;
          args.push('-f', `b[height<=${h}][ext=mp4]/b[height<=${h}]/b`);
        }
      }
    }

    args.push('--', item.url);
    return args;
  }

  startDownload(item) {
    const tools = getToolPaths();
    if (!tools.ytdlp) {
      item.status = 'error';
      item.stage = 'Hata';
      item.error = 'yt-dlp bulunamadı. Lütfen bin/yt-dlp.exe dosyasını kontrol edin.';
      this.saveHistoryFile();
      this.emitItem(item);
      return;
    }

    if (item.format === 'mp3' && !tools.ffmpeg) {
      item.status = 'error';
      item.stage = 'Hata';
      item.error = 'MP3 dönüşümü için ffmpeg gerekli (bin/ffmpeg.exe bulunamadı).';
      this.saveHistoryFile();
      this.emitItem(item);
      return;
    }

    try {
      fs.mkdirSync(this.settings.downloadDir, { recursive: true });
    } catch (err) {
      item.status = 'error';
      item.stage = 'Hata';
      item.error = `İndirme klasörü oluşturulamadı: ${err.message}`;
      this.saveHistoryFile();
      this.emitItem(item);
      return;
    }

    item.status = 'downloading';
    item.stage = 'Video bilgileri alınıyor...';
    item.percent = 0;
    this.emitItem(item);

    const args = this.buildArgs(item, tools);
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
        const t = line.slice('META_TITLE:'.length).trim();
        if (t && t !== 'NA') {
          item.title = t;
          item.stage = 'İndirme başlıyor...';
          this.emitItem(item);
        }
        return;
      }

      if (line.startsWith('FINAL_FILE:')) {
        const fp = line.slice('FINAL_FILE:'.length).trim();
        if (fp && fp !== 'NA') {
          item.filepath = fp;
        }
        return;
      }

      if (line.startsWith('PROG|')) {
        const parts = line.split('|');
        const pctStr = (parts[1] || '').replace('%', '').trim();
        const speed = (parts[2] || '').trim();
        const eta = (parts[3] || '').trim();
        const title = (parts.slice(4).join('|') || '').trim();

        const pct = parseFloat(pctStr);
        if (!Number.isNaN(pct)) {
          if (pct >= 99.5) sawCompleteStream = true;
          item.percent = Math.min(99, Math.max(0, Math.round(pct * 10) / 10));
        }
        item.speed = speed && speed !== 'NA' ? speed : '';
        item.eta = eta && eta !== 'NA' ? eta : '';
        if (title && title !== 'NA') item.title = title;
        item.stage = sawCompleteStream && item.percent < 95 ? 'Ses akışı indiriliyor...' : 'İndiriliyor...';

        const now = Date.now();
        if (now - lastEmitTime >= 250) {
          lastEmitTime = now;
          this.emitItem(item);
        }
        return;
      }

      if (line.startsWith('POST|')) {
        item.stage = item.format === 'mp3' ? 'MP3 dönüştürülüyor...' : 'Video ve ses birleştiriliyor...';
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
          if (stderrLines.length > 20) stderrLines.shift();
        }
      }
    });

    proc.on('error', (err) => {
      this.activeProcs.delete(item.id);
      item.status = 'error';
      item.stage = 'Hata';
      item.error = err.message;
      this.saveHistoryFile();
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
      } else {
        item.status = 'error';
        item.stage = 'Hata';
        item.speed = '';
        item.eta = '';
        const errMsg =
          stderrLines.find((l) => l.startsWith('ERROR:')) ||
          stderrLines[stderrLines.length - 1] ||
          `İndirme başarısız (çıkış kodu ${code}).`;
        item.error = errMsg.replace(/^ERROR:\s*/, '');
      }

      this.saveHistoryFile();
      this.emitItem(item);
      this.processQueue();
    });
  }

  cancelOrRemove(id) {
    const idx = this.history.findIndex((i) => i.id === id);
    if (idx === -1) return false;
    const item = this.history[idx];

    if (item.status === 'downloading') {
      const proc = this.activeProcs.get(id);
      this.cancelledIds.add(id);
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
      this.saveHistoryFile();
      this.emitItem(item);
      return true;
    }

    this.history.splice(idx, 1);
    this.saveHistoryFile();
    this.emit('removed', { id });
    return true;
  }

  clearFinished() {
    this.history = this.history.filter(
      (i) => i.status === 'downloading' || i.status === 'queued'
    );
    this.saveHistoryFile();
    this.emit('cleared');
  }

  openInFolder(id) {
    const item = id ? this.history.find((i) => i.id === id) : null;
    if (item && item.filepath && fs.existsSync(item.filepath)) {
      spawn('explorer.exe', [`/select,${item.filepath}`], {
        detached: true,
        stdio: 'ignore'
      }).unref();
      return { opened: item.filepath };
    }
    fs.mkdirSync(this.settings.downloadDir, { recursive: true });
    spawn('explorer.exe', [this.settings.downloadDir], {
      detached: true,
      stdio: 'ignore'
    }).unref();
    return { opened: this.settings.downloadDir };
  }
}

module.exports = { DownloadManager };
