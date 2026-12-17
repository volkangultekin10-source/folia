const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { getToolPaths, probeMedia } = require('./tools');
const { buildUniqueOutputPath } = require('./converter');

async function saveEditedImage({ sourcePath, base64, format = 'png', quality = 90, store }) {
  if (!base64 || typeof base64 !== 'string') {
    throw new Error('Dışa aktarılacak görsel verisi eksik.');
  }

  const sharp = require('sharp');
  const settings = store.getSettings();
  const cleanBase64 = base64.replace(/^data:image\/\w+;base64,/, '');
  const rawBuffer = Buffer.from(cleanBase64, 'base64');

  const ext = ['jpg', 'jpeg', 'webp'].includes(String(format).toLowerCase())
    ? String(format).toLowerCase() === 'jpeg'
      ? 'jpg'
      : String(format).toLowerCase()
    : 'png';

  const baseInput = sourcePath && fs.existsSync(sourcePath)
    ? path.resolve(sourcePath)
    : path.join(settings.exportDir, 'edited-image.png');

  const outputPath = buildUniqueOutputPath(baseInput, ext, 'edited', settings);
  const q = Math.max(10, Math.min(100, Number(quality) || 90));

  let pipe = sharp(rawBuffer);
  if (ext === 'jpg') {
    pipe = pipe.flatten({ background: { r: 255, g: 255, b: 255 } }).jpeg({ quality: q, mozjpeg: true });
  } else if (ext === 'webp') {
    pipe = pipe.webp({ quality: q });
  } else {
    pipe = pipe.png({ compressionLevel: 9 });
  }

  await pipe.toFile(outputPath);

  const inputSize = sourcePath && fs.existsSync(sourcePath) ? fs.statSync(sourcePath).size : rawBuffer.length;
  const outStat = fs.statSync(outputPath);

  store.addLibraryItem({
    kind: 'edit',
    title: path.basename(outputPath),
    inputPath: sourcePath || null,
    outputPath,
    format: ext,
    inputSize,
    outputSize: outStat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    inputSize,
    outputSize: outStat.size
  };
}

function hasAudioStream(filePath) {
  return new Promise((resolve) => {
    const { ffprobe } = getToolPaths();
    if (!ffprobe) return resolve(false);
    execFile(
      ffprobe,
      ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', filePath],
      { timeout: 10000, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve(false);
        resolve(String(stdout || '').trim().length > 0);
      }
    );
  });
}

function computeKeepSegments(totalDuration, cutRanges = []) {
  const total = Math.max(0, Number(totalDuration) || 0);
  if (total <= 0.05) return [];

  const normalized = (Array.isArray(cutRanges) ? cutRanges : [])
    .map((r) => ({
      start: Math.max(0, Math.min(total, Number(r?.startSec ?? r?.start) || 0)),
      end: Math.max(0, Math.min(total, Number(r?.endSec ?? r?.end) || 0))
    }))
    .filter((r) => r.end - r.start > 0.05)
    .sort((a, b) => a.start - b.start);

  if (normalized.length === 0) {
    return [{ start: 0, end: total }];
  }

  const merged = [];
  for (const r of normalized) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end + 0.05) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }

  const keep = [];
  let cursor = 0;
  for (const cut of merged) {
    if (cut.start - cursor >= 0.05) {
      keep.push({
        start: Math.round(cursor * 1000) / 1000,
        end: Math.round(cut.start * 1000) / 1000
      });
    }
    cursor = Math.max(cursor, cut.end);
  }
  if (total - cursor >= 0.05) {
    keep.push({
      start: Math.round(cursor * 1000) / 1000,
      end: Math.round(total * 1000) / 1000
    });
  }

  return keep;
}

function runFfmpeg(ffmpeg, args, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    execFile(ffmpeg, args, { timeout: timeoutMs, windowsHide: true }, (err, _stdout, stderr) => {
      if (err) {
        return reject(new Error((stderr || err.message || 'FFmpeg hatası.').trim()));
      }
      resolve();
    });
  });
}

