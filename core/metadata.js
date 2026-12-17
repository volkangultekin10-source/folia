const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { PDFDocument } = require('pdf-lib');
const { getToolPaths } = require('./tools');
const { classifyExtension, buildUniqueOutputPath } = require('./converter');

function probeRaw(filePath) {
  return new Promise((resolve) => {
    const { ffprobe } = getToolPaths();
    if (!ffprobe) return resolve(null);
    execFile(
      ffprobe,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 10000, windowsHide: true, encoding: 'utf8' },
      (err, stdout) => {
        if (err || !stdout) return resolve(null);
        try {
          resolve(JSON.parse(stdout));
        } catch (_) {
          resolve(null);
        }
      }
    );
  });
}

async function inspectMetadata(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('Dosya bulunamadı.');

  const stat = fs.statSync(fullPath);
  const ext = path.extname(fullPath).replace('.', '').toLowerCase();
  const category = ext === 'pdf' ? 'pdf' : classifyExtension(fullPath);
  if (category === 'unsupported') {
    throw new Error('Bu dosya türü üst veri inceleme için desteklenmiyor.');
  }

  const technical = [];
  const metadata = [];
  let hasSensitiveMetadata = false;

  if (category === 'image') {
    const sharp = require('sharp');
    const meta = await sharp(fullPath).metadata();
    technical.push({ key: 'Format', value: String(meta.format || ext).toUpperCase() });
    if (meta.width && meta.height) {
      technical.push({ key: 'Boyutlar / Dimensions', value: `${meta.width} × ${meta.height} px` });
    }
    if (meta.space) technical.push({ key: 'Renk Uzayı / Color Space', value: meta.space });
    if (meta.channels) technical.push({ key: 'Kanallar / Channels', value: String(meta.channels) });
    if (meta.density) technical.push({ key: 'DPI', value: String(meta.density) });

    if (meta.exif) {
      hasSensitiveMetadata = true;
      metadata.push({ key: 'EXIF', value: `Mevcut (${meta.exif.length} B)` });
    }
    if (meta.xmp) {
      hasSensitiveMetadata = true;
      metadata.push({ key: 'XMP', value: `Mevcut (${meta.xmp.length} B)` });
    }
    if (meta.iptc) {
      hasSensitiveMetadata = true;
      metadata.push({ key: 'IPTC', value: `Mevcut (${meta.iptc.length} B)` });
    }
    if (meta.icc) {
      metadata.push({ key: 'ICC Profili', value: `Mevcut (${meta.icc.length} B)` });
    }
    if (meta.orientation) {
      metadata.push({ key: 'Yönelim / Orientation', value: String(meta.orientation) });
    }
  } else if (category === 'video' || category === 'audio') {
    const raw = await probeRaw(fullPath);
    const fmt = (raw && raw.format) || {};
    const streams = (raw && Array.isArray(raw.streams) && raw.streams) || [];
    const video = streams.find((s) => s.codec_type === 'video');
    const audio = streams.find((s) => s.codec_type === 'audio');

    if (fmt.format_long_name) technical.push({ key: 'Kapsayıcı / Container', value: fmt.format_long_name });
    if (fmt.duration) technical.push({ key: 'Süre / Duration', value: `${Math.round(Number(fmt.duration))} sn` });
    if (fmt.bit_rate) technical.push({ key: 'Bit Hızı / Bitrate', value: `${Math.round(Number(fmt.bit_rate) / 1000)} kbps` });
    if (video) technical.push({ key: 'Video Codec', value: `${video.codec_name} (${video.width}×${video.height})` });
    if (audio) technical.push({ key: 'Ses / Audio Codec', value: `${audio.codec_name} (${audio.sample_rate || '?'} Hz)` });

    const tags = fmt.tags || {};
    for (const [k, v] of Object.entries(tags)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        hasSensitiveMetadata = true;
        metadata.push({ key: k, value: String(v) });
      }
    }
  } else if (category === 'pdf') {
    const doc = await PDFDocument.load(fs.readFileSync(fullPath), {
      ignoreEncryption: true,
      updateMetadata: false
    });
    technical.push({ key: 'Sayfa Sayısı / Pages', value: String(doc.getPageCount()) });

    const fields = [
      ['Title / Başlık', doc.getTitle()],
      ['Author / Yazar', doc.getAuthor()],
      ['Subject / Konu', doc.getSubject()],
      ['Keywords', doc.getKeywords()],
      ['Creator', doc.getCreator()],
      ['Producer', doc.getProducer()],
      ['CreationDate', doc.getCreationDate() ? doc.getCreationDate().toISOString() : ''],
      ['ModificationDate', doc.getModificationDate() ? doc.getModificationDate().toISOString() : '']
    ];

    for (const [k, v] of fields) {
      if (v && String(v).trim()) {
        hasSensitiveMetadata = true;
        metadata.push({ key: k, value: String(v) });
      }
    }
  }

  return {
    path: fullPath,
    name: path.basename(fullPath),
    ext,
    category,
    size: stat.size,
    hasSensitiveMetadata,
    technical,
    metadata
  };
}

