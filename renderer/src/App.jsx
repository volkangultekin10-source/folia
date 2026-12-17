import React, { useEffect, useState, useCallback } from 'react';
import {
  Download,
  ArrowRightLeft,
  Crop,
  Scissors,
  FileText,
  QrCode,
  Shield,
  Archive,
  FolderArchive,
  Activity,
  Settings,
  Sun,
  Moon,
  Minus,
  Square,
  Copy,
  X,
  FileUp,
  ArrowUpCircle,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { STRINGS, formatBytes } from './i18n';
import { FoliaLogo } from './components/FoliaLogo';
import ContextMenu from './components/ContextMenu';
import DownloaderView from './views/DownloaderView';
import ConvertView from './views/ConvertView';
import ImageEditorView from './views/ImageEditorView';
import VideoTrimView from './views/VideoTrimView';
import PdfView from './views/PdfView';
import QrView from './views/QrView';
import MetadataView from './views/MetadataView';
import ArchiveView from './views/ArchiveView';
import LibraryView from './views/LibraryView';
import HealthView from './views/HealthView';
import SettingsView from './views/SettingsView';

const ARCHIVE_EXTS = new Set(['zip', '7z', 'rar', 'tar', 'gz', 'bz2', 'xz']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff', 'tif', 'gif', 'bmp', 'ico']);

function getExt(filePath) {
  const parts = String(filePath || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

export default function App() {
  const [tab, setTab] = useState('downloader');
  const [settings, setSettings] = useState(null);
  const [downloads, setDownloads] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [library, setLibrary] = useState([]);
  const [stagedFiles, setStagedFiles] = useState([]);
  const [pdfFiles, setPdfFiles] = useState([]);
  const [pdfImageFiles, setPdfImageFiles] = useState([]);
  const [qrInputPath, setQrInputPath] = useState('');
  const [metadataPath, setMetadataPath] = useState('');
  const [imageEditorPath, setImageEditorPath] = useState('');
  const [videoTrimPath, setVideoTrimPath] = useState('');
  const [archiveInputFiles, setArchiveInputFiles] = useState([]);
  const [archiveInspectPath, setArchiveInspectPath] = useState('');
  const [bridgeOnline, setBridgeOnline] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [ctxMenu, setCtxMenu] = useState(null);
  const [updateState, setUpdateState] = useState(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState(null);

  const lang = settings?.language === 'en' ? 'en' : 'tr';
  const theme = settings?.theme === 'light' ? 'light' : 'dark';
  const t = STRINGS[lang];

  const notify = useCallback((text, variant = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const openContextMenu = useCallback((e, items) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY, items });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('lang', lang);
  }, [theme, lang]);

  const stageFilePaths = useCallback(
    async (paths, explicitTab) => {
      if (!paths || paths.length === 0) return;

      const rawTarget = explicitTab || tab;
      const targetTab = rawTarget === 'compress' ? 'archive' : rawTarget;
      const firstExt = getExt(paths[0]);

      if (targetTab === 'metadata') {
        setMetadataPath(paths[0]);
        setTab('metadata');
        return;
      }

      if (targetTab === 'image-editor') {
        setImageEditorPath(paths[0]);
        setTab('image-editor');
        return;
      }

      if (targetTab === 'video-trim') {
        setVideoTrimPath(paths[0]);
        setTab('video-trim');
        return;
      }

      if (targetTab === 'qr' && IMAGE_EXTS.has(firstExt)) {
        setQrInputPath(paths[0]);
        setTab('qr');
        return;
      }

      if (targetTab === 'pdf' || firstExt === 'pdf') {
        const pdfPaths = paths.filter((p) => getExt(p) === 'pdf');
        if (pdfPaths.length > 0) {
          const infos = await Promise.all(pdfPaths.map((p) => window.hizli.pdf.inspect(p)));
          setPdfFiles((prev) => {
            const seen = new Set(prev.map((x) => x.path));
            return [...prev, ...infos.filter((x) => !seen.has(x.path))];
          });
          setTab('pdf');
          return;
        }
      }

      if (targetTab === 'archive' || (paths.length === 1 && ARCHIVE_EXTS.has(firstExt) && !explicitTab)) {
        if (paths.length === 1 && ARCHIVE_EXTS.has(firstExt) && !explicitTab) {
          setArchiveInspectPath(paths[0]);
        } else {
          const inspected = await window.hizli.files.inspect(paths);
          const added = paths.map((p) => {
            const hit = inspected.find((x) => x.path === p);
            return hit || { path: p, name: p.split(/[\\/]/).pop() || p, size: 0, isDir: true };
          });
          setArchiveInputFiles((prev) => {
            const seen = new Set(prev.map((x) => x.path));
            return [...prev, ...added.filter((x) => !seen.has(x.path))];
          });
        }
        setTab('archive');
        return;
      }

      const inspected = await window.hizli.files.inspect(paths);
      if (inspected.length === 0) return;

      setStagedFiles((prev) => {
        const existing = new Set(prev.map((x) => x.path));
        return [...prev, ...inspected.filter((x) => !existing.has(x.path))];
      });

      if (targetTab === 'convert') {
        setTab('convert');
      } else if (tab !== 'convert') {
        setTab('convert');
      }
    },
    [tab]
  );

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      const [s, d, j, l, h, maxState, upd] = await Promise.all([
        window.hizli.settings.get(),
        window.hizli.downloads.list(),
        window.hizli.jobs.list(),
        window.hizli.library.list(),
        window.hizli.health.get(),
        window.hizli.window.isMaximized(),
        window.hizli.updater.getState()
      ]);
      if (!active) return;
      setSettings(s);
      setDownloads(d || []);
      setJobs(j || []);
      setLibrary(l || []);
      setBridgeOnline(Boolean(h?.bridge?.listening));
      setIsMaximized(Boolean(maxState));
      setUpdateState(upd || null);
    }

    loadInitial();

    const unsubs = [
      window.hizli.onSettings((s) => setSettings(s)),
      window.hizli.onUpdate((st) => setUpdateState(st)),
      window.hizli.onLibrary((l) => setLibrary(l || [])),
      window.hizli.onNavigate((nextTab) => {
        if (nextTab) setTab(nextTab === 'compress' ? 'archive' : nextTab);
      }),
      window.hizli.onOpenFiles((payload) => {
        if (payload?.paths?.length) {
          stageFilePaths(payload.paths, payload.tab || 'convert');
        }
      }),
      window.hizli.onWindowState((st) => {
        if (st && typeof st.maximized === 'boolean') setIsMaximized(st.maximized);
      }),
      window.hizli.onDownload((item) => {
        setDownloads((prev) => {
          const idx = prev.findIndex((x) => x.id === item.id);
          if (idx === -1) return [item, ...prev];
          const copy = [...prev];
          copy[idx] = item;
          return copy;
        });
      }),
      window.hizli.onDownloadRemoved(({ id }) => {
        setDownloads((prev) => prev.filter((x) => x.id !== id));
      }),
      window.hizli.onDownloadsCleared(() => {
        setDownloads((prev) =>
          prev.filter((x) => x.status === 'downloading' || x.status === 'queued')
        );
      }),
      window.hizli.onJob((job) => {
        setJobs((prev) => {
          const idx = prev.findIndex((x) => x.id === job.id);
          if (idx === -1) return [job, ...prev];
          const copy = [...prev];
          copy[idx] = job;
          return copy;
        });
      }),
      window.hizli.onJobRemoved(({ id }) => {
        setJobs((prev) => prev.filter((x) => x.id !== id));
      }),
      window.hizli.onJobsCleared(() => {
        setJobs((prev) =>
          prev.filter((x) => x.status === 'processing' || x.status === 'queued')
        );
      })
    ];

    return () => {
      active = false;
      unsubs.forEach((fn) => fn && fn());
    };
  }, [stageFilePaths]);

  async function handlePickFiles() {
    const paths = await window.hizli.files.pickFiles();
    await stageFilePaths(paths, 'convert');
  }

  function handleDragOver(e) {
    e.preventDefault();
    if (e.dataTransfer?.types?.includes('Files')) {
      setDraggingOver(true);
    }
  }

  function handleDragLeave(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setDraggingOver(false);
  }

  async function handleDrop(e) {
    e.preventDefault();
    setDraggingOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;
    const paths = files.map((f) => window.hizli.getPathForFile(f)).filter(Boolean);
    await stageFilePaths(paths);
  }

  async function updateSettings(patch) {
    const updated = await window.hizli.settings.update(patch);
    setSettings(updated);
  }

  const activeDownloadsCount = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'queued'
  ).length;
  const activeConvertCount = jobs.filter(
    (j) => j.mode === 'convert' && (j.status === 'processing' || j.status === 'queued')
  ).length;
  const hasUpdateBadge =
    updateState?.status === 'available' || updateState?.status === 'ready';
  const showUpdateBanner =
    updateState &&
    (['downloading', 'verifying', 'ready'].includes(updateState.status) ||
      ((updateState.status === 'available' ||
        (updateState.status === 'error' && updateState.latestVersion)) &&
        dismissedUpdateVersion !== updateState.latestVersion));

  return (
    <div
      className="app-frame"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="titlebar">
        <div className="titlebar-left">
          <FoliaLogo theme={theme} size={20} />
        </div>

        <div className="titlebar-right">
          <button
            type="button"
            className="tb-chip"
            onClick={() => updateSettings({ language: lang === 'tr' ? 'en' : 'tr' })}
          >
            {lang.toUpperCase()}
          </button>

          <button
            type="button"
            className="tb-chip"
            onClick={() => updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            title={t.settings.theme}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>

          <button
            type="button"
            className="win-btn"
            onClick={() => window.hizli.window.minimize()}
            aria-label="Minimize"
          >
            <Minus size={14} />
          </button>

          <button
            type="button"
            className="win-btn"
            onClick={async () => {
              const next = await window.hizli.window.toggleMaximize();
              setIsMaximized(Boolean(next));
            }}
            aria-label="Maximize"
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>

          <button
            type="button"
            className="win-btn close"
            onClick={() => window.hizli.window.close()}
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="rail">
          <div>
            <div className="rail-label">{t.sectionWorkspace}</div>
            <nav className="rail-section">
              <button
                type="button"
                className={`rail-item ${tab === 'downloader' ? 'active' : ''}`}
                onClick={() => setTab('downloader')}
              >
                <span className="rail-item-left">
                  <Download size={15} />
                  {t.nav.downloader}
                </span>
                {activeDownloadsCount > 0 && (
                  <span className="rail-count">{activeDownloadsCount}</span>
                )}
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'convert' ? 'active' : ''}`}
                onClick={() => setTab('convert')}
              >
                <span className="rail-item-left">
                  <ArrowRightLeft size={15} />
                  {t.nav.convert}
                </span>
                {activeConvertCount > 0 && <span className="rail-count">{activeConvertCount}</span>}
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'archive' ? 'active' : ''}`}
                onClick={() => setTab('archive')}
              >
                <span className="rail-item-left">
                  <Archive size={15} />
                  {t.nav.archive}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'image-editor' ? 'active' : ''}`}
                onClick={() => setTab('image-editor')}
              >
                <span className="rail-item-left">
                  <Crop size={15} />
                  {t.nav.imageEditor}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'video-trim' ? 'active' : ''}`}
                onClick={() => setTab('video-trim')}
              >
                <span className="rail-item-left">
                  <Scissors size={15} />
                  {t.nav.videoTrim}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'pdf' ? 'active' : ''}`}
                onClick={() => setTab('pdf')}
              >
                <span className="rail-item-left">
                  <FileText size={15} />
                  {t.nav.pdf}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'qr' ? 'active' : ''}`}
                onClick={() => setTab('qr')}
              >
                <span className="rail-item-left">
                  <QrCode size={15} />
                  {t.nav.qr}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'metadata' ? 'active' : ''}`}
                onClick={() => setTab('metadata')}
              >
                <span className="rail-item-left">
                  <Shield size={15} />
                  {t.nav.metadata}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'library' ? 'active' : ''}`}
                onClick={() => setTab('library')}
              >
                <span className="rail-item-left">
                  <FolderArchive size={15} />
                  {t.nav.library}
                </span>
              </button>
            </nav>

            <div className="rail-divider" />

            <div className="rail-label">{t.sectionSystem}</div>
            <nav className="rail-section">
              <button
                type="button"
                className={`rail-item ${tab === 'health' ? 'active' : ''}`}
                onClick={() => setTab('health')}
              >
                <span className="rail-item-left">
                  <Activity size={15} />
                  {t.nav.health}
                </span>
              </button>

              <button
                type="button"
                className={`rail-item ${tab === 'settings' ? 'active' : ''}`}
                onClick={() => setTab('settings')}
              >
                <span className="rail-item-left">
                  <Settings size={15} />
                  {t.nav.settings}
                </span>
                {hasUpdateBadge && <span className="rail-update-dot" />}
              </button>
            </nav>
          </div>

          <div className="rail-footer">
            <button type="button" className="bridge-btn" onClick={() => setTab('health')}>
              <span className={`status-dot ${bridgeOnline ? 'ok' : 'err'}`} />
              <span>{bridgeOnline ? t.bridgeOnline : t.bridgeOffline}</span>
            </button>
          </div>
        </aside>

        <main className="main-pane">
          {showUpdateBanner && (
            <div className={`update-banner ${updateState.status}`}>
              <div className="update-banner-main">
                <span className="update-banner-icon">
                  {updateState.status === 'ready' ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <ArrowUpCircle size={15} />
                  )}
                </span>
                <div className="update-banner-copy">
                  <div className="update-banner-title">
                    {updateState.status === 'ready' && (
                      <>
                        {t.updater.readyTitle} — <span className="tabular">v{updateState.latestVersion}</span>
                      </>
                    )}
                    {updateState.status === 'downloading' && (
                      <>
                        {t.updater.downloadingTitle}{' '}
                        <span className="tabular">
                          v{updateState.latestVersion} ({updateState.percent || 0}%)
                        </span>
                      </>
                    )}
                    {updateState.status === 'verifying' && t.updater.verifyingTitle}
                    {updateState.status === 'available' && (
                      <>
                        {t.updater.availableTitle}:{' '}
                        <span className="tabular">v{updateState.latestVersion}</span>
                      </>
                    )}
                    {updateState.status === 'error' && (
                      <>
                        {t.updater.errorTitle}: {updateState.error}
                      </>
                    )}
                  </div>
                  {updateState.status === 'downloading' ? (
                    <div className="update-progress-wrap">
                      <div className="update-progress-track">
                        <div
                          className="update-progress-fill"
                          style={{ width: `${updateState.percent || 0}%` }}
                        />
                      </div>
                      <span className="tabular update-progress-meta">
                        {formatBytes(updateState.downloadedBytes)}
                        {updateState.totalBytes ? ` / ${formatBytes(updateState.totalBytes)}` : ''}
                        {updateState.speedBytesPerSec
                          ? ` · ${formatBytes(updateState.speedBytesPerSec)}/s`
                          : ''}
                      </span>
                    </div>
                  ) : (
                    <div className="update-banner-sub">
                      {updateState.status === 'ready'
                        ? t.updater.readySub
                        : updateState.notes || t.updater.availableSub}
                    </div>
                  )}
                </div>
              </div>

              <div className="update-banner-actions">
                {updateState.status === 'available' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => window.hizli.updater.download()}
                  >
                    {t.updater.downloadBtn}
                  </button>
                )}
                {updateState.status === 'downloading' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => window.hizli.updater.cancel()}
                  >
                    {t.updater.cancelBtn}
                  </button>
                )}
                {updateState.status === 'ready' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => window.hizli.updater.install()}
                  >
                    {t.updater.installBtn}
                  </button>
                )}
                {updateState.status === 'error' && updateState.asset?.url && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => window.hizli.updater.download()}
                  >
                    {t.common.retry}
                  </button>
                )}
                {(updateState.releasePageUrl || updateState.asset?.url) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      window.hizli.updater.openReleasePage(
                        updateState.releasePageUrl || updateState.asset?.url
                      )
                    }
                  >
                    <ExternalLink size={12} />
                    {t.updater.openBrowserBtn}
                  </button>
                )}
                {(updateState.status === 'available' || updateState.status === 'error') && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setDismissedUpdateVersion(updateState.latestVersion || 'err')}
                    aria-label={t.updater.dismissBtn}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'downloader' && (
            <DownloaderView
              t={t}
              lang={lang}
              settings={settings}
              downloads={downloads}
              onNavigate={setTab}
              onSendToTool={(toolTab, filePath) => stageFilePaths([filePath], toolTab)}
              openContextMenu={openContextMenu}
              notify={notify}
            />
          )}

          {tab === 'convert' && (
            <ConvertView
              t={t}
              stagedFiles={stagedFiles}
              onPickFiles={handlePickFiles}
              onRemoveStaged={(p) =>
                setStagedFiles((prev) => prev.filter((x) => x.path !== p))
              }
              onClearStaged={() => setStagedFiles([])}
              jobs={jobs}
              openContextMenu={openContextMenu}
              notify={notify}
            />
          )}

          {tab === 'image-editor' && (
            <ImageEditorView
              t={t}
              filePath={imageEditorPath}
              setFilePath={setImageEditorPath}
              notify={notify}
            />
          )}

          {tab === 'video-trim' && (
            <VideoTrimView
              t={t}
              filePath={videoTrimPath}
              setFilePath={setVideoTrimPath}
              notify={notify}
            />
          )}

          {tab === 'pdf' && (
            <PdfView
              t={t}
              pdfFiles={pdfFiles}
              setPdfFiles={setPdfFiles}
              imageFiles={pdfImageFiles}
              setImageFiles={setPdfImageFiles}
              openContextMenu={openContextMenu}
              notify={notify}
            />
          )}

          {tab === 'qr' && (
            <QrView
              t={t}
              qrInputPath={qrInputPath}
              setQrInputPath={setQrInputPath}
              notify={notify}
            />
          )}

          {tab === 'metadata' && (
            <MetadataView
              t={t}
              filePath={metadataPath}
              setFilePath={setMetadataPath}
              notify={notify}
            />
          )}

          {tab === 'archive' && (
            <ArchiveView
              t={t}
              archiveInputFiles={archiveInputFiles}
              setArchiveInputFiles={setArchiveInputFiles}
              archiveInspectPath={archiveInspectPath}
              setArchiveInspectPath={setArchiveInspectPath}
              notify={notify}
            />
          )}

          {tab === 'library' && (
            <LibraryView
              t={t}
              library={library}
              onSendToTool={(toolTab, filePath) => stageFilePaths([filePath], toolTab)}
              openContextMenu={openContextMenu}
            />
          )}

          {tab === 'health' && <HealthView t={t} notify={notify} />}

          {tab === 'settings' && (
            <SettingsView
              t={t}
              settings={settings}
              updateState={updateState}
              onUpdateSettings={updateSettings}
              notify={notify}
            />
          )}
        </main>

        {draggingOver && (
          <div className="drop-overlay">
            <FileUp size={32} style={{ color: 'var(--signal)' }} />
            <div style={{ fontSize: 15, fontWeight: 600 }}>{t.dropAnywhere}</div>
          </div>
        )}
      </div>

      <ContextMenu menu={ctxMenu} onClose={() => setCtxMenu(null)} />

      <div className="toast-stack">
        {toasts.map((item) => (
          <div key={item.id} className={`toast ${item.variant}`}>
            {item.text}
          </div>
        ))}
      </div>
    </div>
  );
}
