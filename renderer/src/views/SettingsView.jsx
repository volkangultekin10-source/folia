import React, { useEffect, useState } from 'react';
import { FolderOpen, RefreshCw, ExternalLink } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function SettingsView({ t, settings, updateState, onUpdateSettings, notify }) {
  const [explorerInstalled, setExplorerInstalled] = useState(false);
  const [feedDraft, setFeedDraft] = useState(settings?.updateFeedUrl || '');

  useEffect(() => {
    window.hizli.system.getExplorerMenu().then((res) => {
      setExplorerInstalled(Boolean(res?.installed));
    });
  }, []);

  useEffect(() => {
    setFeedDraft(settings?.updateFeedUrl || '');
  }, [settings?.updateFeedUrl]);

  if (!settings) return null;

  async function pickDir(field) {
    const chosen = await window.hizli.files.pickFolder(settings[field]);
    if (chosen) {
      await onUpdateSettings({ [field]: chosen });
      notify(t.common.saved, 'ok');
    }
  }

  async function patch(next) {
    await onUpdateSettings(next);
    notify(t.common.saved, 'ok');
  }

  async function toggleExplorerMenu(enabled) {
    const res = await window.hizli.system.setExplorerMenu(enabled);
    setExplorerInstalled(Boolean(res?.installed));
    if (res?.ok) {
      notify(t.common.saved, 'ok');
    } else {
      notify(res?.error || 'Menü güncellenemedi.', 'err');
    }
  }

  async function saveFeedUrl(nextUrl) {
    const clean = String(nextUrl || '').trim();
    if (clean && !/^https?:\/\//i.test(clean)) {
      notify('URL http:// veya https:// ile başlamalıdır.', 'err');
      return;
    }
    await onUpdateSettings({ updateFeedUrl: clean });
    notify(t.common.saved, 'ok');
    await window.hizli.updater.check();
  }

  const updateStatusLabel = (() => {
    const st = updateState?.status;
    if (st === 'checking') return t.updater.checking;
    if (st === 'available') return `${t.updater.availableTitle} (v${updateState.latestVersion})`;
    if (st === 'downloading') return `${t.updater.downloadingTitle} (${updateState.percent || 0}%)`;
    if (st === 'verifying') return t.updater.verifyingTitle;
    if (st === 'ready') return `${t.updater.readyTitle} (v${updateState.latestVersion} · ${t.updater.shaVerified})`;
    if (st === 'up-to-date') return `${t.updater.upToDate} (v${updateState.currentVersion})`;
    if (st === 'error') return updateState?.error || t.updater.errorTitle;
    return updateState?.lastCheckedAt
      ? `${t.updater.lastChecked}: ${new Date(updateState.lastCheckedAt).toLocaleString()}`
      : t.updater.neverChecked;
  })();

  return (
    <div className="view-shell">
      <div className="toolbar-band">
        <div>
          <h2 className="view-title">{t.settings.title}</h2>
          <p className="view-sub">{t.settings.subtitle}</p>
        </div>
      </div>

      <div className="list-viewport">
        <div className="section-band">
          <div className="section-heading">{t.settings.foldersSection}</div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.downloadDir}</div>
            <div className="path-control">
              <input className="input" type="text" readOnly value={settings.downloadDir || ''} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => pickDir('downloadDir')}>
                <FolderOpen size={13} />
                {t.common.browseFolder}
              </button>
            </div>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.settings.photoDir}</div>
              <div className="pref-desc">{t.settings.photoDirDesc}</div>
            </div>
            <div className="path-control">
              <input className="input" type="text" readOnly value={settings.photoDir || ''} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => pickDir('photoDir')}>
                <FolderOpen size={13} />
                {t.common.browseFolder}
              </button>
            </div>
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.exportDir}</div>
            <div className="path-control">
              <input className="input" type="text" readOnly value={settings.exportDir || ''} />
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => pickDir('exportDir')}>
                <FolderOpen size={13} />
                {t.common.browseFolder}
              </button>
            </div>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.settings.saveNextToSource}</div>
              <div className="pref-desc">{t.settings.saveNextToSourceDesc}</div>
            </div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={Boolean(settings.saveNextToSource)}
              onChange={(e) => patch({ saveNextToSource: e.target.checked })}
            />
          </div>
        </div>

        <div className="section-band">
          <div className="section-heading">{t.settings.downloaderSection}</div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.defaultFormat}</div>
            <select
              className="select"
              value={settings.defaultFormat}
              onChange={(e) => patch({ defaultFormat: e.target.value })}
            >
              <option value="mp4">MP4</option>
              <option value="mkv">MKV</option>
              <option value="webm">WebM</option>
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
              <option value="wav">WAV</option>
              <option value="flac">FLAC</option>
            </select>
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.defaultQuality}</div>
            <select
              className="select"
              value={settings.defaultQuality}
              onChange={(e) => patch({ defaultQuality: e.target.value })}
            >
              <option value="best">{t.downloader.bestQuality}</option>
              <option value="2160">4K (2160p)</option>
              <option value="1440">1440p</option>
              <option value="1080">1080p</option>
              <option value="720">720p</option>
              <option value="480">480p</option>
            </select>
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.maxConcurrent}</div>
            <select
              className="select tabular"
              value={settings.maxConcurrent}
              onChange={(e) => patch({ maxConcurrent: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.settings.cookiesBrowser}</div>
              <div className="pref-desc">{t.settings.cookiesDesc}</div>
            </div>
            <select
              className="select"
              value={settings.cookiesBrowser || 'none'}
              onChange={(e) => patch({ cookiesBrowser: e.target.value })}
            >
              <option value="none">{t.downloader.cookiesOff}</option>
              <option value="opera">Opera</option>
              <option value="opera_gx">Opera GX</option>
              <option value="brave">Brave</option>
              <option value="chrome">Google Chrome</option>
              <option value="edge">Microsoft Edge</option>
              <option value="vivaldi">Vivaldi</option>
              <option value="firefox">Firefox</option>
            </select>
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.autoUpdateYtDlp}</div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={Boolean(settings.autoUpdateYtDlp)}
              onChange={(e) => patch({ autoUpdateYtDlp: e.target.checked })}
            />
          </div>
        </div>

        <div className="section-band">
          <div className="section-heading">{t.updater.sectionTitle}</div>

          <div className="pref-row">
            <div>
              <div className="pref-title">
                Folia <span className="tabular">v{updateState?.currentVersion || '3.0.0'}</span>
              </div>
              <div className="pref-desc">{updateStatusLabel}</div>
              {updateState?.notes &&
                (updateState.status === 'available' || updateState.status === 'ready') && (
                  <div className="pref-desc" style={{ marginTop: 4, color: 'var(--ink-2)' }}>
                    {updateState.notes}
                  </div>
                )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {updateState?.status === 'available' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => window.hizli.updater.download()}
                >
                  {t.updater.downloadBtn}
                </button>
              )}
              {updateState?.status === 'downloading' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.updater.cancel()}
                >
                  {t.updater.cancelBtn} (
                  {formatBytes(updateState.downloadedBytes)}
                  {updateState.totalBytes ? ` / ${formatBytes(updateState.totalBytes)}` : ''})
                </button>
              )}
              {updateState?.status === 'ready' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => window.hizli.updater.install()}
                >
                  {t.updater.installBtn}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={
                  updateState?.status === 'checking' ||
                  updateState?.status === 'downloading' ||
                  updateState?.status === 'verifying'
                }
                onClick={() => window.hizli.updater.check()}
              >
                <RefreshCw size={13} />
                {t.updater.checkBtn}
              </button>
              {(updateState?.releasePageUrl || updateState?.asset?.url) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    window.hizli.updater.openReleasePage(
                      updateState.releasePageUrl || updateState.asset?.url
                    )
                  }
                >
                  <ExternalLink size={13} />
                  {t.updater.openBrowserBtn}
                </button>
              )}
            </div>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.updater.autoCheck}</div>
              <div className="pref-desc">{t.updater.autoCheckDesc}</div>
            </div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={settings.autoCheckUpdates !== false}
              onChange={(e) => patch({ autoCheckUpdates: e.target.checked })}
            />
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.updater.feedUrlLabel}</div>
              <div className="pref-desc">{t.updater.feedUrlDesc}</div>
            </div>
            <div className="path-control">
              <input
                className="input"
                type="url"
                placeholder={t.updater.feedDefaultPlaceholder}
                value={feedDraft}
                onChange={(e) => setFeedDraft(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => saveFeedUrl(feedDraft)}
              >
                {t.updater.saveUrlBtn}
              </button>
              {feedDraft && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setFeedDraft('');
                    saveFeedUrl('');
                  }}
                >
                  {t.updater.resetUrlBtn}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="section-band">
          <div className="section-heading">{t.settings.integrationSection}</div>

          <div className="pref-row">
            <div>
              <div className="pref-title">{t.settings.explorerMenu}</div>
              <div className="pref-desc">{t.settings.explorerMenuDesc}</div>
            </div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={explorerInstalled}
              onChange={(e) => toggleExplorerMenu(e.target.checked)}
            />
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.minimizeToTray}</div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={Boolean(settings.minimizeToTray)}
              onChange={(e) => patch({ minimizeToTray: e.target.checked })}
            />
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.startWithWindows}</div>
            <input
              type="checkbox"
              style={{ width: 16, height: 16, accentColor: 'var(--signal)' }}
              checked={Boolean(settings.startWithWindows)}
              onChange={(e) => patch({ startWithWindows: e.target.checked })}
            />
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.language}</div>
            <div className="segmented" style={{ width: 160 }}>
              <button
                type="button"
                className={`seg-btn ${settings.language !== 'en' ? 'active' : ''}`}
                onClick={() => patch({ language: 'tr' })}
              >
                Türkçe
              </button>
              <button
                type="button"
                className={`seg-btn ${settings.language === 'en' ? 'active' : ''}`}
                onClick={() => patch({ language: 'en' })}
              >
                English
              </button>
            </div>
          </div>

          <div className="pref-row">
            <div className="pref-title">{t.settings.theme}</div>
            <div className="segmented" style={{ width: 160 }}>
              <button
                type="button"
                className={`seg-btn ${settings.theme !== 'light' ? 'active' : ''}`}
                onClick={() => patch({ theme: 'dark' })}
              >
                {t.settings.themeDark}
              </button>
              <button
                type="button"
                className={`seg-btn ${settings.theme === 'light' ? 'active' : ''}`}
                onClick={() => patch({ theme: 'light' })}
              >
                {t.settings.themeLight}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