async function stripMetadata({ filePath, store }) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('Dosya bulunamadı.');

  const inputStat = fs.statSync(fullPath);
  const ext = path.extname(fullPath).replace('.', '').toLowerCase();
  const category = ext === 'pdf' ? 'pdf' : classifyExtension(fullPath);
  const settings = store.getSettings();
  const outputPath = buildUniqueOutputPath(fullPath, ext, 'clean', settings);

  if (category === 'image') {
    const sharp = require('sharp');
    const pipe = sharp(fullPath).rotate();
    if (ext === 'jpg' || ext === 'jpeg') {
      await pipe.jpeg({ quality: 95, mozjpeg: true }).toFile(outputPath);
    } else if (ext === 'webp') {
      await pipe.webp({ quality: 92 }).toFile(outputPath);
    } else if (ext === 'avif') {
      await pipe.avif({ quality: 80 }).toFile(outputPath);
    } else if (ext === 'tiff' || ext === 'tif') {
      await pipe.tiff({ compression: 'lzw' }).toFile(outputPath);
    } else {
      await pipe.png().toFile(outputPath);
    }
  } else if (category === 'pdf') {
    const srcDoc = await PDFDocument.load(fs.readFileSync(fullPath), {
      ignoreEncryption: true,
      updateMetadata: false
    });
    const cleanDoc = await PDFDocument.create({ updateMetadata: false });
    const copied = await cleanDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const p of copied) cleanDoc.addPage(p);
    if (cleanDoc.context && cleanDoc.context.trailerInfo && cleanDoc.context.trailerInfo.Info) {
      cleanDoc.context.delete(cleanDoc.context.trailerInfo.Info);
      delete cleanDoc.context.trailerInfo.Info;
    }
    const outBytes = await cleanDoc.save({ useObjectStreams: true });
    fs.writeFileSync(outputPath, outBytes);
  } else if (category === 'video' || category === 'audio') {
    const { ffmpeg } = getToolPaths();
    if (!ffmpeg) throw new Error('ffmpeg bulunamadı.');
    await new Promise((resolve, reject) => {
      execFile(
        ffmpeg,
        ['-y', '-i', fullPath, '-map_metadata', '-1', '-c', 'copy', outputPath],
        { timeout: 120000, windowsHide: true },
        (err, _stdout, stderr) => {
          if (err) return reject(new Error(stderr || err.message));
          resolve();
        }
      );
    });
  } else {
    throw new Error('Desteklenmeyen dosya türü.');
  }

  const outStat = fs.statSync(outputPath);
  store.addLibraryItem({
    kind: 'metadata',
    title: path.basename(outputPath),
    inputPath: fullPath,
    outputPath,
    format: ext,
    inputSize: inputStat.size,
    outputSize: outStat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    inputSize: inputStat.size,
    outputSize: outStat.size
  };
}

module.exports = {
  inspectMetadata,
  stripMetadata
};
