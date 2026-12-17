const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const { spawn, execFile } = require('child_process');
const { PDFDocument } = require('pdf-lib');
const { getToolPaths, probeMedia } = require('./tools');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.tiff', '.tif', '.gif', '.bmp', '.ico']);
const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.mov', '.webm', '.avi', '.m4v', '.flv', '.wmv', '.ts']);
const AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.flac', '.ogg', '.opus', '.aac', '.wma']);

function classifyExtension(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  return 'unsupported';
}

function encodeIcoFrames(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let offset = 6 + frames.length * 16;

  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

function buildUniqueOutputPath(inputPath, targetExt, suffix, settings) {
  const cleanExt = targetExt.replace(/^\./, '').toLowerCase();
  const baseDir = settings.saveNextToSource ? path.dirname(inputPath) : settings.exportDir;
  fs.mkdirSync(baseDir, { recursive: true });

  const parsed = path.parse(inputPath);
  const tag = suffix ? ` (${suffix})` : '';
  let candidate = path.join(baseDir, `${parsed.name}${tag}.${cleanExt}`);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(baseDir, `${parsed.name}${tag} (${counter}).${cleanExt}`);
    counter += 1;
  }
  return candidate;
}

class MediaProcessor extends EventEmitter {
  constructor(store) {
    super();
    this.store = store;
    this.jobs = [];
    this.activeProcs = new Map(); // id -> ChildProcess
    this.activeSharpCount = 0;
    this.cancelledIds = new Set();
  }

  getJobs() {
    return this.jobs;
  }

  emitJob(job) {
    job.updatedAt = Date.now();
    this.emit('job', job);
  }

  async inspectFiles(filePaths) {
    const list = Array.isArray(filePaths) ? filePaths : [];
    const results = [];
    let sharp = null;
    try {
      sharp = require('sharp');
    } catch (_) {
      sharp = null;
    }

    for (const rawPath of list) {
      if (typeof rawPath !== 'string' || !rawPath.trim()) continue;
      const fullPath = path.resolve(rawPath.trim());
      if (!fs.existsSync(fullPath)) continue;

      let stat;
      try {
        stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;
      } catch (_) {
        continue;
      }

      const category = classifyExtension(fullPath);
      const ext = path.extname(fullPath).replace('.', '').toLowerCase();
      const item = {
        path: fullPath,
        name: path.basename(fullPath),
        ext,
        category,
        size: stat.size,
        width: 0,
        height: 0,
        duration: 0,
        thumbnail: null
      };

      if (category === 'image' && sharp && ext !== 'ico') {
        try {
          const meta = await sharp(fullPath).metadata();
          item.width = meta.width || 0;
          item.height = meta.height || 0;
          const thumbBuf = await sharp(fullPath)
            .rotate()
            .resize(160, 160, { fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 75 })
            .toBuffer();
          item.thumbnail = `data:image/jpeg;base64,${thumbBuf.toString('base64')}`;
        } catch (_) {
          // ignore preview failure
        }
      } else if (category === 'video' || category === 'audio') {
        const probe = await probeMedia(fullPath);
        if (probe) {
          item.duration = probe.duration || 0;
          item.width = probe.width || 0;
          item.height = probe.height || 0;
          item.bitrate = probe.bitrate || 0;
        }
      }

      results.push(item);
    }

    return results;
  }

