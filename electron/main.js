const fs = require('fs');
const path = require('path');
const http = require('http');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  dialog,
  shell,
  clipboard,
  Notification,
  nativeImage,
  protocol
} = require('electron');

const { AppStore } = require('../core/store');
const { DownloadManager } = require('../core/downloader');
const { MediaProcessor } = require('../core/converter');
const { createApiServer, DEFAULT_PORT } = require('../core/api-server');
const { getToolsStatus, updateYtDlp, maybeAutoUpdateYtDlp, ROOT_DIR } = require('../core/tools');
const { AppUpdater } = require('../core/updater');
const { version: PKG_VERSION } = require('../package.json');
const pdfCore = require('../core/pdf');
const qrCore = require('../core/qr');
const metadataCore = require('../core/metadata');
const archiveCore = require('../core/archive');
const editorCore = require('../core/editor');
const {
  isExplorerMenuInstalled,
  installExplorerMenu,
  uninstallExplorerMenu
} = require('../core/windows-context-menu');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'hizli-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
]);

const MEDIA_MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon'
};

function nodeStreamToWeb(nodeStream) {
  return new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk) => controller.enqueue(chunk));
      nodeStream.on('end', () => controller.close());
      nodeStream.on('error', (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    }
  });
}

const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const ICON_PNG = path.join(ASSETS_DIR, 'icon.png');
const DIST_HTML = path.join(ROOT_DIR, 'dist-renderer', 'index.html');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let store = null;
let manager = null;
let processor = null;
let apiServer = null;
let updater = null;
let updateInterval = null;
let pendingOpenFiles = null;

function parseLaunchFiles(argv) {
  const args = Array.isArray(argv) ? argv : [];
  let tab = 'convert';
  const paths = [];

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--compress') {
      tab = 'archive';
    } else if (a === '--convert') {
      tab = 'convert';
    } else if (a === '--metadata') {
      tab = 'metadata';
    } else if (a === '--archive') {
      tab = 'archive';
    } else if (a === '--pdf') {
      tab = 'pdf';
    } else if (a === '--qr') {
      tab = 'qr';
    } else if (a === '--edit') {
      tab = 'edit';
    } else if (a === '--image-editor') {
      tab = 'image-editor';
    } else if (a === '--video-trim') {
      tab = 'video-trim';
    } else if (a === '--capture-shots' || a === '--demo-image' || a === '--demo-video') {
      i += 1;
    } else if (a && !a.startsWith('-') && fs.existsSync(a)) {
      try {
        const st = fs.statSync(a);
        if (st.isFile() || (tab === 'archive' && st.isDirectory())) {
          paths.push(path.resolve(a));
        }
      } catch (_) {
        // ignore invalid path
      }
    }
  }
  if (tab === 'edit' && paths[0]) {
    const ext = path.extname(paths[0]).toLowerCase();
    const isVid = ['.mp4', '.mkv', '.mov', '.webm', '.avi', '.m4v', '.ts'].includes(ext);
    tab = isVid ? 'video-trim' : 'image-editor';
  }
  return paths.length > 0 ? { tab, paths } : null;
}

function getArgFlagValue(argv, flag) {
  const args = Array.isArray(argv) ? argv : [];
  const idx = args.indexOf(flag);
  if (idx !== -1 && args[idx + 1]) {
    return path.resolve(args[idx + 1]);
  }
  return null;
}

function getCaptureShotsDir(argv) {
  return getArgFlagValue(argv, '--capture-shots');
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function showAndFocusWindow(tab) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (tab) {
    sendToRenderer('app:navigate', tab);
  }
}

function syncStartupLoginItem(enabled) {
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath
    });
  } catch (_) {
    // ignore OS login item error
  }
}

