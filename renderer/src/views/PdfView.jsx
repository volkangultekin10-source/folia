import React, { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  FileText,
  Image as ImageIcon,
  Plus,
  X,
  ArrowUp,
  ArrowDown,
  FolderOpen,
  ExternalLink,
  MoreHorizontal
} from 'lucide-react';
import { formatBytes } from '../i18n';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function base64ToUint8Array(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function renderPdfPagesInBrowser(filePath, { dpi = 150, format = 'png', quality = 0.85 }) {
  const b64 = await window.hizli.pdf.readBytes(filePath);
  const data = base64ToUint8Array(b64);
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages = [];
  const scale = dpi / 72;

  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const ptViewport = page.getViewport({ scale: 1 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    await page.render({ canvasContext: ctx, viewport }).promise;

    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const dataUrl = canvas.toDataURL(mime, quality);
    const base64 = dataUrl.split(',')[1];
    pages.push({
      pageNum: p,
      ptWidth: ptViewport.width,
      ptHeight: ptViewport.height,
      base64
    });
  }
  return pages;
}

export default function PdfView({
  t,
  pdfFiles,
  setPdfFiles,
  imageFiles,
  setImageFiles,
  openContextMenu,
  notify
}) {
  const [mode, setMode] = useState('merge'); // merge | split | img2pdf | pdf2img | compress
  const [mergeName, setMergeName] = useState('');
  const [splitMode, setSplitMode] = useState('extract');
  const [ranges, setRanges] = useState('1-1');
  const [pageSize, setPageSize] = useState('a4');
  const [imgFormat, setImgFormat] = useState('png');
  const [dpi, setDpi] = useState(150);
  const [compressMode, setCompressMode] = useState('structural');
  const [compressDpi, setCompressDpi] = useState(110);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState([]);

  const isImgInput = mode === 'img2pdf';
  const activeFiles = isImgInput ? imageFiles : pdfFiles;

  async function pickFiles() {
    const filters = isImgInput
      ? [{ name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'tiff', 'bmp'] }]
      : [{ name: 'PDF', extensions: ['pdf'] }];
    const paths = await window.hizli.files.pickFiles(filters);
    if (!paths || paths.length === 0) return;

    if (isImgInput) {
      const inspected = await window.hizli.files.inspect(paths);
      setImageFiles((prev) => {
        const seen = new Set(prev.map((x) => x.path));
        return [...prev, ...inspected.filter((x) => !seen.has(x.path))];
      });
    } else {
      const infos = await Promise.all(paths.map((p) => window.hizli.pdf.inspect(p)));
      setPdfFiles((prev) => {
        const seen = new Set(prev.map((x) => x.path));
        return [...prev, ...infos.filter((x) => !seen.has(x.path))];
      });
    }
  }

  function moveFile(idx, dir) {
    const setter = isImgInput ? setImageFiles : setPdfFiles;
    setter((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  }

  function removeFile(filePath) {
    const setter = isImgInput ? setImageFiles : setPdfFiles;
    setter((prev) => prev.filter((x) => x.path !== filePath));
  }

  async function handleRun() {
    if (activeFiles.length === 0) return;
    setBusy(true);
    try {
      let res = null;
      if (mode === 'merge') {
        res = await window.hizli.pdf.merge({
          files: pdfFiles.map((f) => f.path),
          outputName: mergeName
        });
        res.label = `${res.pageCount} ${t.pdf.pages}`;
      } else if (mode === 'split') {
        res = await window.hizli.pdf.split({
          filePath: pdfFiles[0].path,
          mode: splitMode,
          ranges
        });
        res.label = res.mode === 'burst' ? `${res.count} PDF` : `${res.pageCount} ${t.pdf.pages}`;
      } else if (mode === 'img2pdf') {
        res = await window.hizli.pdf.imagesToPdf({
          files: imageFiles.map((f) => f.path),
          pageSize
        });
        res.label = `${res.pageCount} ${t.pdf.pages}`;
      } else if (mode === 'pdf2img') {
        const target = pdfFiles[0].path;
        const pages = await renderPdfPagesInBrowser(target, {
          dpi: Number(dpi),
          format: imgFormat,
          quality: 0.9
        });
        res = await window.hizli.pdf.saveRendered({
          sourcePdfPath: target,
          mode: 'images',
          format: imgFormat,
          pages
        });
        res.label = `${res.count} ${imgFormat.toUpperCase()}`;
      } else if (mode === 'compress') {
        const target = pdfFiles[0].path;
        if (compressMode === 'structural') {
          res = await window.hizli.pdf.compressStructural(target);
        } else {
          const pages = await renderPdfPagesInBrowser(target, {
            dpi: Number(compressDpi),
            format: 'jpg',
            quality: 0.68
          });
          res = await window.hizli.pdf.saveRendered({
            sourcePdfPath: target,
            mode: 'compress-pdf',
            pages
          });
        }
        const saved =
          res.inputSize > 0 ? Math.round((1 - res.outputSize / res.inputSize) * 100) : 0;
        res.label = `${formatBytes(res.inputSize)} → ${formatBytes(res.outputSize)} (${
          saved > 0 ? `-${saved}%` : `+${Math.abs(saved)}%`
        })`;
      }

      if (res) {
        setResults((prev) => [{ id: Date.now(), mode, ...res }, ...prev]);
        notify(t.common.saved, 'ok');
      }
    } catch (err) {
      notify(err.message || 'PDF işlemi başarısız.', 'err');
    } finally {
      setBusy(false);
    }
  }

  function buildResultMenu(r) {
    const target = r.outputPath || r.outputDir;
    return [
      {
        label: t.common.open,
        icon: ExternalLink,
        onClick: () => window.hizli.files.openFile(target)
      },
      {
        label: t.common.reveal,
        icon: FolderOpen,
        onClick: () => window.hizli.files.revealInFolder(target)
      }
    ];
  }

  const canRun =
    !busy &&
    (mode === 'merge' ? pdfFiles.length >= 2 : activeFiles.length >= 1);

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.pdf.title}</h2>
            <p className="view-sub">{t.pdf.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={pickFiles}>
              <Plus size={14} />
              {t.common.browse}
            </button>
            {activeFiles.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => (isImgInput ? setImageFiles([]) : setPdfFiles([]))}
              >
                {t.common.clearList}
              </button>
            )}
          </div>
        </div>

        <div className="sub-bar" style={{ justifyContent: 'flex-start', padding: '6px 22px' }}>
          <div className="segmented" style={{ display: 'inline-flex', width: 'auto' }}>
            {['merge', 'split', 'img2pdf', 'pdf2img', 'compress'].map((m) => (
              <button
                key={m}
                type="button"
                className={`seg-btn ${mode === m ? 'active' : ''}`}
                style={{ padding: '0 10px' }}
                onClick={() => setMode(m)}
              >
                {t.pdf.modes[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="canvas-body">
          {activeFiles.length === 0 ? (
            <div className="staged-Area-empty" onClick={pickFiles}>
              {isImgInput ? <ImageIcon size={24} strokeWidth={1.5} /> : <FileText size={24} strokeWidth={1.5} />}
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                {isImgInput ? t.pdf.dropImages : t.pdf.dropPdf}
              </div>
            </div>
          ) : (
            <div>
              {activeFiles.map((f, idx) => (
                <div className="media-row" key={f.path}>
                  <div className="media-thumb" style={{ width: 42, height: 42 }}>
                    {f.thumbnail ? (
                      <img src={f.thumbnail} alt="" />
                    ) : (
                      <FileText size={16} />
                    )}
                  </div>
                  <div className="row-body">
                    <div className="row-title">{f.name}</div>
                    <div className="row-meta tabular">
                      <span>{formatBytes(f.size)}</span>
                      {f.pageCount > 0 && (
                        <span>
                          {f.pageCount} {t.pdf.pages}
                        </span>
                      )}
                      {f.width > 0 && (
                        <span>
                          {f.width}×{f.height}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="row-actions" style={{ opacity: 1 }}>
                    {(mode === 'merge' || mode === 'img2pdf') && (
                      <>
                        <button type="button" className="icon-btn" onClick={() => moveFile(idx, -1)}>
                          <ArrowUp size={13} />
                        </button>
                        <button type="button" className="icon-btn" onClick={() => moveFile(idx, 1)}>
                          <ArrowDown size={13} />
                        </button>
                      </>
                    )}
                    <button type="button" className="icon-btn danger" onClick={() => removeFile(f.path)}>
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="sub-bar">
            <span>
              {t.pdf.resultTitle} ({results.length})
            </span>
          </div>

          {results.length === 0 ? (
            <div className="empty-block">{t.pdf.emptyResults}</div>
          ) : (
            results.map((r) => {
              const target = r.outputPath || r.outputDir;
              return (
                <div
                  className="media-row"
                  key={r.id}
                  onContextMenu={(e) => openContextMenu(e, buildResultMenu(r))}
                  onDoubleClick={() => window.hizli.files.openFile(target)}
                >
                  <div className="row-body">
                    <div className="row-title">{target}</div>
                    <div className="row-meta tabular">
                      <span className="fmt-label ok">{t.pdf.modes[r.mode]}</span>
                      <span>{r.label}</span>
                    </div>
                  </div>
                  <div className="row-actions" style={{ opacity: 1 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => window.hizli.files.openFile(target)}
                    >
                      {t.common.open}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => window.hizli.files.revealInFolder(target)}
                    >
                      <FolderOpen size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={(e) => openContextMenu(e, buildResultMenu(r))}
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
          <div style={{ fontSize: 13, fontWeight: 600 }}>{t.pdf.modes[mode]}</div>

          {mode === 'merge' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.pdf.outputName}</span>
              <input
                type="text"
                className="input"
                value={mergeName}
                onChange={(e) => setMergeName(e.target.value)}
                placeholder="merged.pdf"
              />
            </div>
          )}

          {mode === 'split' && (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.pdf.splitMode}</span>
                <select
                  className="select"
                  value={splitMode}
                  onChange={(e) => setSplitMode(e.target.value)}
                >
                  <option value="extract">{t.pdf.splitExtract}</option>
                  <option value="burst">{t.pdf.splitBurst}</option>
                </select>
              </div>
              <div className="inspector-section">
                <span className="inspector-label">{t.pdf.pageRanges}</span>
                <input
                  type="text"
                  className="input tabular"
                  value={ranges}
                  onChange={(e) => setRanges(e.target.value)}
                  placeholder="1-3, 5"
                />
              </div>
            </>
          )}

          {mode === 'img2pdf' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.pdf.pageSize}</span>
              <select
                className="select"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value)}
              >
                <option value="a4">{t.pdf.sizeA4}</option>
                <option value="fit">{t.pdf.sizeFit}</option>
              </select>
            </div>
          )}

          {mode === 'pdf2img' && (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.pdf.imgFormat}</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${imgFormat === 'png' ? 'active' : ''}`}
                    onClick={() => setImgFormat('png')}
                  >
                    PNG
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${imgFormat === 'jpg' ? 'active' : ''}`}
                    onClick={() => setImgFormat('jpg')}
                  >
                    JPG
                  </button>
                </div>
              </div>
              <div className="inspector-section">
                <span className="inspector-label">{t.pdf.dpi}</span>
                <select className="select tabular" value={dpi} onChange={(e) => setDpi(e.target.value)}>
                  <option value="100">100 DPI</option>
                  <option value="150">150 DPI</option>
                  <option value="220">220 DPI</option>
                  <option value="300">300 DPI</option>
                </select>
              </div>
            </>
          )}

          {mode === 'compress' && (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.pdf.compressMode}</span>
                <select
                  className="select"
                  value={compressMode}
                  onChange={(e) => setCompressMode(e.target.value)}
                >
                  <option value="structural">{t.pdf.compressStructural}</option>
                  <option value="visual">{t.pdf.compressVisual}</option>
                </select>
              </div>
              {compressMode === 'visual' && (
                <div className="inspector-section">
                  <span className="inspector-label">{t.pdf.dpi}</span>
                  <select
                    className="select tabular"
                    value={compressDpi}
                    onChange={(e) => setCompressDpi(e.target.value)}
                  >
                    <option value="72">72 DPI (En küçük)</option>
                    <option value="110">110 DPI (Dengeli)</option>
                    <option value="150">150 DPI (Net)</option>
                  </select>
                </div>
              )}
            </>
          )}
        </div>

        <div className="inspector-foot">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={!canRun}
            onClick={handleRun}
          >
            <FileText size={15} />
            {busy ? t.pdf.processing : t.pdf.runBtn}
          </button>
        </div>
      </aside>
    </div>
  );
}
