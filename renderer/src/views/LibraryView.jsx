import React, { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  FolderOpen,
  ArrowRightLeft,
  Crop,
  Scissors,
  Shield,
  Trash2,
  X,
  MoreHorizontal,
  Film,
  Image as ImageIcon,
  Music,
  FileText,
  Archive
} from 'lucide-react';
import { formatBytes } from '../i18n';
import { PlatformMark, getThumbnailForDownload } from '../components/PlatformMark';

export default function LibraryView({ t, library, onSendToTool, openContextMenu }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return library.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!q) return true;
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.format || '').toLowerCase().includes(q)
      );
    });
  }, [library, query, filter]);

  function buildRowMenu(item) {
    const ext = (item.format || '').toLowerCase();
    const isImg = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp', 'tiff'].includes(ext);
    const isVid = ['mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v'].includes(ext);
    const items = [
      {
        label: t.common.open,
        icon: ExternalLink,
        onClick: () => window.hizli.files.openFile(item.outputPath)
      },
      {
        label: t.common.reveal,
        icon: FolderOpen,
        onClick: () => window.hizli.files.revealInFolder(item.outputPath)
      },
      { type: 'separator' },
      {
        label: t.common.sendConvert,
        icon: ArrowRightLeft,
        onClick: () => onSendToTool('convert', item.outputPath)
      },
      {
        label: t.common.sendZip,
        icon: Archive,
        onClick: () => onSendToTool('archive', item.outputPath)
      }
    ];
    if (isImg) {
      items.push({
        label: t.nav.imageEditor,
        icon: Crop,
        onClick: () => onSendToTool('image-editor', item.outputPath)
      });
    }
    if (isVid) {
      items.push({
        label: t.nav.videoTrim,
        icon: Scissors,
        onClick: () => onSendToTool('video-trim', item.outputPath)
      });
    }
    items.push(
      {
        label: t.nav.metadata,
        icon: Shield,
        onClick: () => onSendToTool('metadata', item.outputPath)
      },
      { type: 'separator' },
      {
        label: t.common.remove,
        icon: X,
        danger: true,
        onClick: () => window.hizli.library.remove(item.id)
      }
    );
    return items;
  }

  return (
    <div className="view-shell">
      <div className="toolbar-band">
        <div className="toolbar-top">
          <div>
            <h2 className="view-title">{t.library.title}</h2>
            <p className="view-sub">{t.library.subtitle}</p>
          </div>
          {library.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => window.hizli.library.clear()}
            >
              <Trash2 size={14} />
              {t.library.clearAll}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div className="url-field" style={{ flex: '1 1 240px', maxWidth: 360 }}>
            <input
              className="input"
              type="text"
              style={{ paddingLeft: 32, paddingRight: 10 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.library.searchPlaceholder}
            />
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, color: 'var(--ink-3)', pointerEvents: 'none' }}
            />
          </div>

          <div className="segmented" style={{ display: 'inline-flex', width: 'auto' }}>
            {['all', 'download', 'photo', 'convert', 'edit', 'pdf', 'qr', 'metadata', 'archive'].map((k) => (
              <button
                key={k}
                type="button"
                className={`seg-btn ${filter === k ? 'active' : ''}`}
                style={{ padding: '0 9px' }}
                onClick={() => setFilter(k)}
              >
                {t.library[k]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="list-viewport">
        {filtered.length === 0 ? (
          <div className="empty-block">{t.library.empty}</div>
        ) : (
          filtered.map((item) => {
            const fmtLower = (item.format || '').toLowerCase();
            const isImgFile = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp'].includes(fmtLower);
            const thumb =
              isImgFile && item.outputPath
                ? window.hizli.mediaUrl(item.outputPath)
                : item.sourceUrl
                ? getThumbnailForDownload({ url: item.sourceUrl })
                : null;

            return (
              <div
                className="media-row"
                key={item.id}
                onContextMenu={(e) => openContextMenu(e, buildRowMenu(item))}
                onDoubleClick={() => window.hizli.files.openFile(item.outputPath)}
              >
                <div className="media-thumb">
                  {thumb ? (
                    <img src={thumb} alt="" loading="lazy" />
                  ) : ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'ico', 'tiff', 'svg'].includes(
                      (item.format || '').toLowerCase()
                    ) ? (
                    <ImageIcon size={16} />
                  ) : ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus'].includes(
                      (item.format || '').toLowerCase()
                    ) ? (
                    <Music size={16} />
                  ) : (item.format || '').toLowerCase() === 'pdf' ? (
                    <FileText size={16} />
                  ) : ['zip', '7z', 'folder'].includes((item.format || '').toLowerCase()) ? (
                    <Archive size={16} />
                  ) : (
                    <Film size={16} />
                  )}
                </div>

                <div className="row-body">
                  <div className="row-title" title={item.outputPath}>
                    {item.title}
                  </div>
                  <div className="row-meta">
                    {item.sourceUrl && <PlatformMark url={item.sourceUrl} />}
                    <span className="fmt-label">{(item.format || '?').toUpperCase()}</span>
                    <span>{t.library[item.kind] || item.kind}</span>
                    {item.outputSize > 0 && (
                      <span className="tabular">{formatBytes(item.outputSize)}</span>
                    )}
                    {item.createdAt && (
                      <span className="tabular">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => window.hizli.files.openFile(item.outputPath)}
                  >
                    {t.common.open}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.common.reveal}
                    onClick={() => window.hizli.files.revealInFolder(item.outputPath)}
                  >
                    <FolderOpen size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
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
