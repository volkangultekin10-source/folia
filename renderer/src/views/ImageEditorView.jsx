import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Crop,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Undo2,
  Plus,
  Download,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon
} from 'lucide-react';
import { formatBytes } from '../i18n';

const COLORS = ['#EF4444', '#3B82F6', '#22C55E', '#F59E0B', '#FFFFFF', '#111318'];
const ASPECTS = [
  { id: 'free', ratio: null },
  { id: '1:1', ratio: 1 },
  { id: '16:9', ratio: 16 / 9 },
  { id: '9:16', ratio: 9 / 16 },
  { id: '4:3', ratio: 4 / 3 },
  { id: '3:2', ratio: 3 / 2 }
];
const ANGLE_PRESETS = [
  { deg: 0, label: '0° →' },
  { deg: -90, label: '-90° ↑' },
  { deg: 90, label: '90° ↓' },
  { deg: -45, label: '-45° ↗' },
  { deg: 45, label: '45° ↘' },
  { deg: 180, label: '180° ←' }
];

function computeTextMetrics(ctx, ann, w, h) {
  const fontPx = Math.max(12, Math.round((Math.min(w, h) / 1000) * (ann.fontSize || 48)));
  const weight = ann.bold === false ? '400' : '700';
  const align = ann.align || 'center';
  const lines = String(ann.text || '').split('\n');
  const lineHeight = Math.round(fontPx * 1.24);
  ctx.font = `${weight} ${fontPx}px "Inter", "IBM Plex Sans", "Segoe UI", sans-serif`;

  let maxLineW = 12;
  for (const line of lines) {
    maxLineW = Math.max(maxLineW, ctx.measureText(line || ' ').width);
  }
  const totalH = Math.max(lineHeight, lines.length * lineHeight);
  const padX = Math.round(fontPx * 0.36);
  const padY = Math.round(fontPx * 0.26);
  const boxW = maxLineW + padX * 2;
  const boxH = totalH + padY * 2;

  let boxX = -(boxW / 2);
  if (align === 'left') boxX = -padX;
  else if (align === 'right') boxX = -(maxLineW + padX);
  const boxY = -(boxH / 2);

  return {
    fontPx,
    weight,
    align,
    lines,
    lineHeight,
    totalH,
    boxX,
    boxY,
    boxW,
    boxH
  };
}

function drawArrow(ctx, x1, y1, x2, y2, width) {
  const headLen = Math.max(12, width * 4);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
}

