import React, { useEffect, useState } from 'react';
import { Shield, FileSearch, Plus, FolderOpen, ExternalLink } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function MetadataView({ t, filePath, setFilePath, notify }) {
  const [info, setInfo] = useState(null);
  const [stripped, setStripped] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!filePath) return;
    loadFile(filePath);
  }, [filePath]);

  async function loadFile(targetPath) {
    setStripped(null);
    try {
      const data = await window.hizli.metadata.inspect(targetPath);
      setInfo(data);
    } catch (err) {
      notify(err.message, 'err');
    }
  }

  async function pickFile() {
    const paths = await window.hizli.files.pickFiles([
      {
        name: 'Görsel / Video / Ses / PDF',
        extensions: [
          'png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff',
          'mp4', 'mkv', 'mov', 'webm', 'mp3', 'm4a', 'wav', 'flac',
          'pdf'
        ]
      }
    ]);
    if (paths && paths[0]) {
      setFilePath(paths[0]);
      await loadFile(paths[0]);
    }
  }

  async function handleStrip() {
    if (!info?.path) return;
    setBusy(true);
    try {
      const res = await window.hizli.metadata.strip(info.path);
      setStripped(res);
      notify(t.metadata.strippedDone, 'ok');
    } catch (err) {
      notify(err.message, 'err');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.metadata.title}</h2>
            <p className="view-sub">{t.metadata.subtitle}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={pickFile}>
            <Plus size={14} />
            {t.common.browse}
          </button>
        </div>

        <div className="canvas-body">
          {!info ? (
            <div className="staged-Area-empty" onClick={pickFile}>
              <FileSearch size={24} strokeWidth={1.5} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.metadata.dropTitle}</div>
              <div style={{ fontSize: 12 }}>{t.metadata.dropSub}</div>
            </div>
          ) : (
            <>
              <div className="sub-bar">
                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{info.name}</span>
                <span className={`fmt-label ${info.hasSensitiveMetadata ? 'err' : 'ok'}`}>
                  {info.hasSensitiveMetadata ? t.metadata.sensitiveYes : t.metadata.sensitiveNo}
                </span>
              </div>

              <div className="sub-bar" style={{ background: 'transparent' }}>
                <span>{t.metadata.technicalTitle}</span>
                <span className="tabular">{formatBytes(info.size)}</span>
              </div>
              <div className="kv-table">
                {info.technical.map((row) => (
                  <div className="kv-row" key={row.key}>
                    <span className="kv-key">{row.key}</span>
                    <span className="kv-val tabular">{row.value}</span>
                  </div>
                ))}
              </div>

              <div className="sub-bar" style={{ background: 'transparent' }}>
                <span>
                  {t.metadata.metaTitle} ({info.metadata.length})
                </span>
              </div>
              {info.metadata.length === 0 ? (
                <div className="empty-block">{t.metadata.noMeta}</div>
              ) : (
                <div className="kv-table">
                  {info.metadata.map((row, idx) => (
                    <div className="kv-row" key={row.key + idx}>
                      <span className="kv-key">{row.key}</span>
                      <span className="kv-val">{row.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          <div style={{ fontSize: 13, fontWeight: 600 }}>{t.metadata.title}</div>
          {info && (
            <div className="inspector-section">
              <span className="inspector-label">{info.ext.toUpperCase()}</span>
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                {info.hasSensitiveMetadata ? t.metadata.sensitiveYes : t.metadata.sensitiveNo}
              </div>
            </div>
          )}

          {stripped && (
            <div className="inspector-section">
              <span className="fmt-label ok" style={{ alignSelf: 'flex-start' }}>
                {t.metadata.strippedDone}
              </span>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', wordBreak: 'break-all' }}>
                {stripped.outputPath}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.openFile(stripped.outputPath)}
                >
                  <ExternalLink size={13} />
                  {t.common.open}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.revealInFolder(stripped.outputPath)}
                >
                  <FolderOpen size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="inspector-foot">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={!info || busy}
            onClick={handleStrip}
          >
            <Shield size={15} />
            {t.metadata.stripBtn}
          </button>
        </div>
      </aside>
    </div>
  );
}
