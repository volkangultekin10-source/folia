import React, { useState } from 'react';
import {
  Download,
  Clipboard,
  FolderOpen,
  Trash2,
  X,
  RotateCcw,
  ExternalLink,
  MoreHorizontal,
  ArrowRightLeft,
  Archive,
  Scissors,
  Copy,
  Film,
  Image as ImageIcon,
  Crop,
  Shield
} from 'lucide-react';
import { formatBytes, formatDuration } from '../i18n';
import {
  PlatformMark,
  getDomainLabel,
  getThumbnailForDownload
} from '../components/PlatformMark';

const VIDEO_FORMATS = ['mp4', 'mkv', 'webm'];
const AUDIO_FORMATS = ['mp3', 'm4a', 'wav', 'flac'];
const PHOTO_FORMATS = ['photo', 'jpg', 'png', 'webp'];

function looksLikeImageUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    const p = (u.pathname || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(p)) return true;
    const hostPath = `${u.hostname}${p}`.toLowerCase();
    return (
      hostPath.includes('pbs.twimg.com/media/') ||
      hostPath.includes('images.unsplash.com/') ||
      hostPath.includes('i.imgur.com/') ||
      hostPath.includes('i.redd.it/')
    );
  } catch (_) {
    return false;
  }
}

export default function DownloaderView({
  t,
  lang,
  settings,
  downloads,
  onNavigate,
  onSendToTool,
  openContextMenu,
  notify
}) {
  const [url, setUrl] = useState('');
  const [format, setFormat] = useState(settings?.defaultFormat || 'mp4');
  const [quality, setQuality] = useState(settings?.defaultQuality || 'best');
  const [subtitles, setSubtitles] = useState(false);
  const [busy, setBusy] = useState(false);

  const isAudio = AUDIO_FORMATS.includes(format);
  const isPhoto = PHOTO_FORMATS.includes(format);
  const cookiesOn = settings?.cookiesBrowser && settings.cookiesBrowser !== 'none';

  function applyUrlInput(nextVal) {
    setUrl(nextVal);
    if (!PHOTO_FORMATS.includes(format) && looksLikeImageUrl(nextVal)) {
      setFormat('photo');
    }
  }

  async function handlePaste() {
    const text = (await window.hizli.files.readClipboardText()).trim();
    if (text) applyUrlInput(text);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy(true);
    try {
      await window.hizli.downloads.enqueue({
        url: url.trim(),
        format,
        quality,
        subtitles
      });
      setUrl('');
    } catch (err) {
      notify(err.message || 'İndirme başlatılamadı.', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickUpdate() {
    try {
      notify(t.health.updating, 'info');
      await window.hizli.health.updateYtDlp();
      notify('yt-dlp güncellendi.', 'ok');
    } catch (err) {
      notify(err.message, 'err');
    }
  }

  function buildRowMenu(item) {
    const isOk = item.status === 'completed';
    const isRunning = item.status === 'downloading' || item.status === 'queued';
    const items = [];

    if (isOk && item.filepath) {
      items.push({
        label: t.common.open,
        icon: ExternalLink,
        onClick: () => window.hizli.files.openFile(item.filepath)
      });
      items.push({
        label: t.common.reveal,
        icon: FolderOpen,
        onClick: () => window.hizli.downloads.openFolder(item.id)
      });
      items.push({ type: 'separator' });
      items.push({
        label: t.common.sendConvert,
        icon: ArrowRightLeft,
        onClick: () => onSendToTool('convert', item.filepath)
      });
      items.push({
        label: t.common.sendZip,
        icon: Archive,
        onClick: () => onSendToTool('archive', item.filepath)
      });
      if (item.kind === 'photo' || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'].includes((item.format || '').toLowerCase())) {
        items.push({
          label: t.nav.imageEditor,
          icon: Crop,
          onClick: () => onSendToTool('image-editor', item.filepath)
        });
        items.push({
          label: t.nav.metadata,
          icon: Shield,
          onClick: () => onSendToTool('metadata', item.filepath)
        });
      } else if (['mp4', 'mkv', 'webm', 'mov'].includes((item.format || '').toLowerCase())) {
        items.push({
          label: t.nav.videoTrim,
          icon: Scissors,
          onClick: () => onSendToTool('video-trim', item.filepath)
        });
      }
      items.push({ type: 'separator' });
    }

    items.push({
      label: t.common.copyUrl,
      icon: Copy,
      onClick: async () => {
        await window.hizli.files.copyText(item.url);
        notify(t.common.copied, 'ok');
      }
    });

    if (!isRunning) {
      items.push({
        label: t.common.retry,
        icon: RotateCcw,
        onClick: () => window.hizli.downloads.retry(item.id)
      });
    }

    items.push({ type: 'separator' });
    items.push({
      label: isRunning ? t.common.cancel : t.common.remove,
      icon: X,
      danger: true,
      onClick: () => window.hizli.downloads.cancelOrRemove(item.id)
    });

    return items;
  }

  return (
    <div className="view-shell">
      <div className="toolbar-band">
        <div className="toolbar-top">
          <div>
            <h2 className="view-title">{t.downloader.title}</h2>
            <p className="view-sub">{t.downloader.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => window.hizli.downloads.openFolder(null, 'video')}
            >
              <FolderOpen size={14} />
              {t.common.openVideoFolder}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => window.hizli.downloads.openFolder(null, 'photo')}
            >
              <ImageIcon size={14} />
              {t.common.openPhotoFolder}
            </button>
            {downloads.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => window.hizli.downloads.clearFinished()}
              >
                <Trash2 size={14} />
                {t.common.clearFinished}
              </button>
            )}
          </div>
        </div>

        <form className="dl-command" onSubmit={handleSubmit}>
          <div className="url-field">
            <input
              className="input"
              type="url"
              value={url}
              onChange={(e) => applyUrlInput(e.target.value)}
              placeholder={t.downloader.urlPlaceholder}
              required
            />
            <button type="button" className="inline-paste" onClick={handlePaste}>
              <Clipboard size={12} />
              {t.common.paste}
            </button>
          </div>

          <select
            className="select"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            aria-label="Format"
          >
            <optgroup label="Video">
              {VIDEO_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </optgroup>
            <optgroup label="Audio">
              {AUDIO_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </optgroup>
            <optgroup label={t.downloader.photoGroup}>
              <option value="photo">{t.downloader.photoOriginal}</option>
              <option value="jpg">JPG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
            </optgroup>
          </select>

          <select
            className="select"
            value={quality}
            onChange={(e) => setQuality(e.target.value)}
            disabled={isAudio || isPhoto}
            aria-label="Quality"
          >
            <option value="best">{t.downloader.bestQuality}</option>
            <option value="2160">4K (2160p)</option>
            <option value="1440">1440p</option>
            <option value="1080">1080p</option>
            <option value="720">720p</option>
            <option value="480">480p</option>
          </select>

          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Download size={15} />
            {t.downloader.downloadBtn}
          </button>
        </form>
      </div>

      <div className="sub-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <label className="checkbox-inline">
            <input
              type="checkbox"
              checked={subtitles}
              onChange={(e) => setSubtitles(e.target.checked)}
              disabled={isAudio || isPhoto}
            />
            {t.downloader.subtitles}
          </label>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ height: 22, padding: '0 6px' }}
            onClick={() => onNavigate('settings')}
          >
            {cookiesOn
              ? `${t.downloader.cookiesActive}: ${settings.cookiesBrowser.replace('_', ' ')}`
              : t.downloader.cookiesOff}
          </button>
        </div>
        <span
          className="tabular"
          style={{ fontSize: 11.5, color: 'var(--ink-3)', maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          title={isPhoto ? settings?.photoDir : settings?.downloadDir}
        >
          {isPhoto ? t.downloader.saveTargetPhoto : t.downloader.saveTargetVideo}:{' '}
          {isPhoto ? settings?.photoDir : settings?.downloadDir}
        </span>
      </div>

      <div className="list-viewport">
        {downloads.length === 0 ? (
          <div className="empty-block">
            <Download size={24} strokeWidth={1.5} />
            <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.downloader.emptyTitle}</div>
            <div style={{ maxWidth: 440 }}>{t.downloader.emptySub}</div>
          </div>
        ) : (
          downloads.map((item) => {
            const pct = item.status === 'completed' ? 100 : item.percent || 0;
            const isRunning = item.status === 'downloading' || item.status === 'queued';
            const isErr = item.status === 'error';
            const isOk = item.status === 'completed';
            const isPhotoItem =
              item.kind === 'photo' ||
              ['photo', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'].includes(
                (item.format || '').toLowerCase()
              );
            const thumb =
              isPhotoItem && isOk && item.filepath
                ? window.hizli.mediaUrl(item.filepath)
                : getThumbnailForDownload(item);
            const domain = getDomainLabel(item.url);

            const errText =
              lang === 'en'
                ? item.errorInfo?.messageEn || item.error
                : item.errorInfo?.messageTr || item.error;

            return (
              <div
                className="media-row"
                key={item.id}
                onContextMenu={(e) => openContextMenu(e, buildRowMenu(item))}
                onDoubleClick={() => isOk && item.filepath && window.hizli.files.openFile(item.filepath)}
              >
                <div className="media-thumb">
                  {thumb ? (
                    <img src={thumb} alt="" loading="lazy" />
                  ) : isPhotoItem ? (
                    <ImageIcon size={16} />
                  ) : (
                    <Film size={16} />
                  )}
                </div>

                <div className="row-body">
                  <div className="row-title" title={item.title}>
                    {item.title}
                  </div>
                  <div className="row-meta">
                    <PlatformMark url={item.url} />
                    <span>{domain}</span>
                    <span className={`fmt-label ${isOk ? 'ok' : isErr ? 'err' : ''}`}>
                      {(item.format || 'mp4').toUpperCase()}
                    </span>
                    {item.duration > 0 && (
                      <span className="tabular">{formatDuration(item.duration)}</span>
                    )}
                    {item.fileSize > 0 && (
                      <span className="tabular">{formatBytes(item.fileSize)}</span>
                    )}
                    <span>{item.stage || item.status}</span>
                    {isRunning && <span className="tabular">{pct}%</span>}
                    {item.speed && <span className="tabular">{item.speed}</span>}
                    {item.eta && <span className="tabular">ETA {item.eta}</span>}
                  </div>

                  {isRunning && (
                    <div className="progress-line">
                      <div className="progress-line-fill" style={{ width: `${pct}%` }} />
                    </div>
                  )}

                  {isErr && errText && (
                    <div className="inline-error">
                      <span>{errText}</span>
                      {item.errorInfo?.suggestedAction === 'cookies' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onNavigate('settings')}
                        >
                          {t.downloader.fixCookies}
                        </button>
                      )}
                      {item.errorInfo?.suggestedAction === 'update' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleQuickUpdate}
                        >
                          {t.downloader.fixUpdate}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="row-actions">
                  {isOk && item.filepath && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => window.hizli.files.openFile(item.filepath)}
                      >
                        {t.common.open}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title={t.common.reveal}
                        onClick={() => window.hizli.downloads.openFolder(item.id)}
                      >
                        <FolderOpen size={14} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title="Menü"
                    onClick={(e) => openContextMenu(e, buildRowMenu(item))}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