async function trimVideo({
  filePath,
  action = 'keep',
  startSec = 0,
  endSec = 0,
  cutRanges = [],
  totalDuration = 0,
  mode = 'precise',
  mute = false,
  store
}) {
  const fullPath = path.resolve(filePath || '');
  if (!fs.existsSync(fullPath)) {
    throw new Error('Video dosyası bulunamadı.');
  }

  const { ffmpeg } = getToolPaths();
  if (!ffmpeg) {
    throw new Error('ffmpeg bulunamadı (bin/ffmpeg.exe).');
  }

  const settings = store.getSettings();
  const inputStat = fs.statSync(fullPath);
  const sourceExt = path.extname(fullPath).replace('.', '').toLowerCase() || 'mp4';

  if (action === 'cutout') {
    const probe = await probeMedia(fullPath);
    const vidDuration = (probe && probe.duration > 0 ? probe.duration : Number(totalDuration)) || 0;
    if (vidDuration <= 0.1) {
      throw new Error('Video süresi okunamadı.');
    }

    const activeCuts =
      Array.isArray(cutRanges) && cutRanges.length > 0
        ? cutRanges
        : endSec > startSec
        ? [{ startSec, endSec }]
        : [];

    if (activeCuts.length === 0) {
      throw new Error('Çıkarılacak en az bir zaman aralığı belirleyin.');
    }

    const keepSegments = computeKeepSegments(vidDuration, activeCuts);
    if (keepSegments.length === 0) {
      throw new Error('Videonun tamamı çıkarılamaz, en az bir bölüm kalmalıdır.');
    }

    const targetExt = mode === 'gif' ? 'gif' : 'mp4';
    const outputPath = buildUniqueOutputPath(fullPath, targetExt, 'stitched', settings);
    const audioPresent = mode !== 'gif' && !mute && (await hasAudioStream(fullPath));

    const filterParts = [];
    const concatInputs = [];

    keepSegments.forEach((seg, idx) => {
      filterParts.push(
        `[0:v]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS[v${idx}]`
      );
      if (audioPresent) {
        filterParts.push(
          `[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`
        );
        concatInputs.push(`[v${idx}][a${idx}]`);
      } else {
        concatInputs.push(`[v${idx}]`);
      }
    });

    const concatOut = audioPresent ? '[outv][outa]' : '[outv]';
    filterParts.push(
      `${concatInputs.join('')}concat=n=${keepSegments.length}:v=1:a=${audioPresent ? 1 : 0}${concatOut}`
    );

    const args = ['-y', '-i', fullPath];

    if (mode === 'gif') {
      filterParts.push(
        `[outv]fps=15,scale='min(540,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse[gifv]`
      );
      args.push('-filter_complex', filterParts.join(';'), '-map', '[gifv]', '-loop', '0', outputPath);
    } else {
      args.push('-filter_complex', filterParts.join(';'), '-map', '[outv]');
      if (audioPresent) {
        args.push('-map', '[outa]', '-c:a', 'aac', '-b:a', '192k');
      } else {
        args.push('-an');
      }
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        'medium',
        '-crf',
        '21',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        outputPath
      );
    }

    await runFfmpeg(ffmpeg, args, 600000);
    if (!fs.existsSync(outputPath)) {
      throw new Error('Video birleştirme çıktısı oluşturulamadı.');
    }

    const outStat = fs.statSync(outputPath);
    const remainingDur = keepSegments.reduce((s, seg) => s + (seg.end - seg.start), 0);

    store.addLibraryItem({
      kind: 'edit',
      title: path.basename(outputPath),
      inputPath: fullPath,
      outputPath,
      format: targetExt,
      inputSize: inputStat.size,
      outputSize: outStat.size,
      createdAt: Date.now()
    });

    return {
      outputPath,
      inputSize: inputStat.size,
      outputSize: outStat.size,
      duration: Math.round(remainingDur * 10) / 10,
      segmentsKept: keepSegments.length
    };
  }

  // Default action: keep selected [startSec, endSec] interval
  const start = Math.max(0, Number(startSec) || 0);
  const end = Number(endSec) || 0;
  if (end <= start) {
    throw new Error('Bitiş zamanı başlangıç zamanından büyük olmalıdır.');
  }

  const clipDur = end - start;
  let targetExt = 'mp4';
  if (mode === 'gif') {
    targetExt = 'gif';
  } else if (mode === 'fast' && ['mp4', 'mkv', 'mov', 'webm'].includes(sourceExt)) {
    targetExt = sourceExt;
  }

  const outputPath = buildUniqueOutputPath(fullPath, targetExt, 'trimmed', settings);
  const args = ['-y', '-ss', start.toFixed(3), '-i', fullPath, '-t', clipDur.toFixed(3)];

  if (mode === 'gif') {
    args.push(
      '-vf',
      "fps=15,scale='min(540,iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
      '-loop',
      '0'
    );
  } else if (mode === 'precise') {
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p');
    if (mute) args.push('-an');
    else args.push('-c:a', 'aac', '-b:a', '192k');
    args.push('-movflags', '+faststart');
  } else {
    args.push('-c:v', 'copy');
    if (mute) args.push('-an');
    else args.push('-c:a', 'copy');
    args.push('-avoid_negative_ts', 'make_zero');
  }

  args.push(outputPath);

  await runFfmpeg(ffmpeg, args, 300000);
  if (!fs.existsSync(outputPath)) {
    throw new Error('Video kesme başarısız.');
  }

  const outStat = fs.statSync(outputPath);
  store.addLibraryItem({
    kind: 'edit',
    title: path.basename(outputPath),
    inputPath: fullPath,
    outputPath,
    format: targetExt,
    inputSize: inputStat.size,
    outputSize: outStat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    inputSize: inputStat.size,
    outputSize: outStat.size,
    duration: Math.round(clipDur * 10) / 10
  };
}

module.exports = {
  saveEditedImage,
  trimVideo,
  computeKeepSegments
};
