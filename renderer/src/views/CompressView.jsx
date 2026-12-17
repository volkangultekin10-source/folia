import React, { useMemo, useState } from 'react';
import {
  FileUp,
  Minimize2,
  Film,
  Music,
  Image as ImageIcon,
  FolderOpen,
  ExternalLink,
  X,
  Plus,
  Trash2,
  MoreHorizontal
} from 'lucide-react';
import { formatBytes, formatDuration } from '../i18n';

export default function CompressView({
  t,
  stagedFiles,
  onPickFiles,
  onRemoveStaged,
  onClearStaged,
  jobs,
  openContextMenu,
  notify
}) {
  const compressJobs = useMemo(() => jobs.filter((j) => j.mode === 'compress'), [jobs]);
  const primaryCategory = useMemo(() => {
    const valid = stagedFiles.find((f) => f.category !== 'unsupported');
    return valid ? valid.category : 'image';
  }, [stagedFiles]);

  const [mode, setMode] = useState('quality'); // 'quality' | 'target'
  const [imageQuality, setImageQuality] = useState(72);
  const [imageFormat, setImageFormat] = useState('auto');
  const [targetKB, setTargetKB] = useState(350);
  const [videoPreset, setVideoPreset] = useState('balanced');
  const [targetMB, setTargetMB] = useState(20);
  const [maxHeight, setMaxHeight] = useState('0');
  const [audioBitrate, setAudioBitrate] = useState('128k');

  const validFiles = stagedFiles.filter((f) => f.category !== 'unsupported');

  async function handleStart() {
    if (validFiles.length === 0) return;

    await window.hizli.jobs.enqueue({
      mode: 'compress',
      files: validFiles.map((f) => f.path),
      options: {
        targetFormat: primaryCategory === 'image' ? imageFormat : 'auto',
        quality: imageQuality,
        targetSizeKB: primaryCategory === 'image' && mode === 'target' ? Number(targetKB) : 0,
        preset: videoPreset,
        targetSizeMB: primaryCategory === 'video' && mode === 'target' ? Number(targetMB) : 0,
        maxHeight: Number(maxHeight) || 0,
        bitrate: audioBitrate
      }
    });
    onClearStaged();
    notify(`${validFiles.length} dosya sıkıştırma kuyruğuna alındı.`, 'ok');
  }

  function buildJobMenu(job) {
    const items = [];
    if (job.status === 'completed' && job.outputPath) {
      items.push({
        label: t.common.open,
        icon: ExternalLink,
        onClick: () => window.hizli.files.openFile(job.outputPath)
      });
      items.push({
        label: t.common.reveal,
        icon: FolderOpen,
        onClick: () => window.hizli.files.revealInFolder(job.outputPath)
      });
      items.push({ type: 'separator' });
    }
    items.push({
      label: job.status === 'processing' ? t.common.cancel : t.common.remove,
      icon: X,
      danger: true,
      onClick: () => window.hizli.jobs.cancelOrRemove(job.id)
    });
    return items;
  }

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.compress.title}</h2>
            <p className="view-sub">{t.compress.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onPickFiles}>
              <Plus size={14} />
              {t.common.browse}
            </button>
            {stagedFiles.length > 0 && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClearStaged}>
                {t.common.clearList}
              </button>
            )}
          </div>
        </div>

        <div className="canvas-body">
          {stagedFiles.length === 0 ? (
            <div className="staged-Area-empty" onClick={onPickFiles}>
              <FileUp size={24} strokeWidth={1.5} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.compress.dropTitle}</div>
              <div style={{ fontSize: 12 }}>{t.compress.dropSub}</div>
            </div>
          ) : (
            <div className="staged-area">
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginBottom: 10 }}>
                <span className="tabular">{stagedFiles.length}</span> {t.convert.stagedCount}
              </div>
              <div className="preview-grid">
                {stagedFiles.map((f) => (
                  <div className="preview-tile" key={f.path}>
                    <button
                      type="button"
                      className="tile-remove"
                      onClick={() => onRemoveStaged(f.path)}
                    >
                      <X size={12} />
                    </button>
                    <div className="preview-media">
                      {f.thumbnail ? (
                        <img src={f.thumbnail} alt="" />
                      ) : f.category === 'video' ? (
                        <Film size={22} />
                      ) : f.category === 'audio' ? (
                        <Music size={22} />
                      ) : (
                        <ImageIcon size={22} />
                      )}
                    </div>
                    <div className="preview-foot">
                      <div className="preview-name" title={f.name}>
                        {f.name}
                      </div>
                      <div className="preview-meta tabular">
                        {f.ext.toUpperCase()} · {formatBytes(f.size)}
                        {f.duration > 0 ? ` · ${formatDuration(f.duration)}` : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sub-bar">
            <span>
              {t.compress.jobsTitle} ({compressJobs.length})
            </span>
            {compressJobs.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ height: 22 }}
                onClick={() => window.hizli.jobs.clearFinished()}
              >
                <Trash2 size={12} />
                {t.common.clearFinished}
              </button>
            )}
          </div>

          {compressJobs.length === 0 ? (
            <div className="empty-block">{t.compress.emptyJobs}</div>
          ) : (
            compressJobs.map((job) => {
              const isRun = job.status === 'processing' || job.status === 'queued';
              const isOk = job.status === 'completed';
              const isErr = job.status === 'error';
              const savedPct =
                isOk && job.inputSize > 0 && job.outputSize > 0
                  ? Math.round((1 - job.outputSize / job.inputSize) * 100)
                  : null;

              return (
                <div
                  className="media-row"
                  key={job.id}
                  onContextMenu={(e) => openContextMenu(e, buildJobMenu(job))}
                  onDoubleClick={() => isOk && job.outputPath && window.hizli.files.openFile(job.outputPath)}
                >
                  <div className="row-body">
                    <div className="row-title">{job.title}</div>
                    <div className="row-meta">
                      <span className={`fmt-label ${isOk ? 'ok' : isErr ? 'err' : ''}`}>
                        {job.targetFormat.toUpperCase()}
                      </span>
                      <span>{job.stage}</span>
                      {isRun && <span className="tabular">{job.percent}%</span>}
                      {isOk && job.outputSize > 0 && (
                        <span className="tabular">
                          {formatBytes(job.inputSize)} → {formatBytes(job.outputSize)}
                          {savedPct !== null
                            ? ` (${savedPct > 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`})`
                            : ''}
                        </span>
                      )}
                    </div>
                    {isRun && (
                      <div className="progress-line">
                        <div className="progress-line-fill" style={{ width: `${job.percent || 0}%` }} />
                      </div>
                    )}
                    {isErr && job.error && <div className="inline-error">{job.error}</div>}
                  </div>

                  <div className="row-actions">
                    {isOk && job.outputPath && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => window.hizli.files.openFile(job.outputPath)}
                        >
                          {t.common.open}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => window.hizli.files.revealInFolder(job.outputPath)}
                        >
                          <FolderOpen size={14} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={(e) => openContextMenu(e, buildJobMenu(job))}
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

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          <div style={{ fontSize: 13, fontWeight: 600 }}>{t.compress.inspectorTitle}</div>

          {primaryCategory !== 'audio' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.compress.mode}</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${mode === 'quality' ? 'active' : ''}`}
                  onClick={() => setMode('quality')}
                >
                  {t.compress.byQuality}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${mode === 'target' ? 'active' : ''}`}
                  onClick={() => setMode('target')}
                >
                  {t.compress.byTargetSize}
                </button>
              </div>
            </div>
          )}

          {primaryCategory === 'image' && (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.compress.format}</span>
                <select
                  className="select"
                  value={imageFormat}
                  onChange={(e) => setImageFormat(e.target.value)}
                >
                  <option value="auto">{t.compress.autoFormat}</option>
                  <option value="webp">WebP</option>
                  <option value="jpg">JPG</option>
                  <option value="avif">AVIF</option>
                  <option value="png">PNG</option>
                </select>
              </div>

              {mode === 'quality' ? (
                <div className="inspector-section">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="inspector-label">{t.convert.quality}</span>
                    <span className="tabular" style={{ fontSize: 12 }}>
                      {imageQuality}%
                    </span>
                  </div>
                  <input
                    type="range"
                    className="range-input"
                    min="15"
                    max="95"
                    value={imageQuality}
                    onChange={(e) => setImageQuality(Number(e.target.value))}
                  />
                </div>
              ) : (
                <div className="inspector-section">
                  <span className="inspector-label">{t.compress.targetKB}</span>
                  <input
                    type="number"
                    min="20"
                    max="50000"
                    className="input tabular"
                    value={targetKB}
                    onChange={(e) => setTargetKB(e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          {primaryCategory === 'video' && (
            <>
              {mode === 'quality' ? (
                <div className="inspector-section">
                  <span className="inspector-label">{t.compress.preset}</span>
                  <select
                    className="select"
                    value={videoPreset}
                    onChange={(e) => setVideoPreset(e.target.value)}
                  >
                    <option value="light">{t.compress.presetLight}</option>
                    <option value="balanced">{t.compress.presetBalanced}</option>
                    <option value="aggressive">{t.compress.presetAggressive}</option>
                  </select>
                </div>
              ) : (
                <div className="inspector-section">
                  <span className="inspector-label">{t.compress.targetMB}</span>
                  <input
                    type="number"
                    min="1"
                    max="4000"
                    className="input tabular"
                    value={targetMB}
                    onChange={(e) => setTargetMB(e.target.value)}
                  />
                </div>
              )}

              <div className="inspector-section">
                <span className="inspector-label">{t.convert.maxResolution}</span>
                <select
                  className="select"
                  value={maxHeight}
                  onChange={(e) => setMaxHeight(e.target.value)}
                >
                  <option value="0">{t.convert.original}</option>
                  <option value="1080">1080p</option>
                  <option value="720">720p</option>
                  <option value="480">480p</option>
                </select>
              </div>
            </>
          )}

          {primaryCategory === 'audio' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.convert.bitrate}</span>
              <select
                className="select"
                value={audioBitrate}
                onChange={(e) => setAudioBitrate(e.target.value)}
              >
                <option value="192k">192 kbps</option>
                <option value="128k">128 kbps</option>
                <option value="96k">96 kbps</option>
                <option value="64k">64 kbps</option>
              </select>
            </div>
          )}
        </div>

        <div className="inspector-foot">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={validFiles.length === 0}
            onClick={handleStart}
          >
            <Minimize2 size={15} />
            {t.compress.startBtn} {validFiles.length > 0 ? `(${validFiles.length})` : ''}
          </button>
        </div>
      </aside>
    </div>
  );
}
