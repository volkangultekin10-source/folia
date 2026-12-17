import React, { useEffect, useState } from 'react';
import { Archive, Plus, X, FolderOpen, FileArchive } from 'lucide-react';
import { formatBytes } from '../i18n';

export default function ArchiveView({
  t,
  archiveInputFiles,
  setArchiveInputFiles,
  archiveInspectPath,
  setArchiveInspectPath,
  notify
}) {
  const [tab, setTab] = useState('create'); // create | extract
  const [format, setFormat] = useState('zip');
  const [level, setLevel] = useState('5');
  const [archiveName, setArchiveName] = useState('');
  const [archiveInfo, setArchiveInfo] = useState(null);
  const [lastOutput, setLastOutput] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!archiveInspectPath) return;
    setTab('extract');
    loadArchive(archiveInspectPath);
  }, [archiveInspectPath]);

  async function loadArchive(targetPath) {
    setLastOutput(null);
    try {
      const info = await window.hizli.archive.inspect(targetPath);
      setArchiveInfo(info);
    } catch (err) {
      notify(err.message, 'err');
    }
  }

  async function pickFiles() {
    if (tab === 'extract') {
      const paths = await window.hizli.files.pickFiles([
        { name: 'Arşivler', extensions: ['zip', '7z', 'rar', 'tar', 'gz', 'bz2', 'xz'] }
      ]);
      if (paths && paths[0]) {
        setArchiveInspectPath(paths[0]);
        await loadArchive(paths[0]);
      }
      return;
    }

    const paths = await window.hizli.files.pickFiles([{ name: 'Tüm Dosyalar', extensions: ['*'] }]);
    if (!paths || paths.length === 0) return;
    const inspected = await window.hizli.files.inspect(paths);
    setArchiveInputFiles((prev) => {
      const seen = new Set(prev.map((x) => x.path));
      const added = paths.map((p) => {
        const hit = inspected.find((x) => x.path === p);
        return hit || { path: p, name: p.split(/[\\/]/).pop(), size: 0 };
      });
      return [...prev, ...added.filter((x) => !seen.has(x.path))];
    });
  }

  async function pickFolderForZip() {
    const dirPath = await window.hizli.files.pickFolder();
    if (!dirPath) return;
    setArchiveInputFiles((prev) => {
      if (prev.some((x) => x.path === dirPath)) return prev;
      return [
        ...prev,
        {
          path: dirPath,
          name: dirPath.split(/[\\/]/).pop() || dirPath,
          size: 0,
          isDir: true
        }
      ];
    });
  }

  async function handleCreate() {
    if (archiveInputFiles.length === 0) return;
    setBusy(true);
    setLastOutput(null);
    try {
      const res = await window.hizli.archive.create({
        files: archiveInputFiles.map((f) => f.path),
        format,
        level: Number(level),
        archiveName
      });
      setLastOutput({ type: 'create', path: res.outputPath, detail: `${formatBytes(res.outputSize)}` });
      notify(t.common.saved, 'ok');
    } catch (err) {
      notify(err.message, 'err');
    } finally {
      setBusy(false);
    }
  }

  async function handleExtract() {
    if (!archiveInfo?.path) return;
    setBusy(true);
    setLastOutput(null);
    try {
      const res = await window.hizli.archive.extract(archiveInfo.path);
      setLastOutput({ type: 'extract', path: res.outputDir, detail: `${res.fileCount} dosya` });
      notify(t.common.saved, 'ok');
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
            <h2 className="view-title">{t.archive.title}</h2>
            <p className="view-sub">{t.archive.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <div className="segmented" style={{ width: 220 }}>
              <button
                type="button"
                className={`seg-btn ${tab === 'create' ? 'active' : ''}`}
                onClick={() => setTab('create')}
              >
                {t.archive.createTab}
              </button>
              <button
                type="button"
                className={`seg-btn ${tab === 'extract' ? 'active' : ''}`}
                onClick={() => setTab('extract')}
              >
                {t.archive.extractTab}
              </button>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={pickFiles}>
              <Plus size={14} />
              {t.common.browse}
            </button>
            {tab === 'create' && (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={pickFolderForZip}>
                  <FolderOpen size={14} />
                  {t.archive.addFolder}
                </button>
                {archiveInputFiles.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setArchiveInputFiles([])}
                  >
                    {t.common.clearList}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="canvas-body">
          {tab === 'create' ? (
            archiveInputFiles.length === 0 ? (
              <div className="staged-Area-empty" onClick={pickFiles}>
                <Archive size={24} strokeWidth={1.5} />
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.archive.dropCreate}</div>
              </div>
            ) : (
              archiveInputFiles.map((f) => (
                <div className="media-row" key={f.path}>
                  <div className="row-body">
                    <div className="row-title">
                      {f.isDir ? `📁 ${f.name}` : f.name}
                    </div>
                    <div className="row-meta tabular">
                      {f.isDir ? t.archive.addFolder : f.size > 0 ? formatBytes(f.size) : f.path}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      setArchiveInputFiles((prev) => prev.filter((x) => x.path !== f.path))
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              ))
            )
          ) : !archiveInfo ? (
            <div className="staged-Area-empty" onClick={pickFiles}>
              <FileArchive size={24} strokeWidth={1.5} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.archive.dropExtract}</div>
            </div>
          ) : (
            <>
              <div className="sub-bar">
                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{archiveInfo.name}</span>
                <span className="tabular">
                  {archiveInfo.entryCount} dosya · {formatBytes(archiveInfo.totalUncompressed)}
                </span>
              </div>
              {archiveInfo.entries.length === 0 ? (
                <div className="empty-block">{t.archive.emptyEntries}</div>
              ) : (
                archiveInfo.entries.map((e, idx) => (
                  <div className="kv-row" key={e.path + idx}>
                    <span className="kv-key" style={{ color: 'var(--ink)' }}>
                      {e.path}
                    </span>
                    <span className="kv-val tabular" style={{ color: 'var(--ink-2)' }}>
                      {formatBytes(e.size)}
                    </span>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {tab === 'create' ? t.archive.createTab : t.archive.extractTab}
          </div>

          {tab === 'create' ? (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.archive.format}</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${format === 'zip' ? 'active' : ''}`}
                    onClick={() => setFormat('zip')}
                  >
                    ZIP
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${format === '7z' ? 'active' : ''}`}
                    onClick={() => setFormat('7z')}
                  >
                    7Z
                  </button>
                </div>
              </div>

              <div className="inspector-section">
                <span className="inspector-label">{t.archive.level}</span>
                <select className="select" value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value="1">{t.archive.levelFast}</option>
                  <option value="5">{t.archive.levelNormal}</option>
                  <option value="9">{t.archive.levelMax}</option>
                </select>
              </div>

              <div className="inspector-section">
                <span className="inspector-label">{t.archive.archiveName}</span>
                <input
                  type="text"
                  className="input"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  placeholder="archive"
                />
              </div>
            </>
          ) : (
            archiveInfo && (
              <div className="inspector-section">
                <span className="inspector-label">{t.archive.entriesTitle}</span>
                <div className="tabular" style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                  {archiveInfo.entryCount} dosya ({formatBytes(archiveInfo.size)})
                </div>
              </div>
            )
          )}

          {lastOutput && (
            <div className="inspector-section">
              <span className="fmt-label ok" style={{ alignSelf: 'flex-start' }}>
                {lastOutput.detail}
              </span>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', wordBreak: 'break-all' }}>
                {lastOutput.path}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => window.hizli.files.revealInFolder(lastOutput.path)}
              >
                <FolderOpen size={13} />
                {t.common.reveal}
              </button>
            </div>
          )}
        </div>

        <div className="inspector-foot">
          {tab === 'create' ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={archiveInputFiles.length === 0 || busy}
              onClick={handleCreate}
            >
              <Archive size={15} />
              {t.archive.createBtn}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={!archiveInfo || busy}
              onClick={handleExtract}
            >
              <FileArchive size={15} />
              {t.archive.extractBtn}
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