export default function ImageEditorView({ t, filePath, setFilePath, notify }) {
  const [imgEl, setImgEl] = useState(null);
  const [tool, setTool] = useState('crop'); // crop | arrow | rect | pen | redact | text
  const [aspectId, setAspectId] = useState('free');
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [strokeColor, setStrokeColor] = useState('#EF4444');
  const [redactStyle, setRedactStyle] = useState('pixel'); // pixel | black
  const [labelText, setLabelText] = useState(t.imageEditor.textDefault);
  const [textSize, setTextSize] = useState(48);
  const [textAlign, setTextAlign] = useState('center');
  const [textAngle, setTextAngle] = useState(0);
  const [textBold, setTextBold] = useState(true);
  const [textBg, setTextBg] = useState('pill'); // pill | none
  const [selectedTextId, setSelectedTextId] = useState(null);
  const [exportFmt, setExportFmt] = useState('png');
  const [exportQuality, setExportQuality] = useState(90);
  const [crop, setCrop] = useState({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  const [annotations, setAnnotations] = useState([]);
  const [draftAnn, setDraftAnn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const dragStateRef = useRef(null);
  const [displaySize, setDisplaySize] = useState({ w: 600, h: 400 });

  useEffect(() => {
    if (!filePath) return;
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setCrop({ x: 0, y: 0, w: 1, h: 1 });
      setAnnotations([]);
      setSelectedTextId(null);
      setSavedResult(null);
    };
    img.src = window.hizli.mediaUrl(filePath);
  }, [filePath]);

  const orientedDims = (() => {
    if (!imgEl) return { w: 1, h: 1 };
    const swap = rotation === 90 || rotation === 270;
    return {
      w: swap ? imgEl.naturalHeight : imgEl.naturalWidth,
      h: swap ? imgEl.naturalWidth : imgEl.naturalHeight
    };
  })();

  const recomputeDisplaySize = useCallback(() => {
    if (!stageRef.current || !imgEl) return;
    const rect = stageRef.current.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 48);
    const availH = Math.max(200, rect.height - 48);
    const scale = Math.min(availW / orientedDims.w, availH / orientedDims.h, 1);
    setDisplaySize({
      w: Math.max(120, Math.round(orientedDims.w * scale)),
      h: Math.max(100, Math.round(orientedDims.h * scale))
    });
  }, [imgEl, orientedDims.w, orientedDims.h]);

  useEffect(() => {
    recomputeDisplaySize();
    window.addEventListener('resize', recomputeDisplaySize);
    return () => window.removeEventListener('resize', recomputeDisplaySize);
  }, [recomputeDisplaySize]);

  const renderCompositeToCanvas = useCallback(
    (targetCanvas, w, h, includeOverlay) => {
      if (!imgEl || !targetCanvas) return;
      targetCanvas.width = w;
      targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      const drawW = rotation === 90 || rotation === 270 ? h : w;
      const drawH = rotation === 90 || rotation === 270 ? w : h;
      ctx.drawImage(imgEl, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      const allAnns = draftAnn ? [...annotations, draftAnn] : annotations;
      for (const ann of allAnns) {
        const lineW = Math.max(2.5, Math.min(w, h) * 0.0055);
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = lineW;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (ann.type === 'arrow') {
          drawArrow(ctx, ann.x1 * w, ann.y1 * h, ann.x2 * w, ann.y2 * h, lineW);
        } else if (ann.type === 'rect') {
          const rx = Math.min(ann.x1, ann.x2) * w;
          const ry = Math.min(ann.y1, ann.y2) * h;
          const rw = Math.abs(ann.x2 - ann.x1) * w;
          const rh = Math.abs(ann.y2 - ann.y1) * h;
          ctx.strokeRect(rx, ry, rw, rh);
        } else if (ann.type === 'pen' && ann.points?.length > 1) {
          ctx.beginPath();
          ctx.moveTo(ann.points[0].x * w, ann.points[0].y * h);
          for (let i = 1; i < ann.points.length; i += 1) {
            ctx.lineTo(ann.points[i].x * w, ann.points[i].y * h);
          }
          ctx.stroke();
        } else if (ann.type === 'redact') {
          const rx = Math.round(Math.min(ann.x1, ann.x2) * w);
          const ry = Math.round(Math.min(ann.y1, ann.y2) * h);
          const rw = Math.max(2, Math.round(Math.abs(ann.x2 - ann.x1) * w));
          const rh = Math.max(2, Math.round(Math.abs(ann.y2 - ann.y1) * h));
          if (ann.style === 'black') {
            ctx.fillStyle = '#111318';
            ctx.fillRect(rx, ry, rw, rh);
          } else {
            const block = Math.max(6, Math.round(Math.min(w, h) * 0.02));
            const smallW = Math.max(1, Math.round(rw / block));
            const smallH = Math.max(1, Math.round(rh / block));
            const tmp = document.createElement('canvas');
            tmp.width = smallW;
            tmp.height = smallH;
            const tctx = tmp.getContext('2d');
            tctx.drawImage(targetCanvas, rx, ry, rw, rh, 0, 0, smallW, smallH);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(tmp, 0, 0, smallW, smallH, rx, ry, rw, rh);
            ctx.restore();
          }
        } else if (ann.type === 'text' && ann.text) {
          const m = computeTextMetrics(ctx, ann, w, h);
          const tx = ann.x1 * w;
          const ty = ann.y1 * h;
          const angleRad = ((Number(ann.angle) || 0) * Math.PI) / 180;

          ctx.save();
          ctx.translate(tx, ty);
          if (angleRad) ctx.rotate(angleRad);

          if ((ann.bgStyle || 'pill') === 'pill') {
            ctx.fillStyle = 'rgba(17, 19, 24, 0.74)';
            ctx.fillRect(m.boxX, m.boxY, m.boxW, m.boxH);
          } else {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = Math.max(4, Math.round(m.fontPx * 0.16));
            ctx.shadowOffsetY = 1;
          }

          ctx.font = `${m.weight} ${m.fontPx}px "Inter", "IBM Plex Sans", "Segoe UI", sans-serif`;
          ctx.textAlign = m.align;
          ctx.textBaseline = 'middle';
          ctx.fillStyle = ann.color;

          const startY = -m.totalH / 2 + m.lineHeight / 2;
          m.lines.forEach((line, idx) => {
            ctx.fillText(line, 0, startY + idx * m.lineHeight);
          });

          if (includeOverlay && tool === 'text' && ann.id && ann.id === selectedTextId) {
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.strokeStyle = '#10B981';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(m.boxX - 3, m.boxY - 3, m.boxW + 6, m.boxH + 6);
            ctx.setLineDash([]);
          }

          ctx.restore();
        }
      }

      if (includeOverlay && tool === 'crop') {
        const cx = crop.x * w;
        const cy = crop.y * h;
        const cw = crop.w * w;
        const ch = crop.h * h;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, w, cy);
        ctx.fillRect(0, cy + ch, w, h - (cy + ch));
        ctx.fillRect(0, cy, cx, ch);
        ctx.fillRect(cx + cw, cy, w - (cx + cw), ch);

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx, cy, cw, ch);

        const hs = 8;
        ctx.fillStyle = '#3B82F6';
        for (const [hx, hy] of [
          [cx, cy],
          [cx + cw, cy],
          [cx, cy + ch],
          [cx + cw, cy + ch]
        ]) {
          ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
        }
      }
    },
    [imgEl, brightness, contrast, saturation, rotation, flipH, flipV, annotations, draftAnn, tool, crop, selectedTextId]
  );

  useEffect(() => {
    renderCompositeToCanvas(canvasRef.current, displaySize.w, displaySize.h, true);
  }, [renderCompositeToCanvas, displaySize]);

  async function pickImage() {
    const paths = await window.hizli.files.pickFiles([
      { name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'tiff'] }
    ]);
    if (paths && paths[0]) setFilePath(paths[0]);
  }

  function applyAspectPreset(preset) {
    setAspectId(preset.id);
    if (!preset.ratio) return;
    const imgAspect = orientedDims.w / orientedDims.h;
    const targetNormRatio = preset.ratio / imgAspect;
    let w = 0.8;
    let h = w / targetNormRatio;
    if (h > 0.85) {
      h = 0.85;
      w = h * targetNormRatio;
    }
    setCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w: Math.min(1, w),
      h: Math.min(1, h)
    });
  }

  function getPointerNorm(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    };
  }

  function hitTestText(pt) {
    if (!canvasRef.current) return null;
    const ctx = canvasRef.current.getContext('2d');
    const w = displaySize.w;
    const h = displaySize.h;
    const px = pt.x * w;
    const py = pt.y * h;

    for (let i = annotations.length - 1; i >= 0; i -= 1) {
      const ann = annotations[i];
      if (ann.type !== 'text') continue;
      const m = computeTextMetrics(ctx, ann, w, h);
      const dx = px - ann.x1 * w;
      const dy = py - ann.y1 * h;
      const rad = -((Number(ann.angle) || 0) * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (
        lx >= m.boxX - 6 &&
        lx <= m.boxX + m.boxW + 6 &&
        ly >= m.boxY - 6 &&
        ly <= m.boxY + m.boxH + 6
      ) {
        return ann;
      }
    }
    return null;
  }

  function updateSelectedText(patch) {
    if (!selectedTextId) return;
    setAnnotations((prev) =>
      prev.map((a) => (a.id === selectedTextId && a.type === 'text' ? { ...a, ...patch } : a))
    );
  }

  function onPointerDown(e) {
    if (!imgEl) return;
    const pt = getPointerNorm(e);
    canvasRef.current.setPointerCapture(e.pointerId);

    if (tool === 'crop') {
      const tol = 0.035;
      const corners = [
        { k: 'nw', x: crop.x, y: crop.y },
        { k: 'ne', x: crop.x + crop.w, y: crop.y },
        { k: 'sw', x: crop.x, y: crop.y + crop.h },
        { k: 'se', x: crop.x + crop.w, y: crop.y + crop.h }
      ];
      const hitCorner = corners.find((c) => Math.hypot(c.x - pt.x, c.y - pt.y) < tol);
      if (hitCorner) {
        dragStateRef.current = { kind: 'resize', corner: hitCorner.k, startCrop: { ...crop }, startPt: pt };
      } else if (
        pt.x >= crop.x &&
        pt.x <= crop.x + crop.w &&
        pt.y >= crop.y &&
        pt.y <= crop.y + crop.h
      ) {
        dragStateRef.current = { kind: 'move', startCrop: { ...crop }, startPt: pt };
      } else {
        dragStateRef.current = { kind: 'new', startPt: pt };
        setCrop({ x: pt.x, y: pt.y, w: 0.02, h: 0.02 });
      }
      return;
    }

    if (tool === 'text') {
      const hit = hitTestText(pt);
      if (hit) {
        setSelectedTextId(hit.id);
        setLabelText(hit.text || '');
        setTextSize(hit.fontSize || 48);
        setTextAlign(hit.align || 'center');
        setTextAngle(Number(hit.angle) || 0);
        setTextBold(hit.bold !== false);
        setTextBg(hit.bgStyle || 'pill');
        setStrokeColor(hit.color || '#EF4444');
        dragStateRef.current = {
          kind: 'move-text',
          id: hit.id,
          offsetX: pt.x - hit.x1,
          offsetY: pt.y - hit.y1
        };
        return;
      }

      if (!labelText.trim()) return;
      const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setAnnotations((prev) => [
        ...prev,
        {
          id,
          type: 'text',
          x1: pt.x,
          y1: pt.y,
          color: strokeColor,
          text: labelText,
          fontSize: textSize,
          align: textAlign,
          angle: textAngle,
          bold: textBold,
          bgStyle: textBg
        }
      ]);
      setSelectedTextId(id);
      return;
    }

    if (tool === 'pen') {
      setDraftAnn({ type: 'pen', color: strokeColor, points: [pt] });
    } else {
      setDraftAnn({
        type: tool,
        color: strokeColor,
        style: redactStyle,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x,
        y2: pt.y
      });
    }
  }

  function onPointerMove(e) {
    if (!imgEl) return;
    const pt = getPointerNorm(e);

    if (dragStateRef.current?.kind === 'move-text') {
      const ds = dragStateRef.current;
      const nx = Math.max(0.02, Math.min(0.98, pt.x - ds.offsetX));
      const ny = Math.max(0.02, Math.min(0.98, pt.y - ds.offsetY));
      setAnnotations((prev) =>
        prev.map((a) => (a.id === ds.id ? { ...a, x1: nx, y1: ny } : a))
      );
      return;
    }

    if (tool === 'crop' && dragStateRef.current) {
      const ds = dragStateRef.current;
      const preset = ASPECTS.find((a) => a.id === aspectId);
      const normRatio = preset?.ratio ? preset.ratio / (orientedDims.w / orientedDims.h) : null;

      if (ds.kind === 'move') {
        const dx = pt.x - ds.startPt.x;
        const dy = pt.y - ds.startPt.y;
        setCrop({
          ...ds.startCrop,
          x: Math.max(0, Math.min(1 - ds.startCrop.w, ds.startCrop.x + dx)),
          y: Math.max(0, Math.min(1 - ds.startCrop.h, ds.startCrop.y + dy))
        });
      } else if (ds.kind === 'new') {
        let x = Math.min(ds.startPt.x, pt.x);
        let y = Math.min(ds.startPt.y, pt.y);
        let w = Math.max(0.03, Math.abs(pt.x - ds.startPt.x));
        let h = Math.max(0.03, Math.abs(pt.y - ds.startPt.y));
        if (normRatio) {
          h = w / normRatio;
          if (y + h > 1) {
            h = 1 - y;
            w = h * normRatio;
          }
        }
        setCrop({ x, y, w: Math.min(1 - x, w), h: Math.min(1 - y, h) });
      } else if (ds.kind === 'resize') {
        const sc = ds.startCrop;
        let x1 = sc.x;
        let y1 = sc.y;
        let x2 = sc.x + sc.w;
        let y2 = sc.y + sc.h;
        if (ds.corner.includes('n')) y1 = Math.min(y2 - 0.04, pt.y);
        if (ds.corner.includes('s')) y2 = Math.max(y1 + 0.04, pt.y);
        if (ds.corner.includes('w')) x1 = Math.min(x2 - 0.04, pt.x);
        if (ds.corner.includes('e')) x2 = Math.max(x1 + 0.04, pt.x);
        let w = x2 - x1;
        let h = y2 - y1;
        if (normRatio) {
          h = w / normRatio;
          if (y1 + h > 1) {
            h = 1 - y1;
            w = h * normRatio;
          }
        }
        setCrop({ x: x1, y: y1, w, h });
      }
      return;
    }

    if (draftAnn) {
      if (draftAnn.type === 'pen') {
        setDraftAnn((prev) => prev && { ...prev, points: [...prev.points, pt] });
      } else {
        setDraftAnn((prev) => prev && { ...prev, x2: pt.x, y2: pt.y });
      }
    }
  }

  function onPointerUp() {
    dragStateRef.current = null;
    if (draftAnn) {
      setAnnotations((prev) => [...prev, draftAnn]);
      setDraftAnn(null);
    }
  }

  async function handleSave() {
    if (!imgEl) return;
    setBusy(true);
    try {
      const fullCanvas = document.createElement('canvas');
      renderCompositeToCanvas(fullCanvas, orientedDims.w, orientedDims.h, false);

      const cx = Math.round(crop.x * orientedDims.w);
      const cy = Math.round(crop.y * orientedDims.h);
      const cw = Math.max(1, Math.round(crop.w * orientedDims.w));
      const ch = Math.max(1, Math.round(crop.h * orientedDims.h));

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = cw;
      cropCanvas.height = ch;
      cropCanvas.getContext('2d').drawImage(fullCanvas, cx, cy, cw, ch, 0, 0, cw, ch);

      const dataUrl = cropCanvas.toDataURL('image/png');
      const res = await window.hizli.editor.saveImage({
        sourcePath: filePath,
        base64: dataUrl,
        format: exportFmt,
        quality: exportQuality
      });
      setSavedResult(res);
      notify(`${t.common.saved}: ${res.outputPath}`, 'ok');
    } catch (err) {
      notify(err.message || 'Kaydedilemedi.', 'err');
    } finally {
      setBusy(false);
    }
  }

  const cropPxW = Math.round(crop.w * orientedDims.w);
  const cropPxH = Math.round(crop.h * orientedDims.h);

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.imageEditor.title}</h2>
            <p className="view-sub">{t.imageEditor.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={pickImage}>
              <Plus size={14} />
              {t.imageEditor.openBtn}
            </button>
            {imgEl && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={annotations.length === 0}
                  onClick={() =>
                    setAnnotations((prev) => {
                      const next = prev.slice(0, -1);
                      if (selectedTextId && !next.some((a) => a.id === selectedTextId)) {
                        setSelectedTextId(null);
                      }
                      return next;
                    })
                  }
                >
                  <Undo2 size={14} />
                  {t.imageEditor.undo}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setRotation(0);
                    setFlipH(false);
                    setFlipV(false);
                    setBrightness(100);
                    setContrast(100);
                    setSaturation(100);
                    setCrop({ x: 0, y: 0, w: 1, h: 1 });
                    setAnnotations([]);
                    setSelectedTextId(null);
                  }}
                >
                  {t.imageEditor.reset}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="sub-bar" style={{ justifyContent: 'space-between', padding: '6px 22px' }}>
          <div className="segmented" style={{ display: 'inline-flex', width: 'auto' }}>
            {['crop', 'arrow', 'rect', 'pen', 'redact', 'text'].map((tk) => (
              <button
                key={tk}
                type="button"
                className={`seg-btn ${tool === tk ? 'active' : ''}`}
                style={{ padding: '0 10px' }}
                onClick={() => setTool(tk)}
              >
                {t.imageEditor.tools[tk]}
              </button>
            ))}
          </div>
          {imgEl && (
            <span className="tabular">
              {cropPxW} × {cropPxH} px
            </span>
          )}
        </div>

        <div className="editor-stage" ref={stageRef}>
          {!imgEl ? (
            <div className="staged-Area-empty" style={{ borderBottom: 'none' }} onClick={pickImage}>
              <ImageIcon size={26} strokeWidth={1.5} />
              <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.imageEditor.dropTitle}</div>
            </div>
          ) : (
            <div className="editor-canvas-wrap">
              <canvas
                ref={canvasRef}
                width={displaySize.w}
                height={displaySize.h}
                style={{ width: displaySize.w, height: displaySize.h, cursor: tool === 'crop' ? 'crosshair' : 'crosshair' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              />
            </div>
          )}
        </div>
      </div>

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          {tool === 'crop' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.imageEditor.aspect}</span>
              <div className="chip-grid">
                {ASPECTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`fmt-chip ${aspectId === a.id ? 'active' : ''}`}
                    onClick={() => applyAspectPreset(a)}
                  >
                    {a.id === 'free' ? t.imageEditor.aspectFree : a.id}
                  </button>
                ))}
              </div>
            </div>
          )}

          {['arrow', 'rect', 'pen', 'text'].includes(tool) && (
            <div className="inspector-section">
              <span className="inspector-label">{t.imageEditor.strokeColor}</span>
              <div className="swatch-row">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`swatch-btn ${strokeColor === c ? 'active' : ''}`}
                    style={{ background: c }}
                    onClick={() => {
                      setStrokeColor(c);
                      if (tool === 'text') updateSelectedText({ color: c });
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {tool === 'redact' && (
            <div className="inspector-section">
              <span className="inspector-label">{t.imageEditor.redactStyle}</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${redactStyle === 'pixel' ? 'active' : ''}`}
                  onClick={() => setRedactStyle('pixel')}
                >
                  {t.imageEditor.redactPixel}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${redactStyle === 'black' ? 'active' : ''}`}
                  onClick={() => setRedactStyle('black')}
                >
                  {t.imageEditor.redactBlack}
                </button>
              </div>
            </div>
          )}

          {tool === 'text' && (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.imageEditor.textLabel}</span>
                <textarea
                  rows={2}
                  className="editor-textarea"
                  value={labelText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLabelText(val);
                    updateSelectedText({ text: val });
                  }}
                />
                <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>{t.imageEditor.textHint}</div>
              </div>

              <div className="inspector-section">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="inspector-label">{t.imageEditor.textSize}</span>
                  <span className="tabular" style={{ fontSize: 12 }}>
                    {textSize} px
                  </span>
                </div>
                <input
                  type="range"
                  className="range-input"
                  min="16"
                  max="140"
                  value={textSize}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTextSize(v);
                    updateSelectedText({ fontSize: v });
                  }}
                />
              </div>

              <div className="inspector-section">
                <span className="inspector-label">{t.imageEditor.textAlign}</span>
                <div className="segmented">
                  {[
                    { id: 'left', label: t.imageEditor.alignLeft },
                    { id: 'center', label: t.imageEditor.alignCenter },
                    { id: 'right', label: t.imageEditor.alignRight }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`seg-btn ${textAlign === opt.id ? 'active' : ''}`}
                      onClick={() => {
                        setTextAlign(opt.id);
                        updateSelectedText({ align: opt.id });
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="inspector-section">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="inspector-label">{t.imageEditor.textAngle}</span>
                  <span className="tabular" style={{ fontSize: 12 }}>
                    {textAngle}°
                  </span>
                </div>
                <input
                  type="range"
                  className="range-input"
                  min="-180"
                  max="180"
                  step="5"
                  value={textAngle}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTextAngle(v);
                    updateSelectedText({ angle: v });
                  }}
                />
                <div className="chip-row">
                  {ANGLE_PRESETS.map((p) => (
                    <button
                      key={p.deg}
                      type="button"
                      className={`fmt-chip ${textAngle === p.deg ? 'active' : ''}`}
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      onClick={() => {
                        setTextAngle(p.deg);
                        updateSelectedText({ angle: p.deg });
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="inspector-section">
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={textBold}
                    onChange={(e) => {
                      const v = e.target.checked;
                      setTextBold(v);
                      updateSelectedText({ bold: v });
                    }}
                  />
                  {t.imageEditor.textBold}
                </label>
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={textBg === 'pill'}
                    onChange={(e) => {
                      const v = e.target.checked ? 'pill' : 'none';
                      setTextBg(v);
                      updateSelectedText({ bgStyle: v });
                    }}
                  />
                  {t.imageEditor.textBg}
                </label>
                {selectedTextId && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setAnnotations((prev) => prev.filter((a) => a.id !== selectedTextId));
                      setSelectedTextId(null);
                    }}
                  >
                    {t.imageEditor.deleteText}
                  </button>
                )}
              </div>
            </>
          )}

          <div className="inspector-section">
            <span className="inspector-label">{t.imageEditor.transform}</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
              <button
                type="button"
                className="fmt-chip"
                title={t.imageEditor.rotateLeft}
                onClick={() => setRotation((r) => (r + 270) % 360)}
              >
                <RotateCcw size={14} style={{ margin: '0 auto', display: 'block' }} />
              </button>
              <button
                type="button"
                className="fmt-chip"
                title={t.imageEditor.rotateRight}
                onClick={() => setRotation((r) => (r + 90) % 360)}
              >
                <RotateCw size={14} style={{ margin: '0 auto', display: 'block' }} />
              </button>
              <button
                type="button"
                className={`fmt-chip ${flipH ? 'active' : ''}`}
                title={t.imageEditor.flipH}
                onClick={() => setFlipH((v) => !v)}
              >
                <FlipHorizontal size={14} style={{ margin: '0 auto', display: 'block' }} />
              </button>
              <button
                type="button"
                className={`fmt-chip ${flipV ? 'active' : ''}`}
                title={t.imageEditor.flipV}
                onClick={() => setFlipV((v) => !v)}
              >
                <FlipVertical size={14} style={{ margin: '0 auto', display: 'block' }} />
              </button>
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.imageEditor.adjust}</span>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                <span>{t.imageEditor.brightness}</span>
                <span className="tabular">{brightness}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min="40"
                max="160"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                <span>{t.imageEditor.contrast}</span>
                <span className="tabular">{contrast}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min="40"
                max="160"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                <span>{t.imageEditor.saturation}</span>
                <span className="tabular">{saturation}%</span>
              </div>
              <input
                type="range"
                className="range-input"
                min="0"
                max="200"
                value={saturation}
                onChange={(e) => setSaturation(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.imageEditor.exportTitle}</span>
            <div className="chip-grid">
              {['png', 'jpg', 'webp'].map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`fmt-chip ${exportFmt === f ? 'active' : ''}`}
                  onClick={() => setExportFmt(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
            {exportFmt !== 'png' && (
              <div style={{ marginTop: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span>{t.imageEditor.quality}</span>
                  <span className="tabular">{exportQuality}%</span>
                </div>
                <input
                  type="range"
                  className="range-input"
                  min="40"
                  max="100"
                  value={exportQuality}
                  onChange={(e) => setExportQuality(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          {savedResult && (
            <div className="inspector-section">
              <span className="fmt-label ok" style={{ alignSelf: 'flex-start' }}>
                {formatBytes(savedResult.outputSize)}
              </span>
              <div style={{ fontSize: 11.5, color: 'var(--ink-2)', wordBreak: 'break-all' }}>
                {savedResult.outputPath}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.openFile(savedResult.outputPath)}
                >
                  <ExternalLink size={13} />
                  {t.common.open}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => window.hizli.files.revealInFolder(savedResult.outputPath)}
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
            disabled={!imgEl || busy}
            onClick={handleSave}
          >
            <Crop size={15} />
            {busy ? t.imageEditor.saving : t.imageEditor.saveBtn}
          </button>
        </div>
      </aside>
    </div>
  );
}
