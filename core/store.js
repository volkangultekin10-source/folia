const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');

const ROOT_DIR = path.resolve(__dirname, '..');
const LEGACY_DATA_DIR = path.join(ROOT_DIR, 'server', 'data');

const DEFAULT_SETTINGS = {
  downloadDir: path.join(os.homedir(), 'Downloads', 'HizliIndir'),
  photoDir: path.join(os.homedir(), 'Pictures', 'Folia'),
  exportDir: path.join(os.homedir(), 'Downloads', 'HizliIndir', 'Exports'),
  saveNextToSource: true,
  defaultFormat: 'mp4',
  defaultQuality: 'best',
  maxConcurrent: 3,
  cookiesBrowser: 'none',
  autoUpdateYtDlp: true,
  autoCheckUpdates: true,
  updateFeedUrl: '',
  lastAppUpdateCheck: 0,
  minimizeToTray: true,
  startWithWindows: false,
  explorerContextMenu: false,
  language: 'tr',
  theme: 'dark',
  lastYtDlpCheck: 0
};

const VALID_BROWSERS = new Set([
  'none',
  'opera',
  'opera_gx',
  'brave',
  'chrome',
  'edge',
  'vivaldi',
  'firefox'
]);
const PHOTO_FORMATS = new Set(['photo', 'jpg', 'png', 'webp']);
const VALID_FORMATS = new Set(['mp4', 'mkv', 'webm', 'mp3', 'm4a', 'wav', 'flac', 'photo', 'jpg', 'png', 'webp']);
const VALID_QUALITIES = new Set(['best', '2160', '1440', '1080', '720', '480']);

class AppStore extends EventEmitter {
  constructor(dataDir) {
    super();
    this.dataDir = dataDir || LEGACY_DATA_DIR;
    this.settingsPath = path.join(this.dataDir, 'settings.json');
    this.downloadsPath = path.join(this.dataDir, 'downloads.json');
    this.libraryPath = path.join(this.dataDir, 'library.json');

    fs.mkdirSync(this.dataDir, { recursive: true });
    this.migrateLegacyIfNeeded();

    this.settings = this.loadSettings();
    this.downloads = this.loadDownloads();
    this.library = this.loadLibrary();
  }

  migrateLegacyIfNeeded() {
    if (this.dataDir === LEGACY_DATA_DIR) return;
    try {
      // First migrate from %APPDATA%\HizliIndir if moving into %APPDATA%\Folia
      const prevAppDataDir = path.join(path.dirname(this.dataDir), 'HizliIndir');
      if (prevAppDataDir !== this.dataDir && fs.existsSync(prevAppDataDir)) {
        for (const fname of ['settings.json', 'downloads.json', 'library.json']) {
          const src = path.join(prevAppDataDir, fname);
          const dst = path.join(this.dataDir, fname);
          if (!fs.existsSync(dst) && fs.existsSync(src)) {
            fs.copyFileSync(src, dst);
          }
        }
      }

      const legacySettings = path.join(LEGACY_DATA_DIR, 'settings.json');
      if (!fs.existsSync(this.settingsPath) && fs.existsSync(legacySettings)) {
        fs.copyFileSync(legacySettings, this.settingsPath);
      }

      const legacyHistory = path.join(LEGACY_DATA_DIR, 'history.json');
      if (!fs.existsSync(this.downloadsPath) && fs.existsSync(legacyHistory)) {
        const list = JSON.parse(fs.readFileSync(legacyHistory, 'utf8'));
        if (Array.isArray(list)) {
          fs.writeFileSync(this.downloadsPath, JSON.stringify(list.slice(0, 150), null, 2), 'utf8');
          if (!fs.existsSync(this.libraryPath)) {
            const librarySeed = list
              .filter((d) => d && d.status === 'completed' && d.filepath)
              .map((d) => ({
                id: d.id || crypto.randomUUID(),
                kind: 'download',
                title: d.title || path.basename(d.filepath),
                sourceUrl: d.url || null,
                inputPath: null,
                outputPath: d.filepath,
                format: d.format || path.extname(d.filepath).replace('.', ''),
                inputSize: null,
                outputSize: fs.existsSync(d.filepath) ? fs.statSync(d.filepath).size : null,
                createdAt: d.updatedAt || d.createdAt || Date.now()
              }));
            fs.writeFileSync(this.libraryPath, JSON.stringify(librarySeed.slice(0, 200), null, 2), 'utf8');
          }
        }
      }
    } catch (_) {
      // ignore migration edge cases
    }
  }