function buildTrayMenu() {
  const lang = store ? store.getSettings().language : 'tr';
  const tr = lang !== 'en';

  return Menu.buildFromTemplate([
    {
      label: tr ? 'Folia’yı Aç' : 'Open Folia',
      click: () => showAndFocusWindow()
    },
    {
      label: tr ? 'Panodaki Bağlantıyı İndir (MP4)' : 'Download Clipboard URL (MP4)',
      click: () => triggerClipboardDownload()
    },
    {
      label: tr ? 'Video Klasörünü Aç' : 'Open Video Folder',
      click: () => manager && manager.openInFolder(null, 'video')
    },
    {
      label: tr ? 'Fotoğraf Klasörünü Aç' : 'Open Photo Folder',
      click: () => manager && manager.openInFolder(null, 'photo')
    },
    { type: 'separator' },
    {
      label: tr ? 'Çıkış' : 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function createTray() {
  if (tray) return;
  const img = fs.existsSync(ICON_PNG) ? nativeImage.createFromPath(ICON_PNG) : nativeImage.createEmpty();
  tray = new Tray(img.resize({ width: 16, height: 16 }));
  tray.setToolTip('Folia — Tek tıkla indir, zahmetsizce dönüştür.');
  tray.setContextMenu(buildTrayMenu());
  tray.on('double-click', () => showAndFocusWindow());
}

function showOsNotification(title, body, onClick) {
  if (!Notification.isSupported()) return;
  const n = new Notification({
    title,
    body,
    icon: fs.existsSync(ICON_PNG) ? ICON_PNG : undefined
  });
  if (typeof onClick === 'function') {
    n.on('click', onClick);
  }
  n.show();
}

function triggerClipboardDownload() {
  const text = (clipboard.readText() || '').trim();
  const isUrl = /^https?:\/\/\S+$/i.test(text);
  const lang = store.getSettings().language;
  const tr = lang !== 'en';

  if (!isUrl) {
    showAndFocusWindow('downloader');
    return;
  }

  try {
    const item = manager.enqueue({ url: text, format: store.getSettings().defaultFormat });
    showOsNotification(
      tr ? 'İndirme Başladı' : 'Download Started',
      item.title || text,
      () => showAndFocusWindow('downloader')
    );
    sendToRenderer('app:navigate', 'downloader');
  } catch (err) {
    showOsNotification(
      tr ? 'İndirme Hatası' : 'Download Error',
      err.message,
      () => showAndFocusWindow('downloader')
    );
  }
}

async function runScreenshotCapture(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const originalTheme = store.getSettings().theme;
  const demoImage = getArgFlagValue(process.argv, '--demo-image');
  const demoVideo = getArgFlagValue(process.argv, '--demo-video');

  try {
    await sleep(900);

    const shots = [
      { name: 'downloader-dark.png', tab: 'downloader', theme: 'dark' },
      { name: 'convert-dark.png', tab: 'convert', theme: 'dark' },
      { name: 'archive-dark.png', tab: 'archive', theme: 'dark' },
      { name: 'pdf-dark.png', tab: 'pdf', theme: 'dark' },
      { name: 'qr-dark.png', tab: 'qr', theme: 'dark' },
      { name: 'metadata-dark.png', tab: 'metadata', theme: 'dark' },
      { name: 'settings-light.png', tab: 'settings', theme: 'light' }
    ];

    for (const s of shots) {
      store.updateSettings({ theme: s.theme });
      sendToRenderer('app:navigate', s.tab);
      await sleep(450);
      const image = await mainWindow.webContents.capturePage();
      fs.writeFileSync(path.join(outDir, s.name), image.toPNG());
    }

    store.updateSettings({ theme: 'dark' });
    if (demoImage && fs.existsSync(demoImage)) {
      sendToRenderer('app:openFiles', { tab: 'image-editor', paths: [demoImage] });
      await sleep(750);
    } else {
      sendToRenderer('app:navigate', 'image-editor');
      await sleep(450);
    }
    const imgShot = await mainWindow.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, 'image-editor-dark.png'), imgShot.toPNG());

    if (demoVideo && fs.existsSync(demoVideo)) {
      sendToRenderer('app:openFiles', { tab: 'video-trim', paths: [demoVideo] });
      await sleep(950);
    } else {
      sendToRenderer('app:navigate', 'video-trim');
      await sleep(450);
    }
    const vidShot = await mainWindow.webContents.capturePage();
    fs.writeFileSync(path.join(outDir, 'video-trim-dark.png'), vidShot.toPNG());
  } finally {
    store.updateSettings({ theme: originalTheme });
    isQuitting = true;
    app.quit();
  }
}

function createMainWindow(captureDir) {
  const bg = store && store.getSettings().theme === 'light' ? '#F8FAF9' : '#062016';

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    title: 'Folia',
    frame: false,
    backgroundColor: bg,
    icon: fs.existsSync(ICON_PNG) ? ICON_PNG : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (pendingOpenFiles) {
        sendToRenderer('app:openFiles', pendingOpenFiles);
        pendingOpenFiles = null;
      }
      if (captureDir) {
        runScreenshotCapture(captureDir).catch(() => {
          isQuitting = true;
          app.quit();
        });
      }
    }
  });

  mainWindow.on('maximize', () => sendToRenderer('window:state', { maximized: true }));
  mainWindow.on('unmaximize', () => sendToRenderer('window:state', { maximized: false }));

  mainWindow.on('close', (e) => {
    if (!isQuitting && store && store.getSettings().minimizeToTray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(DIST_HTML);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('window:minimize', () => mainWindow && mainWindow.minimize());
  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow && mainWindow.close());
  ipcMain.handle('window:isMaximized', () => Boolean(mainWindow && mainWindow.isMaximized()));

  ipcMain.handle('files:pick', async (_event, filters) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections'],
      filters: Array.isArray(filters)
        ? filters
        : [
            {
              name: 'Medya Dosyaları',
              extensions: [
                'png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff', 'gif', 'bmp', 'ico',
                'mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v',
                'mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus'
              ]
            },
            { name: 'Tüm Dosyalar', extensions: ['*'] }
          ]
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle('files:pickFolder', async (_event, defaultPath) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      defaultPath: defaultPath || undefined,
      properties: ['openDirectory', 'createDirectory']
    });
    return res.canceled ? null : res.filePaths[0] || null;
  });

  ipcMain.handle('files:inspect', async (_event, paths) => {
    return processor.inspectFiles(paths);
  });

  ipcMain.handle('files:open', async (_event, filePath) => {
    if (!filePath || !fs.existsSync(filePath)) return { ok: false };
    const err = await shell.openPath(filePath);
    return { ok: !err, error: err || null };
  });

  ipcMain.handle('files:reveal', (_event, filePath) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('clipboard:readText', () => clipboard.readText() || '');
  ipcMain.handle('clipboard:readImage', () => {
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) return null;
    return img.toPNG().toString('base64');
  });
  ipcMain.handle('clipboard:writeText', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('pdf:inspect', (_event, filePath) => pdfCore.inspectPdf(filePath));
  ipcMain.handle('pdf:readBytes', (_event, filePath) => pdfCore.readPdfBytes(filePath));
  ipcMain.handle('pdf:merge', (_event, payload) => pdfCore.mergePdfs({ ...payload, store }));
  ipcMain.handle('pdf:split', (_event, payload) => pdfCore.splitPdf({ ...payload, store }));
  ipcMain.handle('pdf:imagesToPdf', (_event, payload) => pdfCore.imagesToPdf({ ...payload, store }));
  ipcMain.handle('pdf:compressStructural', (_event, filePath) =>
    pdfCore.compressPdfStructural({ filePath, store })
  );
  ipcMain.handle('pdf:saveRendered', (_event, payload) =>
    pdfCore.saveRenderedPdfResult({ ...payload, store })
  );

  ipcMain.handle('qr:decodeFile', (_event, filePath) => qrCore.decodeQrFromFile(filePath));
  ipcMain.handle('qr:decodeClipboard', async () => {
    const img = clipboard.readImage();
    if (!img || img.isEmpty()) {
      return { found: false, emptyClipboard: true };
    }
    return qrCore.decodeQrFromBuffer(img.toPNG());
  });
  ipcMain.handle('qr:generate', (_event, payload) => qrCore.generateQr(payload));
  ipcMain.handle('qr:save', (_event, payload) => qrCore.saveQr({ ...payload, store }));

  ipcMain.handle('metadata:inspect', (_event, filePath) => metadataCore.inspectMetadata(filePath));
  ipcMain.handle('metadata:strip', (_event, filePath) =>
    metadataCore.stripMetadata({ filePath, store })
  );

  ipcMain.handle('archive:inspect', (_event, filePath) => archiveCore.inspectArchive(filePath));
  ipcMain.handle('archive:create', (_event, payload) => archiveCore.createArchive({ ...payload, store }));
  ipcMain.handle('archive:extract', (_event, filePath) =>
    archiveCore.extractArchive({ filePath, store })
  );

  ipcMain.handle('editor:saveImage', (_event, payload) =>
    editorCore.saveEditedImage({ ...payload, store })
  );
  ipcMain.handle('editor:trimVideo', (_event, payload) =>
    editorCore.trimVideo({ ...payload, store })
  );

  ipcMain.handle('downloads:list', () => manager.getDownloads());
  ipcMain.handle('downloads:enqueue', (_event, payload) => manager.enqueue(payload));
  ipcMain.handle('downloads:retry', (_event, id) => manager.retry(id));
  ipcMain.handle('downloads:cancelOrRemove', (_event, id) => manager.cancelOrRemove(id));
  ipcMain.handle('downloads:clearFinished', () => {
    manager.clearFinished();
    return true;
  });
  ipcMain.handle('downloads:openFolder', (_event, id, kind) => manager.openInFolder(id, kind));

  ipcMain.handle('jobs:list', () => processor.getJobs());
  ipcMain.handle('jobs:enqueue', (_event, payload) => processor.enqueueJobs(payload));
  ipcMain.handle('jobs:cancelOrRemove', (_event, id) => processor.cancelOrRemove(id));
  ipcMain.handle('jobs:clearFinished', () => {
    processor.clearFinished();
    return true;
  });

  ipcMain.handle('library:list', () => store.getLibrary());
  ipcMain.handle('library:remove', (_event, id) => store.removeLibraryItem(id));
  ipcMain.handle('library:clear', () => {
    store.clearLibrary();
    return true;
  });

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:update', (_event, patch) => {
    const updated = store.updateSettings(patch);
    if (patch && typeof patch.startWithWindows === 'boolean') {
      syncStartupLoginItem(updated.startWithWindows);
    }
    if (tray) tray.setContextMenu(buildTrayMenu());
    return updated;
  });

  ipcMain.handle('system:getExplorerMenu', () => ({
    installed: isExplorerMenuInstalled()
  }));

  ipcMain.handle('system:setExplorerMenu', (_event, enabled) => {
    const res = enabled
      ? installExplorerMenu({
          rootDir: ROOT_DIR,
          isPackaged: app.isPackaged,
          execPath: process.execPath
        })
      : uninstallExplorerMenu();
    if (res.ok) {
      store.updateSettings({ explorerContextMenu: res.installed });
    }
    return res;
  });

  ipcMain.handle('health:get', async () => {
    const tools = await getToolsStatus();
    return {
      tools,
      bridge: apiServer.getStatus(),
      extensionDir: path.join(ROOT_DIR, 'extension'),
      dataDir: store.dataDir,
      isPackaged: app.isPackaged
    };
  });

  ipcMain.handle('health:updateYtDlp', async () => {
    const output = await updateYtDlp();
    store.updateSettings({ lastYtDlpCheck: Date.now() });
    const tools = await getToolsStatus();
    return { ok: true, output, tools };
  });

  ipcMain.handle('health:testBridge', () => {
    return new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${DEFAULT_PORT}/api/health`, { timeout: 3000 }, (res) => {
        let body = '';
        res.on('data', (c) => {
          body += c;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve({ ok: res.statusCode === 200 && parsed.ok, status: res.statusCode, data: parsed });
          } catch (_) {
            resolve({ ok: false, status: res.statusCode });
          }
        });
      });
      req.on('error', (err) => resolve({ ok: false, error: err.message }));
    });
  });

  ipcMain.handle('updater:getState', () => (updater ? updater.getState() : null));
  ipcMain.handle('updater:check', () => (updater ? updater.checkForUpdates({ silent: false }) : null));
  ipcMain.handle('updater:download', () => (updater ? updater.downloadUpdate() : null));
  ipcMain.handle('updater:cancel', () => (updater ? updater.cancelDownload() : null));
  ipcMain.handle('updater:install', () => {
    if (!updater) return { ok: false, error: 'Güncelleyici hazır değil.' };
    return updater.installUpdate({
      onBeforeQuit: () => {
        isQuitting = true;
        app.quit();
      }
    });
  });
  ipcMain.handle('updater:openReleasePage', async (_event, rawUrl) => {
    const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    if (!/^https?:\/\//i.test(url)) return { ok: false };
    await shell.openExternal(url);
    return { ok: true };
  });
}

const captureDir = getCaptureShotsDir(process.argv);
pendingOpenFiles = parseLaunchFiles(process.argv.slice(1));

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const files = parseLaunchFiles(argv);
    showAndFocusWindow(files ? files.tab : undefined);
    if (files) {
      sendToRenderer('app:openFiles', files);
    }
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.folia.app');

    protocol.handle('hizli-media', async (request) => {
      try {
        const u = new URL(request.url);
        const rawPath = u.searchParams.get('path');
        if (!rawPath) return new Response('Not found', { status: 404 });
        const filePath = path.resolve(rawPath);
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          return new Response('Not found', { status: 404 });
        }

        const stat = fs.statSync(filePath);
        const ext = path.extname(filePath).toLowerCase();
        const mime = MEDIA_MIME[ext] || 'application/octet-stream';
        const rangeHeader = request.headers.get('range');

        if (rangeHeader) {
          const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
          if (match) {
            const start = parseInt(match[1], 10);
            const end = match[2] ? Math.min(stat.size - 1, parseInt(match[2], 10)) : stat.size - 1;
            const chunkSize = end - start + 1;
            const stream = fs.createReadStream(filePath, { start, end });
            return new Response(nodeStreamToWeb(stream), {
              status: 206,
              headers: {
                'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(chunkSize),
                'Content-Type': mime
              }
            });
          }
        }

        const stream = fs.createReadStream(filePath);
        return new Response(nodeStreamToWeb(stream), {
          status: 200,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Length': String(stat.size),
            'Content-Type': mime
          }
        });
      } catch (err) {
        return new Response(err.message || 'Error', { status: 500 });
      }
    });

    const dataDir = path.join(app.getPath('appData'), 'Folia');
    store = new AppStore(dataDir);
    manager = new DownloadManager(store);
    processor = new MediaProcessor(store);
    updater = new AppUpdater({ store, currentVersion: PKG_VERSION });

    updater.on('state', (st) => {
      sendToRenderer('event:update', st);
    });

    manager.on('download', (item) => sendToRenderer('event:download', item));
    manager.on('removed', (info) => sendToRenderer('event:downloadRemoved', info));
    manager.on('cleared', () => sendToRenderer('event:downloadsCleared', {}));

    processor.on('job', (job) => sendToRenderer('event:job', job));
    processor.on('removed', (info) => sendToRenderer('event:jobRemoved', info));
    processor.on('cleared', () => sendToRenderer('event:jobsCleared', {}));

    store.on('library', (lib) => sendToRenderer('event:library', lib));
    store.on('settings', (s) => sendToRenderer('event:settings', s));

    apiServer = createApiServer({
      manager,
      store,
      desktopApp: true,
      port: DEFAULT_PORT,
      onFocusApp: (tab) => showAndFocusWindow(tab)
    });
    await apiServer.start();

    registerIpcHandlers();
    if (!captureDir) {
      createTray();
    }
    createMainWindow(captureDir);

    if (!captureDir) {
      setTimeout(() => {
        maybeAutoUpdateYtDlp(store).catch(() => {});
      }, 5000);

      setTimeout(() => {
        if (store.getSettings().autoCheckUpdates !== false) {
          updater.checkForUpdates({ silent: true }).catch(() => {});
        }
      }, 4000);

      updateInterval = setInterval(() => {
        if (store.getSettings().autoCheckUpdates !== false) {
          updater.checkForUpdates({ silent: true }).catch(() => {});
        }
      }, 6 * 60 * 60 * 1000);
    }
  });

  app.on('before-quit', async () => {
    isQuitting = true;
    if (updateInterval) {
      clearInterval(updateInterval);
      updateInterval = null;
    }
    if (manager) manager.stopAll();
    if (processor) processor.stopAll();
    if (apiServer) await apiServer.stop();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && (!store?.getSettings().minimizeToTray || captureDir)) {
      app.quit();
    }
  });
}
