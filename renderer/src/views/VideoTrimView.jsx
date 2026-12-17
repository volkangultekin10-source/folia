import React, { useEffect, useRef, useState } from 'react';
import {
  Scissors,
  Play,
  Pause,
  Plus,
  Film,
  ExternalLink,
  FolderOpen,
  SkipBack,
  SkipForward,
  X
} from 'lucide-react';
import { formatBytes, formatDuration } from '../i18n';

const CLIP_PRESETS = [5, 10, 15, 30];

function mergeCutList(ranges, total) {
  const norm = ranges
    .map((r) => ({
      startSec: Math.max(0, Math.min(total, Number(r.startSec) || 0)),
      endSec: Math.max(0, Math.min(total, Number(r.endSec) || 0))
    }))
    .filter((r) => r.endSec - r.startSec > 0.05)
    .sort((a, b) => a.startSec - b.startSec);

  const merged = [];
  for (const r of norm) {
    const prev = merged[merged.length - 1];
    if (prev && r.startSec <= prev.endSec + 0.05) {
      prev.endSec = Math.max(prev.endSec, r.endSec);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

function computeRemainingSummary(total, ranges) {
  if (!total || total <= 0.05) return { remainingSec: 0, segmentsCount: 0 };
  const merged = mergeCutList(ranges, total);
  if (merged.length === 0) return { remainingSec: total, segmentsCount: 1 };

  let cursor = 0;
  let keptCount = 0;
  let keptDur = 0;
  for (const cut of merged) {
    if (cut.startSec - cursor >= 0.05) {
      keptCount += 1;
      keptDur += cut.startSec - cursor;
    }
    cursor = Math.max(cursor, cut.endSec);
  }
  if (total - cursor >= 0.05) {
    keptCount += 1;
    keptDur += total - cursor;
  }
  return {
    remainingSec: Math.round(keptDur * 10) / 10,
    segmentsCount: keptCount
  };
}

export default function VideoTrimView({ t, filePath, setFilePath, notify }) {
  const videoRef = useRef(null);
  const timelineRef = useRef(null);
  const draggingRef = useRef(null);

  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playingRange, setPlayingRange] = useState(false);
  const [action, setAction] = useState('keep'); // keep | cutout
  const [cutRanges, setCutRanges] = useState([]);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [mode, setMode] = useState('precise'); // precise | fast | gif
  const [mute, setMute] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    setDuration(0);
    setCurrentTime(0);
    setPlaying(false);
    setPlayingRange(false);
    setStartSec(0);
    setEndSec(0);
    setCutRanges([]);
    setResult(null);
  }, [filePath]);

  async function pickVideo() {
    const paths = await window.hizli.files.pickFiles([
      { name: 'Videolar', extensions: ['mp4', 'mkv', 'mov', 'webm', 'avi', 'm4v'] }
    ]);
    if (paths && paths[0]) setFilePath(paths[0]);
  }

  function onLoadedMetadata() {
    const v = videoRef.current;
    if (!v) return;
    const dur = Math.max(0.5, v.duration || 0);
    setDuration(dur);
    setStartSec(0);
    setEndSec(Math.round(dur * 10) / 10);
  }

  function getActiveCutRanges() {
    if (cutRanges.length > 0) return cutRanges;
    if (endSec > startSec + 0.05) return [{ startSec, endSec }];
    return [];
  }

  function onTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (!playingRange) return;

    if (action === 'cutout') {
      const merged = mergeCutList(getActiveCutRanges(), duration);
      const inside = merged.find(
        (c) => v.currentTime >= c.startSec && v.currentTime < c.endSec - 0.04
      );
      if (inside) {
        if (inside.endSec >= duration - 0.08) {
          v.pause();
          setPlayingRange(false);
          setPlaying(false);
        } else {
          v.currentTime = inside.endSec;
        }
      }
      return;
    }

    if (v.currentTime >= endSec) {
      v.pause();
      setPlayingRange(false);
      setPlaying(false);
    }
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    setPlayingRange(false);
    if (v.paused) {
      v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  function seekTo(sec) {
    const v = videoRef.current;
    if (!v || !duration) return;
    const clamped = Math.max(0, Math.min(duration, sec));
    v.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function togglePlayRange() {
    const v = videoRef.current;
    if (!v) return;
    if (playingRange) {
      v.pause();
      setPlayingRange(false);
      setPlaying(false);
      return;
    }

    if (action === 'cutout') {
      const merged = mergeCutList(getActiveCutRanges(), duration);
      let startAt = 0;
      if (merged[0] && merged[0].startSec <= 0.05) {
        startAt = merged[0].endSec;
      }
      v.currentTime = Math.min(duration, startAt);
      setPlayingRange(true);
      v.play();
      setPlaying(true);
      return;
    }

    v.currentTime = startSec;
    setPlayingRange(true);
    v.play();
    setPlaying(true);
  }

  function applyClipLength(secLen) {
    if (!duration) return;
    const len = Math.max(0.5, Number(secLen) || 5);
    const nextEnd = Math.min(duration, Math.round((startSec + len) * 10) / 10);
    if (nextEnd <= startSec + 0.2) {
      const adjustedStart = Math.max(0, Math.round((duration - len) * 10) / 10);
      setStartSec(adjustedStart);
      setEndSec(Math.round(duration * 10) / 10);
      seekTo(adjustedStart);
    } else {
      setEndSec(nextEnd);
    }
  }

  function addCutRange() {
    if (endSec <= startSec + 0.1) return;
    const next = {
      id: `cut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startSec: Math.round(startSec * 10) / 10,
      endSec: Math.round(endSec * 10) / 10
    };
    setCutRanges((prev) => [...prev, next]);
  }

  function getTimeFromPointer(e) {
    const rect = timelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return Math.round(ratio * duration * 10) / 10;
  }

  function onTimelinePointerDown(e, handle) {
    if (!duration) return;
    e.stopPropagation();
    timelineRef.current.setPointerCapture(e.pointerId);
    draggingRef.current = handle || 'seek';
    const tSec = getTimeFromPointer(e);
    if (draggingRef.current === 'start') {
      setStartSec(Math.min(endSec - 0.2, Math.max(0, tSec)));
      seekTo(tSec);
    } else if (draggingRef.current === 'end') {
      setEndSec(Math.max(startSec + 0.2, Math.min(duration, tSec)));
      seekTo(tSec);
    } else {
      seekTo(tSec);
    }
  }

  function onTimelinePointerMove(e) {
    if (!draggingRef.current || !duration) return;
    const tSec = getTimeFromPointer(e);
    if (draggingRef.current === 'start') {
      setStartSec(Math.min(endSec - 0.2, Math.max(0, tSec)));
      seekTo(tSec);
    } else if (draggingRef.current === 'end') {
      setEndSec(Math.max(startSec + 0.2, Math.min(duration, tSec)));
      seekTo(tSec);
    } else {
      seekTo(tSec);
    }
  }

  function onTimelinePointerUp() {
    draggingRef.current = null;
  }

  async function handleTrim() {
    if (!filePath) return;
    if (action === 'keep' && endSec <= startSec) return;
    const cutsToUse = action === 'cutout' ? getActiveCutRanges() : [];
    if (action === 'cutout' && cutsToUse.length === 0) return;

    setBusy(true);
    setResult(null);
    try {
      const res = await window.hizli.editor.trimVideo({
        filePath,
        action,
        startSec,
        endSec,
        cutRanges: cutsToUse,
        totalDuration: duration,
        mode,
        mute
      });
      setResult(res);
      notify(`${t.common.saved}: ${res.outputPath}`, 'ok');
    } catch (err) {
      notify(err.message || 'Video kesilemedi.', 'err');
    } finally {
      setBusy(false);
    }
  }

  const startPct = duration > 0 ? (startSec / duration) * 100 : 0;
  const endPct = duration > 0 ? (endSec / duration) * 100 : 100;
  const headPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const clipDur = Math.max(0, Math.round((endSec - startSec) * 10) / 10);
  const activeCuts = action === 'cutout' ? getActiveCutRanges() : [];
  const cutoutSummary = computeRemainingSummary(duration, activeCuts);

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.videoTrim.title}</h2>
            <p className="view-sub">{t.videoTrim.subtitle}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={pickVideo}>
            <Plus size={14} />
            {t.videoTrim.openBtn}
          </button>
        </div>

        {!filePath ? (
          <div className="editor-stage">
            <div className="staged-Area-empty" style={{ borderBottom: 'none' }} onClick={pickVideo}>
              <Film size={26} strokeWidth={1.5} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.videoTrim.dropTitle}</div>
            </div>
          </div>
        ) : (
          <div className="video-stage">
            <div className="video-box">
              <video
                ref={videoRef}
                src={window.hizli.mediaUrl(filePath)}
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
                onEnded={() => {
                  setPlaying(false);
                  setPlayingRange(false);
                }}
              />
            </div>

            <div className="trim-transport">
              <div className="toolbar-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={togglePlay}>
                  {playing ? <Pause size={13} /> : <Play size={13} />}
                  {playing ? t.videoTrim.pause : t.videoTrim.play}
                </button>
                <button type="button" className="icon-btn" onClick={() => seekTo(currentTime - 0.5)} title="-0.5s">
                  <SkipBack size={14} />
                </button>
                <button type="button" className="icon-btn" onClick={() => seekTo(currentTime + 0.5)} title="+0.5s">
                  <SkipForward size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setStartSec(Math.min(endSec - 0.2, Math.round(currentTime * 10) / 10))}
                >
                  {t.videoTrim.setStart}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEndSec(Math.max(startSec + 0.2, Math.round(currentTime * 10) / 10))}
                >
                  {t.videoTrim.setEnd}
                </button>
                {action === 'cutout' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={endSec <= startSec + 0.1}
                    onClick={addCutRange}
                  >
                    <Plus size={13} />
                    {t.videoTrim.cutAddBtn}
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={togglePlayRange}>
                  {playingRange
                    ? t.videoTrim.stopRange
                    : action === 'cutout'
                    ? t.videoTrim.previewStitched
                    : t.videoTrim.playRange}
                </button>
              </div>
              <span className="tabular" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                {formatDuration(currentTime) || '0:00'} / {formatDuration(duration) || '0:00'}
              </span>
            </div>

            <div
              className={`trim-timeline ${action === 'cutout' ? 'cutout-mode' : ''}`}
              ref={timelineRef}
              onPointerDown={(e) => onTimelinePointerDown(e, 'seek')}
              onPointerMove={onTimelinePointerMove}
              onPointerUp={onTimelinePointerUp}
            >
              {action === 'cutout' &&
                duration > 0 &&
                cutRanges.map((c) => {
                  const left = (c.startSec / duration) * 100;
                  const width = Math.max(0, ((c.endSec - c.startSec) / duration) * 100);
                  return (
                    <div
                      key={c.id}
                      className="trim-cut-fill"
                      style={{ left: `${left}%`, width: `${width}%` }}
                    />
                  );
                })}
              <div
                className={`trim-range-fill ${action === 'cutout' ? 'cut-preview' : ''}`}
                style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
              />
              <div
                className="trim-handle"
                style={{ left: `${startPct}%` }}
                onPointerDown={(e) => onTimelinePointerDown(e, 'start')}
              />
              <div
                className="trim-handle"
                style={{ left: `${endPct}%` }}
                onPointerDown={(e) => onTimelinePointerDown(e, 'end')}
              />
              <div className="trim-playhead" style={{ left: `${headPct}%` }} />
            </div>
          </div>
        )}
      </div>

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          <div style={{ fontSize: 13, fontWeight: 600 }}>{t.videoTrim.title}</div>

          <div className="inspector-section">
            <span className="inspector-label">{t.videoTrim.actionLabel}</span>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${action === 'keep' ? 'active' : ''}`}
                onClick={() => setAction('keep')}
              >
                {t.videoTrim.actionKeep}
              </button>
              <button
                type="button"
                className={`seg-btn ${action === 'cutout' ? 'active' : ''}`}
                onClick={() => setAction('cutout')}
              >
                {t.videoTrim.actionCutout}
              </button>
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.videoTrim.startSec}</span>
            <input
              type="number"
              step="0.1"
              min="0"
              max={Math.max(0, endSec - 0.2)}
              className="input tabular"
              value={startSec}
              onChange={(e) => setStartSec(Math.max(0, Math.min(endSec - 0.2, Number(e.target.value) || 0)))}
            />
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.videoTrim.endSec}</span>
            <input
              type="number"
              step="0.1"
              min={startSec + 0.2}
              max={duration || 99999}
              className="input tabular"
              value={endSec}
              onChange={(e) => setEndSec(Math.max(startSec + 0.2, Math.min(duration || 99999, Number(e.target.value) || 0)))}
            />
            <div className="tabular" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
              {t.videoTrim.selectedDur}: {clipDur} sn ({formatDuration(clipDur) || '0:00'})
            </div>
          </div>

          {action === 'keep' ? (
            <div className="inspector-section">
              <span className="inspector-label">{t.videoTrim.clipLength}</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max={duration || 99999}
                className="input tabular"
                value={clipDur}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (v > 0) applyClipLength(v);
                }}
              />
              <div className="chip-row">
                {CLIP_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`fmt-chip ${Math.abs(clipDur - sec) < 0.2 ? 'active' : ''}`}
                    onClick={() => applyClipLength(sec)}
                  >
                    {sec} sn
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="inspector-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="inspector-label">{t.videoTrim.cutListTitle}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!filePath || endSec <= startSec + 0.1}
                  onClick={addCutRange}
                >
                  <Plus size={12} />
                  Ekle
                </button>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{t.videoTrim.cutHint}</div>
              {cutRanges.length > 0 && (
                <div className="trim-cut-list">
                  {cutRanges.map((c) => (
                    <div className="trim-cut-chip" key={c.id}>
                      <span className="tabular">
                        {c.startSec}s → {c.endSec}s
                      </span>
                      <button
                        type="button"
                        className="icon-btn danger"
                        style={{ width: 22, height: 22 }}
                        onClick={() => setCutRanges((prev) => prev.filter((x) => x.id !== c.id))}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {duration > 0 && (
                <div className="tabular" style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                  {t.videoTrim.cutRemaining}: {cutoutSummary.remainingSec} sn ·{' '}
                  {t.videoTrim.cutSegments}: {cutoutSummary.segmentsCount}
                </div>
              )}
            </div>
          )}

          {action === 'keep' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.videoTrim.mode}</span>
              <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="precise">{t.videoTrim.modePrecise}</option>
                <option value="fast">{t.videoTrim.modeFast}</option>
                <option value="gif">{t.videoTrim.modeGif}</option>
              </select>
            </div>
          )}

          {action === 'cutout' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.videoTrim.mode}</span>
              <select
                className="select"
                value={mode === 'gif' ? 'gif' : 'precise'}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="precise">{t.videoTrim.modePrecise}</option>
                <option value="gif">{t.videoTrim.modeGif}</option>
              </select>
            </div>
          )}

          {mode !== 'gif' && (
            <div className="inspector-section">
              <label className="checkbox-inline">
                <input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} />
                {t.videoTrim.mute}
              </label>
            </div>
          )}

          {result && (
            <div className="inspector-section">
              <span className="fmt-label ok" style={{ alignSelf: 'flex-start' }}>
                {formatBytes(result.outputSize)}
              </span>
              <div style={{ fontSize: 11.5, color: 'var(--ink-2)', wordBreak: 'break-all' }}>
                {result.outputPath}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.openFile(result.outputPath)}
                >
                  <ExternalLink size={13} />
                  {t.common.open}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.revealInFolder(result.outputPath)}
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
            disabled={
              !filePath ||
              busy ||
              (action === 'keep'
                ? endSec <= startSec
                : cutoutSummary.segmentsCount === 0 || activeCuts.length === 0)
            }
            onClick={handleTrim}
          >
            <Scissors size={15} />
            {busy
              ? t.videoTrim.trimming
              : action === 'cutout'
              ? t.videoTrim.trimCutoutBtn
              : t.videoTrim.trimBtn}
          </button>
        </div>
      </aside>
    </div>
  );
}