  readJson(filePath, fallback) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
      }
    } catch (_) {
      // fallback on parse error
    }
    return fallback;
  }

  writeJson(filePath, value) {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
    } catch (_) {
      // ignore disk write race
    }
  }

  loadSettings() {
    const parsed = this.readJson(this.settingsPath, {});
    const merged = { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    if (!merged.photoDir || typeof merged.photoDir !== 'string' || !merged.photoDir.trim()) {
      merged.photoDir = DEFAULT_SETTINGS.photoDir;
    }
    if (!fs.existsSync(this.settingsPath)) {
      this.writeJson(this.settingsPath, merged);
    }
    return merged;
  }

  getSettings() {
    return this.settings;
  }

  updateSettings(patch) {
    if (!patch || typeof patch !== 'object') return this.settings;
    const next = { ...this.settings };

    if (typeof patch.downloadDir === 'string' && patch.downloadDir.trim()) {
      const resolved = path.resolve(patch.downloadDir.trim());
      fs.mkdirSync(resolved, { recursive: true });
      next.downloadDir = resolved;
    }
    if (typeof patch.photoDir === 'string' && patch.photoDir.trim()) {
      const resolved = path.resolve(patch.photoDir.trim());
      fs.mkdirSync(resolved, { recursive: true });
      next.photoDir = resolved;
    }
    if (typeof patch.exportDir === 'string' && patch.exportDir.trim()) {
      const resolved = path.resolve(patch.exportDir.trim());
      fs.mkdirSync(resolved, { recursive: true });
      next.exportDir = resolved;
    }
    if (typeof patch.saveNextToSource === 'boolean') {
      next.saveNextToSource = patch.saveNextToSource;
    }
    if (VALID_FORMATS.has(patch.defaultFormat)) {
      next.defaultFormat = patch.defaultFormat;
    }
    if (VALID_QUALITIES.has(String(patch.defaultQuality))) {
      next.defaultQuality = String(patch.defaultQuality);
    }
    if (patch.maxConcurrent !== undefined) {
      const n = Number(patch.maxConcurrent);
      if (Number.isInteger(n) && n >= 1 && n <= 6) {
        next.maxConcurrent = n;
      }
    }
    if (VALID_BROWSERS.has(patch.cookiesBrowser)) {
      next.cookiesBrowser = patch.cookiesBrowser;
    }
    if (typeof patch.autoUpdateYtDlp === 'boolean') {
      next.autoUpdateYtDlp = patch.autoUpdateYtDlp;
    }
    if (typeof patch.minimizeToTray === 'boolean') {
      next.minimizeToTray = patch.minimizeToTray;
    }
    if (typeof patch.startWithWindows === 'boolean') {
      next.startWithWindows = patch.startWithWindows;
    }
    if (typeof patch.explorerContextMenu === 'boolean') {
      next.explorerContextMenu = patch.explorerContextMenu;
    }
    if (patch.language === 'tr' || patch.language === 'en') {
      next.language = patch.language;
    }
    if (patch.theme === 'dark' || patch.theme === 'light') {
      next.theme = patch.theme;
    }
    if (typeof patch.lastYtDlpCheck === 'number') {
      next.lastYtDlpCheck = patch.lastYtDlpCheck;
    }
    if (typeof patch.autoCheckUpdates === 'boolean') {
      next.autoCheckUpdates = patch.autoCheckUpdates;
    }
    if (typeof patch.updateFeedUrl === 'string') {
      const trimmedFeed = patch.updateFeedUrl.trim();
      if (!trimmedFeed || /^https?:\/\//i.test(trimmedFeed)) {
        next.updateFeedUrl = trimmedFeed;
      }
    }
    if (typeof patch.lastAppUpdateCheck === 'number') {
      next.lastAppUpdateCheck = patch.lastAppUpdateCheck;
    }

    this.settings = next;
    this.writeJson(this.settingsPath, next);
    this.emit('settings', next);
    return next;
  }

  cleanGarbledTitle(title, filePath) {
    if (typeof title === 'string' && !title.includes('\uFFFD')) return title;
    if (typeof filePath === 'string' && filePath.trim()) {
      const base = path.basename(filePath, path.extname(filePath));
      const cleaned = base.replace(/\s*\[[a-zA-Z0-9_-]{6,22}\]$/, '').trim();
      if (cleaned) return cleaned;
    }
    return title || 'Dosya';
  }

  loadDownloads() {
    const list = this.readJson(this.downloadsPath, []);
    if (!Array.isArray(list)) return [];
    let dirty = false;
    const cleaned = list.slice(0, 150).map((item) => {
      if (!item) return item;
      let next = item;
      const fixedTitle = this.cleanGarbledTitle(item.title, item.filepath);
      if (fixedTitle !== item.title) {
        dirty = true;
        next = { ...next, title: fixedTitle };
      }
      if (item.status === 'downloading' || item.status === 'queued') {
        dirty = true;
        next = {
          ...next,
          status: 'cancelled',
          stage: 'Uygulama kapatıldığı için yarıda kaldı'
        };
      }
      return next;
    });
    if (dirty) this.writeJson(this.downloadsPath, cleaned);
    return cleaned;
  }

  getDownloads() {
    return this.downloads;
  }

  saveDownloads(list = this.downloads) {
    this.downloads = list.slice(0, 150);
    this.writeJson(this.downloadsPath, this.downloads);
  }

  loadLibrary() {
    const list = this.readJson(this.libraryPath, []);
    if (!Array.isArray(list)) return [];
    let dirty = false;
    const cleaned = list.slice(0, 200).map((item) => {
      if (!item) return item;
      const fixedTitle = this.cleanGarbledTitle(item.title, item.outputPath);
      if (fixedTitle !== item.title) {
        dirty = true;
        return { ...item, title: fixedTitle };
      }
      return item;
    });
    if (dirty) this.writeJson(this.libraryPath, cleaned);
    return cleaned;
  }

  getLibrary() {
    return this.library;
  }

  addLibraryItem(entry) {
    const item = {
      id: entry.id || crypto.randomUUID(),
      kind: entry.kind || 'download',
      title: entry.title || path.basename(entry.outputPath || 'Dosya'),
      sourceUrl: entry.sourceUrl || null,
      inputPath: entry.inputPath || null,
      outputPath: entry.outputPath,
      format: (entry.format || '').toLowerCase(),
      inputSize: typeof entry.inputSize === 'number' ? entry.inputSize : null,
      outputSize: typeof entry.outputSize === 'number' ? entry.outputSize : null,
      createdAt: entry.createdAt || Date.now()
    };
    this.library.unshift(item);
    this.library = this.library.slice(0, 200);
    this.writeJson(this.libraryPath, this.library);
    this.emit('library', this.library);
    return item;
  }

  removeLibraryItem(id) {
    const before = this.library.length;
    this.library = this.library.filter((i) => i.id !== id);
    if (this.library.length !== before) {
      this.writeJson(this.libraryPath, this.library);
      this.emit('library', this.library);
      return true;
    }
    return false;
  }

  clearLibrary() {
    this.library = [];
    this.writeJson(this.libraryPath, this.library);
    this.emit('library', this.library);
  }
}

module.exports = {
  AppStore,
  DEFAULT_SETTINGS,
  VALID_BROWSERS,
  VALID_FORMATS,
  PHOTO_FORMATS,
  VALID_QUALITIES
};