  enqueueJobs({ mode = 'convert', files = [], options = {} }) {
    const created = [];
    const targetFmtOpt = String(options.targetFormat || '').toLowerCase();

    if (mode === 'convert' && targetFmtOpt === 'pdf' && options.combineToSinglePdf) {
      const validImages = files.filter(
        (f) => typeof f === 'string' && fs.existsSync(f) && classifyExtension(f) === 'image'
      );
      if (validImages.length > 1) {
        const firstPath = validImages[0];
        const totalSize = validImages.reduce((sum, p) => {
          try {
            return sum + fs.statSync(p).size;
          } catch (_) {
            return sum;
          }
        }, 0);
        const sourceExt = path.extname(firstPath).replace('.', '').toLowerCase();
        const job = {
          id: crypto.randomUUID(),
          mode,
          category: 'image',
          inputPath: firstPath,
          inputPaths: validImages,
          title: `${path.basename(firstPath)} (+${validImages.length - 1} görsel)`,
          sourceFormat: sourceExt,
          targetFormat: 'pdf',
          options: { ...options },
          inputSize: totalSize,
          outputSize: null,
          outputPath: null,
          status: 'queued',
          percent: 0,
          stage: 'Sırada bekleniyor...',
          error: null,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        this.jobs.unshift(job);
        if (this.jobs.length > 100) this.jobs = this.jobs.slice(0, 100);
        created.push(job);
        this.emitJob(job);
        this.processQueue();
        return created;
      }
    }

    for (const filePath of files) {
      if (typeof filePath !== 'string' || !fs.existsSync(filePath)) continue;
      const category = classifyExtension(filePath);
      if (category === 'unsupported') continue;

      const inputStat = fs.statSync(filePath);
      const sourceExt = path.extname(filePath).replace('.', '').toLowerCase();
      const targetFormat = (options.targetFormat && options.targetFormat !== 'auto'
        ? options.targetFormat
        : sourceExt
      ).toLowerCase();

      const job = {
        id: crypto.randomUUID(),
        mode, // 'convert' | 'compress'
        category,
        inputPath: filePath,
        title: path.basename(filePath),
        sourceFormat: sourceExt,
        targetFormat,
        options: { ...options },
        inputSize: inputStat.size,
        outputSize: null,
        outputPath: null,
        status: 'queued',
        percent: 0,
        stage: 'Sırada bekleniyor...',
        error: null,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      this.jobs.unshift(job);
      if (this.jobs.length > 100) this.jobs = this.jobs.slice(0, 100);
      created.push(job);
      this.emitJob(job);
    }

    this.processQueue();
    return created;
  }

  processQueue() {
    const maxConcurrent = this.store.getSettings().maxConcurrent || 3;
    const runningCount = this.activeProcs.size + this.activeSharpCount;
    if (runningCount >= maxConcurrent) return;

    const queued = [...this.jobs].reverse().filter((j) => j.status === 'queued');
    for (const job of queued) {
      if (this.activeProcs.size + this.activeSharpCount >= maxConcurrent) break;
      this.runJob(job);
    }
  }

  async runJob(job) {
    if (job.category === 'image') {
      this.activeSharpCount += 1;
      try {
        await this.processImageJob(job);
      } finally {
        this.activeSharpCount = Math.max(0, this.activeSharpCount - 1);
        this.processQueue();
      }
      return;
    }

    await this.processFfmpegJob(job);
  }

  async encodeImageBuffer(sharp, inputPath, format, quality, maxWidth) {
    let pipeline = sharp(inputPath).rotate();
    if (maxWidth && Number(maxWidth) > 0) {
      pipeline = pipeline.resize({
        width: Number(maxWidth),
        height: Number(maxWidth),
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    const q = Math.max(10, Math.min(100, Number(quality) || 84));
    switch (format) {
      case 'jpg':
      case 'jpeg':
        return pipeline.jpeg({ quality: q, mozjpeg: true }).toBuffer();
      case 'webp':
        return pipeline.webp({ quality: q, effort: 5 }).toBuffer();
      case 'avif':
        return pipeline.avif({ quality: Math.max(15, Math.min(90, q)), effort: 4 }).toBuffer();
      case 'png':
        return pipeline
          .png({ compressionLevel: 9, palette: q < 92, quality: Math.max(20, q) })
          .toBuffer();
      case 'tiff':
        return pipeline.tiff({ quality: q, compression: 'lzw' }).toBuffer();
      case 'gif':
        return pipeline.gif().toBuffer();
      default:
        return pipeline.webp({ quality: q }).toBuffer();
    }
  }

  async imagesToPdfBuffer({ sharp, inputPaths, pageSize = 'a4', quality = 88, maxWidth = 0 }) {
    const doc = await PDFDocument.create();
    const q = Math.max(20, Math.min(100, Number(quality) || 88));

    for (const filePath of inputPaths) {
      if (!fs.existsSync(filePath)) continue;
      let pipe = sharp(filePath).rotate();
      if (maxWidth && Number(maxWidth) > 0) {
        pipe = pipe.resize({
          width: Number(maxWidth),
          height: Number(maxWidth),
          fit: 'inside',
          withoutEnlargement: true
        });
      }
      const { data, info } = await pipe.toBuffer({ resolveWithObject: true });
      const hasAlpha = Boolean(info.channels === 4 || info.hasAlpha);

      let embedded;
      if (hasAlpha) {
        const pngBuf = await sharp(data).png({ compressionLevel: 9 }).toBuffer();
        embedded = await doc.embedPng(pngBuf);
      } else {
        const jpgBuf = await sharp(data).jpeg({ quality: q, mozjpeg: true }).toBuffer();
        embedded = await doc.embedJpg(jpgBuf);
      }

      const imgW = embedded.width;
      const imgH = embedded.height;

      if (pageSize === 'fit') {
        const page = doc.addPage([imgW, imgH]);
        page.drawImage(embedded, { x: 0, y: 0, width: imgW, height: imgH });
      } else {
        const a4W = 595.28;
        const a4H = 841.89;
        const margin = 24;
        const maxW = a4W - margin * 2;
        const maxH = a4H - margin * 2;
        const scale = Math.min(maxW / imgW, maxH / imgH, 1);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const page = doc.addPage([a4W, a4H]);
        page.drawImage(embedded, {
          x: (a4W - drawW) / 2,
          y: (a4H - drawH) / 2,
          width: drawW,
          height: drawH
        });
      }
    }

    const pdfBytes = await doc.save();
    return Buffer.from(pdfBytes);
  }

  async processImageJob(job) {
    let sharp;
    try {
      sharp = require('sharp');
    } catch (err) {
      job.status = 'error';
      job.stage = 'Hata';
      job.error = `Görsel motoru (sharp) yüklenemedi: ${err.message}`;
      this.emitJob(job);
      return;
    }

    const settings = this.store.getSettings();
    const opts = job.options || {};
    let fmt = job.targetFormat || 'webp';
    if (fmt === 'jpeg') fmt = 'jpg';
    if (fmt === 'bmp') fmt = 'png';

    const suffix = job.mode === 'compress' ? 'compressed' : 'converted';
    const outputPath = buildUniqueOutputPath(job.inputPath, fmt, suffix, settings);

    job.status = 'processing';
    job.percent = 20;
    job.stage = job.mode === 'compress' ? 'Görsel sıkıştırılıyor...' : 'Görsel dönüştürülüyor...';
    this.emitJob(job);

    try {
      if (fmt === 'pdf') {
        const inputPaths = Array.isArray(job.inputPaths) && job.inputPaths.length > 0
          ? job.inputPaths
          : [job.inputPath];
        const pdfBuf = await this.imagesToPdfBuffer({
          sharp,
          inputPaths,
          pageSize: opts.pdfPageSize || 'a4',
          quality: opts.quality || 88,
          maxWidth: opts.maxWidth || 0
        });
        fs.writeFileSync(outputPath, pdfBuf);
      } else if (fmt === 'ico') {
        const sizes = [16, 32, 48, 256];
        const frames = [];
        for (const size of sizes) {
          const png = await sharp(job.inputPath)
            .rotate()
            .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .png()
            .toBuffer();
          frames.push({ size, png });
        }
        const icoBuf = encodeIcoFrames(frames);
        fs.writeFileSync(outputPath, icoBuf);
      } else if (job.mode === 'compress' && Number(opts.targetSizeKB) > 0) {
        const targetBytes = Number(opts.targetSizeKB) * 1024;
        const compressFmt = ['jpg', 'webp', 'avif', 'png'].includes(fmt) ? fmt : 'webp';

        let low = 12;
        let high = 95;
        let bestBuf = null;
        let maxW = Number(opts.maxWidth) || 0;

        for (let iter = 0; iter < 6; iter += 1) {
          const mid = Math.round((low + high) / 2);
          job.percent = 25 + iter * 10;
          this.emitJob(job);

          const buf = await this.encodeImageBuffer(sharp, job.inputPath, compressFmt, mid, maxW);
          if (buf.length <= targetBytes) {
            bestBuf = buf;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        // If minimum quality still exceeded target, scale down gradually up to 3 steps
        if (!bestBuf) {
          const meta = await sharp(job.inputPath).metadata();
          let currentW = maxW || meta.width || 1920;
          for (let step = 0; step < 3; step += 1) {
            currentW = Math.max(320, Math.round(currentW * 0.72));
            const buf = await this.encodeImageBuffer(sharp, job.inputPath, compressFmt, 35, currentW);
            bestBuf = buf;
            if (buf.length <= targetBytes) break;
          }
        }

        fs.writeFileSync(outputPath, bestBuf);
      } else {
        const buf = await this.encodeImageBuffer(
          sharp,
          job.inputPath,
          fmt,
          opts.quality || (job.mode === 'compress' ? 74 : 88),
          opts.maxWidth || 0
        );
        fs.writeFileSync(outputPath, buf);
      }

      if (this.cancelledIds.has(job.id)) {
        this.cancelledIds.delete(job.id);
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        job.status = 'cancelled';
        job.stage = 'İptal edildi';
        this.emitJob(job);
        return;
      }

      const outStat = fs.statSync(outputPath);
      job.outputPath = outputPath;
      job.outputSize = outStat.size;
      job.percent = 100;
      job.status = 'completed';
      job.stage = 'Tamamlandı';
      this.emitJob(job);

      this.store.addLibraryItem({
        id: job.id,
        kind: job.mode === 'compress' ? 'compress' : 'convert',
        title: path.basename(outputPath),
        inputPath: job.inputPath,
        outputPath,
        format: fmt,
        inputSize: job.inputSize,
        outputSize: outStat.size,
        createdAt: Date.now()
      });
    } catch (err) {
      job.status = 'error';
      job.stage = 'Hata';
      job.error = err.message;
      this.emitJob(job);
    }
  }

  async processFfmpegJob(job) {
    const { ffmpeg } = getToolPaths();
    if (!ffmpeg) {
      job.status = 'error';
      job.stage = 'Hata';
      job.error = 'ffmpeg bulunamadı (bin/ffmpeg.exe).';
      this.emitJob(job);
      this.processQueue();
      return;
    }

    const settings = this.store.getSettings();
    const opts = job.options || {};
    const fmt = job.targetFormat || (job.category === 'audio' ? 'mp3' : 'mp4');
    const suffix = job.mode === 'compress' ? 'compressed' : 'converted';
    const outputPath = buildUniqueOutputPath(job.inputPath, fmt, suffix, settings);

    job.status = 'processing';
    job.percent = 2;
    job.stage = 'Medya analiz ediliyor...';
    this.emitJob(job);

    const probe = await probeMedia(job.inputPath);
    const durationSec = probe && probe.duration > 0 ? probe.duration : 0;

    const args = ['-y', '-i', job.inputPath];
    const isAudioTarget = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus'].includes(fmt);

    if (isAudioTarget) {
      args.push('-vn');
      const bitrate = opts.bitrate || (job.mode === 'compress' ? '128k' : '192k');
      if (fmt === 'mp3') {
        args.push('-c:a', 'libmp3lame', '-b:a', bitrate);
      } else if (fmt === 'm4a') {
        args.push('-c:a', 'aac', '-b:a', bitrate);
      } else if (fmt === 'wav') {
        args.push('-c:a', 'pcm_s16le');
      } else if (fmt === 'flac') {
        args.push('-c:a', 'flac');
      } else if (fmt === 'ogg') {
        args.push('-c:a', 'libvorbis', '-b:a', bitrate);
      } else if (fmt === 'opus') {
        args.push('-c:a', 'libopus', '-b:a', bitrate);
      }
    } else if (fmt === 'gif') {
      const width = Number(opts.maxWidth) || 540;
      args.push(
        '-vf',
        `fps=15,scale='min(${width},iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        '-loop',
        '0'
      );
    } else {
      const filters = [];
      if (opts.maxHeight && Number(opts.maxHeight) > 0) {
        const h = Number(opts.maxHeight);
        filters.push(`scale=-2:'min(ih,${h})'`);
      }
      if (filters.length > 0) {
        args.push('-vf', filters.join(','));
      }

      if (fmt === 'webm') {
        const crf = opts.preset === 'aggressive' ? '36' : opts.preset === 'light' ? '26' : '31';
        args.push('-c:v', 'libvpx-vp9', '-crf', crf, '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k');
      } else {
        if (job.mode === 'compress' && Number(opts.targetSizeMB) > 0 && durationSec > 0) {
          const targetMB = Number(opts.targetSizeMB);
          const totalKbps = Math.max(180, Math.floor((targetMB * 8192 * 0.94) / durationSec));
          const audioKbps = totalKbps < 400 ? 64 : totalKbps < 900 ? 96 : 128;
          const videoKbps = Math.max(120, totalKbps - audioKbps);
          args.push(
            '-c:v', 'libx264',
            '-preset', 'medium',
            '-b:v', `${videoKbps}k`,
            '-maxrate', `${Math.round(videoKbps * 1.25)}k`,
            '-bufsize', `${videoKbps * 2}k`,
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', `${audioKbps}k`
          );
        } else {
          const crf =
            opts.preset === 'aggressive'
              ? '33'
              : opts.preset === 'balanced'
              ? '28'
              : opts.preset === 'light'
              ? '23'
              : '21';
          args.push(
            '-c:v', 'libx264',
            '-preset', 'medium',
            '-crf', crf,
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', job.mode === 'compress' ? '128k' : '192k'
          );
        }
        if (fmt === 'mp4' || fmt === 'mov') {
          args.push('-movflags', '+faststart');
        }
      }
    }

    args.push('-progress', 'pipe:1', '-nostats', outputPath);

    job.stage = job.mode === 'compress' ? 'Sıkıştırılıyor...' : 'Dönüştürülüyor...';
    this.emitJob(job);

    const proc = spawn(ffmpeg, args, { windowsHide: true });
    this.activeProcs.set(job.id, proc);

    let stdoutBuf = '';
    let stderrLines = [];
    let lastEmit = 0;

    proc.stdout.on('data', (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith('out_time_us=') && durationSec > 0) {
          const us = Number(line.split('=')[1]);
          if (!Number.isNaN(us) && us >= 0) {
            const pct = Math.min(99, Math.max(2, Math.round((us / (durationSec * 1e6)) * 1000) / 10));
            job.percent = pct;
            const now = Date.now();
            if (now - lastEmit >= 200) {
              lastEmit = now;
              this.emitJob(job);
            }
          }
        }
      }
    });

    proc.stderr.on('data', (chunk) => {
      for (const l of chunk.toString('utf8').split(/\r?\n/)) {
        const trimmed = l.trim();
        if (trimmed) {
          stderrLines.push(trimmed);
          if (stderrLines.length > 20) stderrLines.shift();
        }
      }
    });

    proc.on('error', (err) => {
      this.activeProcs.delete(job.id);
      job.status = 'error';
      job.stage = 'Hata';
      job.error = err.message;
      this.emitJob(job);
      this.processQueue();
    });

    proc.on('close', (code) => {
      this.activeProcs.delete(job.id);

      if (this.cancelledIds.has(job.id)) {
        this.cancelledIds.delete(job.id);
        if (fs.existsSync(outputPath)) {
          try {
            fs.unlinkSync(outputPath);
          } catch (_) {
            // ignore
          }
        }
        job.status = 'cancelled';
        job.stage = 'İptal edildi';
      } else if (code === 0 && fs.existsSync(outputPath)) {
        const outStat = fs.statSync(outputPath);
        job.outputPath = outputPath;
        job.outputSize = outStat.size;
        job.percent = 100;
        job.status = 'completed';
        job.stage = 'Tamamlandı';
        job.error = null;

        this.store.addLibraryItem({
          id: job.id,
          kind: job.mode === 'compress' ? 'compress' : 'convert',
          title: path.basename(outputPath),
          inputPath: job.inputPath,
          outputPath,
          format: fmt,
          inputSize: job.inputSize,
          outputSize: outStat.size,
          createdAt: Date.now()
        });
      } else {
        job.status = 'error';
        job.stage = 'Hata';
        job.error = stderrLines[stderrLines.length - 1] || `İşlem başarısız (kod ${code}).`;
      }

      this.emitJob(job);
      this.processQueue();
    });
  }

  cancelOrRemove(id) {
    const idx = this.jobs.findIndex((j) => j.id === id);
    if (idx === -1) return false;
    const job = this.jobs[idx];

    if (job.status === 'processing') {
      this.cancelledIds.add(id);
      const proc = this.activeProcs.get(id);
      if (proc && proc.pid) {
        if (process.platform === 'win32') {
          execFile('taskkill', ['/pid', String(proc.pid), '/t', '/f'], () => {});
        } else {
          proc.kill('SIGTERM');
        }
      }
      job.status = 'cancelled';
      job.stage = 'İptal ediliyor...';
      this.emitJob(job);
      return true;
    }

    if (job.status === 'queued') {
      job.status = 'cancelled';
      job.stage = 'İptal edildi';
      this.emitJob(job);
      return true;
    }

    this.jobs.splice(idx, 1);
    this.emit('removed', { id });
    return true;
  }

  clearFinished() {
    this.jobs = this.jobs.filter((j) => j.status === 'processing' || j.status === 'queued');
    this.emit('cleared');
  }

  stopAll() {
    for (const [id, proc] of this.activeProcs.entries()) {
      this.cancelledIds.add(id);
      if (proc && proc.pid && process.platform === 'win32') {
        execFile('taskkill', ['/pid', String(proc.pid), '/t', '/f'], () => {});
      } else if (proc) {
        proc.kill('SIGTERM');
      }
    }
  }
}

module.exports = {
  MediaProcessor,
  classifyExtension,
  buildUniqueOutputPath
};
