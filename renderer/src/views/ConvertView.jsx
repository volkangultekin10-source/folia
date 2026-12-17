import React, { useMemo, useState, useEffect } from 'react';
import {
  FileUp,
  ArrowRightLeft,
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

const IMAGE_TARGETS = ['webp', 'jpg', 'png', 'pdf', 'avif', 'ico', 'tiff', 'gif'];
const VIDEO_TARGETS = ['mp4', 'webm', 'mkv', 'mov', 'gif', 'mp3', 'm4a', 'wav', 'flac'];
const AUDIO_TARGETS = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus'];

export default function ConvertView({
  t,
  stagedFiles,
  onPickFiles,
  onRemoveStaged,
  onClearStaged,
  jobs,
  openContextMenu,
  notify
}) {
  const convertJobs = useMemo(() => jobs.filter((j) => j.mode === 'convert'), [jobs]);
  const primaryCategory = useMemo(() => {
    const valid = stagedFiles.find((f) => f.category !== 'unsupported');
    return valid ? valid.category : 'image';
  }, [stagedFiles]);

  const [targetFormat, setTargetFormat] = useState('webp');
  const [quality, setQuality] = useState(86);
  const [maxWidth, setMaxWidth] = useState('0');
  const [maxHeight, setMaxHeight] = useState('0');
  const [bitrate, setBitrate] = useState('192k');
  const [pdfPageSize, setPdfPageSize] = useState('a4');
  const [combineToSinglePdf, setCombineToSinglePdf] = useState(true);

  useEffect(() => {
    if (primaryCategory === 'image' && !IMAGE_TARGETS.includes(targetFormat)) {
      setTargetFormat('webp');
    } else if (primaryCategory === 'video' && !VIDEO_TARGETS.includes(targetFormat)) {
      setTargetFormat('mp4');
    } else if (primaryCategory === 'audio' && !AUDIO_TARGETS.includes(targetFormat)) {
      setTargetFormat('mp3');
    }
  }, [primaryCategory]);

  const validFiles = stagedFiles.filter((f) => f.category !== 'unsupported');
  const formatList =
    primaryCategory === 'image'
      ? IMAGE_TARGETS
      : primaryCategory === 'video'
      ? VIDEO_TARGETS
      : AUDIO_TARGETS;

  async function handleStart() {
    if (validFiles.length === 0) return;
    await window.hizli.jobs.enqueue({
      mode: 'convert',
      files: validFiles.map((f) => f.path),
      options: {
        targetFormat,
        quality,
        maxWidth: Number(maxWidth) || 0,
        maxHeight: Number(maxHeight) || 0,
        bitrate,
        pdfPageSize,
        combineToSinglePdf
      }
    });
    onClearStaged();
    notify(`${validFiles.length} dosya sıraya eklendi.`, 'ok');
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
            <h2 className="view-title">{t.convert.title}</h2>
            <p className="view-sub">{t.convert.subtitle}</p>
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
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.convert.dropTitle}</div>
              <div style={{ fontSize: 12 }}>{t.convert.dropSub}</div>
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
                        {f.width > 0 ? ` · ${f.width}×${f.height}` : ''}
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
              {t.convert.jobsTitle} ({convertJobs.length})
            </span>
            {convertJobs.length > 0 && (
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

          {convertJobs.length === 0 ? (
            <div className="empty-block">{t.convert.emptyJobs}</div>
          ) : (
            convertJobs.map((job) => {
              const isRun = job.status === 'processing' || job.status === 'queued';
              const isOk = job.status === 'completed';
              const isErr = job.status === 'error';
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
                        {job.sourceFormat.toUpperCase()} / {job.targetFormat.toUpperCase()}
                      </span>
                      <span>{job.stage}</span>
                      {isRun && <span className="tabular">{job.percent}%</span>}
                      {job.outputSize > 0 && (
                        <span className="tabular">
                          {formatBytes(job.inputSize)} → {formatBytes(job.outputSize)}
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
          <div style={{ fontSize: 13, fontWeight: 600 }}>{t.convert.inspectorTitle}</div>

          <div className="inspector-section">
            <span className="inspector-label">{t.convert.targetFormat}</span>
            <div className="chip-grid">
              {formatList.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  className={`fmt-chip ${targetFormat === fmt ? 'active' : ''}`}
                  onClick={() => setTargetFormat(fmt)}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {primaryCategory === 'image' && targetFormat !== 'ico' && (
            <>
              <div className="inspector-section">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="inspector-label">{t.convert.quality}</span>
                  <span className="tabular" style={{ fontSize: 12 }}>
                    {quality}%
                  </span>
                </div>
                <input
                  type="range"
                  className="range-input"
                  min="20"
                  max="100"
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </div>

              <div className="inspector-section">
                <span className="inspector-label">{t.convert.maxWidth}</span>
                <select
                  className="select"
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(e.target.value)}
                >
                  <option value="0">{t.convert.original}</option>
                  <option value="3840">3840 px (4K)</option>
                  <option value="1920">1920 px (HD)</option>
                  <option value="1280">1280 px</option>
                  <option value="800">800 px</option>
                </select>
              </div>

              {targetFormat === 'pdf' && (
                <>
                  <div className="inspector-section">
                    <span className="inspector-label">{t.convert.pdfPageSize}</span>
                    <select
                      className="select"
                      value={pdfPageSize}
                      onChange={(e) => setPdfPageSize(e.target.value)}
                    >
                      <option value="a4">{t.convert.pdfSizeA4}</option>
                      <option value="fit">{t.convert.pdfSizeFit}</option>
                    </select>
                  </div>

                  {validFiles.length > 1 && (
                    <div className="inspector-section">
                      <label className="checkbox-inline">
                        <input
                          type="checkbox"
                          checked={combineToSinglePdf}
                          onChange={(e) => setCombineToSinglePdf(e.target.checked)}
                        />
                        {t.convert.pdfCombine}
                      </label>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {primaryCategory === 'video' && !AUDIO_TARGETS.includes(targetFormat) && (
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
          )}

          {(primaryCategory === 'audio' || AUDIO_TARGETS.includes(targetFormat)) &&
            targetFormat !== 'wav' &&
            targetFormat !== 'flac' && (
              <div className="inspector-section">
                <span className="inspector-label">{t.convert.bitrate}</span>
                <select
                  className="select"
                  value={bitrate}
                  onChange={(e) => setBitrate(e.target.value)}
                >
                  <option value="320k">320 kbps</option>
                  <option value="256k">256 kbps</option>
                  <option value="192k">192 kbps</option>
                  <option value="128k">128 kbps</option>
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
            <ArrowRightLeft size={15} />
            {t.convert.startBtn} {validFiles.length > 0 ? `(${validFiles.length})` : ''}
          </button>
        </div>
      </aside>
    </div>
  );
}
