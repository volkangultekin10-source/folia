const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { buildUniqueOutputPath } = require('./converter');

function getOutDir(sourcePath, settings) {
  const baseDir = settings.saveNextToSource && sourcePath
    ? path.dirname(sourcePath)
    : settings.exportDir;
  fs.mkdirSync(baseDir, { recursive: true });
  return baseDir;
}

function buildUniqueSubdir(parentDir, baseName) {
  fs.mkdirSync(parentDir, { recursive: true });
  let candidate = path.join(parentDir, baseName);
  let i = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(parentDir, `${baseName} (${i})`);
    i += 1;
  }
  fs.mkdirSync(candidate, { recursive: true });
  return candidate;
}

function parsePageRanges(rangesStr, maxPages) {
  if (!rangesStr || !String(rangesStr).trim()) {
    return Array.from({ length: maxPages }, (_, idx) => idx);
  }
  const indices = new Set();
  const tokens = String(rangesStr).split(/[,;\s]+/).filter(Boolean);

  for (const token of tokens) {
    const dash = token.match(/^(\d+)-(\d+)$/);
    if (dash) {
      let a = Number(dash[1]);
      let b = Number(dash[2]);
      if (a > b) [a, b] = [b, a];
      for (let p = a; p <= b; p += 1) {
        if (p >= 1 && p <= maxPages) indices.add(p - 1);
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= maxPages) indices.add(p - 1);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

async function inspectPdf(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('PDF dosyası bulunamadı.');
  const bytes = fs.readFileSync(fullPath);
  const stat = fs.statSync(fullPath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });

  return {
    path: fullPath,
    name: path.basename(fullPath),
    size: stat.size,
    pageCount: doc.getPageCount(),
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || ''
  };
}

function readPdfBytes(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('PDF dosyası bulunamadı.');
  return fs.readFileSync(fullPath).toString('base64');
}

async function mergePdfs({ files, outputName, store }) {
  if (!Array.isArray(files) || files.length < 2) {
    throw new Error('Birleştirmek için en az 2 PDF seçin.');
  }
  const settings = store.getSettings();
  const merged = await PDFDocument.create();

  for (const filePath of files) {
    const bytes = fs.readFileSync(path.resolve(filePath));
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) merged.addPage(page);
  }

  const baseInput = path.resolve(files[0]);
  const cleanName = (outputName || '').trim().replace(/\.pdf$/i, '') || `${path.parse(baseInput).name} (merged)`;
  const fakeInput = path.join(path.dirname(baseInput), `${cleanName}.pdf`);
  const outputPath = buildUniqueOutputPath(fakeInput, 'pdf', '', settings);

  const outBytes = await merged.save({ useObjectStreams: true });
  fs.writeFileSync(outputPath, outBytes);
  const stat = fs.statSync(outputPath);

  store.addLibraryItem({
    kind: 'pdf',
    title: path.basename(outputPath),
    inputPath: baseInput,
    outputPath,
    format: 'pdf',
    outputSize: stat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    outputSize: stat.size,
    pageCount: merged.getPageCount()
  };
}

async function splitPdf({ filePath, mode = 'extract', ranges = '', store }) {
  const fullPath = path.resolve(filePath);
  const bytes = fs.readFileSync(fullPath);
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const totalPages = src.getPageCount();
  const indices = parsePageRanges(ranges, totalPages);

  if (indices.length === 0) {
    throw new Error(`Geçerli sayfa bulunamadı (toplam ${totalPages} sayfa).`);
  }

  const settings = store.getSettings();

  if (mode === 'burst') {
    const parentDir = getOutDir(fullPath, settings);
    const outDir = buildUniqueSubdir(parentDir, `${path.parse(fullPath).name}_sayfalar`);
    const createdFiles = [];

    for (const idx of indices) {
      const partDoc = await PDFDocument.create();
      const [page] = await partDoc.copyPages(src, [idx]);
      partDoc.addPage(page);
      const outBytes = await partDoc.save({ useObjectStreams: true });
      const fileOut = path.join(outDir, `sayfa-${String(idx + 1).padStart(3, '0')}.pdf`);
      fs.writeFileSync(fileOut, outBytes);
      createdFiles.push(fileOut);
    }

    if (createdFiles[0]) {
      store.addLibraryItem({
        kind: 'pdf',
        title: `${path.basename(outDir)} (${createdFiles.length} PDF)`,
        inputPath: fullPath,
        outputPath: createdFiles[0],
        format: 'pdf',
        outputSize: fs.statSync(createdFiles[0]).size,
        createdAt: Date.now()
      });
    }

    return {
      mode: 'burst',
      outputDir: outDir,
      outputPath: createdFiles[0] || outDir,
      count: createdFiles.length,
      files: createdFiles
    };
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(src, indices);
  for (const page of copied) outDoc.addPage(page);

  const outputPath = buildUniqueOutputPath(fullPath, 'pdf', 'split', settings);
  const outBytes = await outDoc.save({ useObjectStreams: true });
  fs.writeFileSync(outputPath, outBytes);
  const stat = fs.statSync(outputPath);

  store.addLibraryItem({
    kind: 'pdf',
    title: path.basename(outputPath),
    inputPath: fullPath,
    outputPath,
    format: 'pdf',
    outputSize: stat.size,
    createdAt: Date.now()
  });

  return {
    mode: 'extract',
    outputPath,
    outputSize: stat.size,
    pageCount: outDoc.getPageCount()
  };
}

async function imagesToPdf({ files, pageSize = 'a4', margin = 24, store }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('En az bir görsel seçin.');
  }
  const sharp = require('sharp');
  const settings = store.getSettings();
  const doc = await PDFDocument.create();

  for (const filePath of files) {
    const fullPath = path.resolve(filePath);
    if (!fs.existsSync(fullPath)) continue;
    const meta = await sharp(fullPath).rotate().metadata();

    let embedded;
    if (meta.hasAlpha) {
      const pngBuf = await sharp(fullPath).rotate().png().toBuffer();
      embedded = await doc.embedPng(pngBuf);
    } else {
      const jpgBuf = await sharp(fullPath).rotate().jpeg({ quality: 90 }).toBuffer();
      embedded = await doc.embedJpg(jpgBuf);
    }

    const imgW = embedded.width;
    const imgH = embedded.height;

    if (pageSize === 'fit') {
      const page = doc.addPage([imgW, imgH]);
      page.drawImage(embedded, { x: 0, y: 0, width: imgW, height: imgH });
    } else {
      const A4_W = 595.28;
      const A4_H = 841.89;
      const m = Number(margin) || 24;
      const availW = A4_W - m * 2;
      const availH = A4_H - m * 2;
      const scale = Math.min(availW / imgW, availH / imgH, 1);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const x = (A4_W - drawW) / 2;
      const y = (A4_H - drawH) / 2;

      const page = doc.addPage([A4_W, A4_H]);
      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }
  }

  if (doc.getPageCount() === 0) {
    throw new Error('Geçerli görsel bulunamadı.');
  }

  const baseInput = path.resolve(files[0]);
  const outputPath = buildUniqueOutputPath(baseInput, 'pdf', 'images', settings);
  const outBytes = await doc.save({ useObjectStreams: true });
  fs.writeFileSync(outputPath, outBytes);
  const stat = fs.statSync(outputPath);

  store.addLibraryItem({
    kind: 'pdf',
    title: path.basename(outputPath),
    inputPath: baseInput,
    outputPath,
    format: 'pdf',
    outputSize: stat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    outputSize: stat.size,
    pageCount: doc.getPageCount()
  };
}

async function compressPdfStructural({ filePath, store }) {
  const fullPath = path.resolve(filePath);
  const inputStat = fs.statSync(fullPath);
  const bytes = fs.readFileSync(fullPath);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const settings = store.getSettings();

  const outputPath = buildUniqueOutputPath(fullPath, 'pdf', 'compressed', settings);
  const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  fs.writeFileSync(outputPath, outBytes);
  const outStat = fs.statSync(outputPath);

  store.addLibraryItem({
    kind: 'pdf',
    title: path.basename(outputPath),
    inputPath: fullPath,
    outputPath,
    format: 'pdf',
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

async function saveRenderedPdfResult({
  sourcePdfPath,
  mode = 'images',
  pages = [],
  format = 'png',
  store
}) {
  const fullPath = path.resolve(sourcePdfPath);
  const settings = store.getSettings();
  if (!Array.isArray(pages) || pages.length === 0) {
    throw new Error('İşlenecek PDF sayfası bulunamadı.');
  }

  if (mode === 'compress-pdf') {
    const inputStat = fs.statSync(fullPath);
    const doc = await PDFDocument.create();

    for (const p of pages) {
      const buf = Buffer.from(p.base64, 'base64');
      const img = await doc.embedJpg(buf);
      const pageW = p.ptWidth || img.width;
      const pageH = p.ptHeight || img.height;
      const page = doc.addPage([pageW, pageH]);
      page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });
    }

    const outputPath = buildUniqueOutputPath(fullPath, 'pdf', 'compressed', settings);
    const outBytes = await doc.save({ useObjectStreams: true });
    fs.writeFileSync(outputPath, outBytes);
    const outStat = fs.statSync(outputPath);

    store.addLibraryItem({
      kind: 'pdf',
      title: path.basename(outputPath),
      inputPath: fullPath,
      outputPath,
      format: 'pdf',
      inputSize: inputStat.size,
      outputSize: outStat.size,
      createdAt: Date.now()
    });

    return {
      mode: 'compress-pdf',
      outputPath,
      inputSize: inputStat.size,
      outputSize: outStat.size
    };
  }

  const ext = format === 'jpg' ? 'jpg' : 'png';
  const parentDir = getOutDir(fullPath, settings);
  const outDir = buildUniqueSubdir(parentDir, `${path.parse(fullPath).name}_gorseller`);
  const createdFiles = [];

  for (const p of pages) {
    const buf = Buffer.from(p.base64, 'base64');
    const fileOut = path.join(outDir, `sayfa-${String(p.pageNum).padStart(3, '0')}.${ext}`);
    fs.writeFileSync(fileOut, buf);
    createdFiles.push(fileOut);
  }

  if (createdFiles[0]) {
    store.addLibraryItem({
      kind: 'pdf',
      title: `${path.basename(outDir)} (${createdFiles.length} ${ext.toUpperCase()})`,
      inputPath: fullPath,
      outputPath: createdFiles[0],
      format: ext,
      outputSize: fs.statSync(createdFiles[0]).size,
      createdAt: Date.now()
    });
  }

  return {
    mode: 'images',
    outputDir: outDir,
    outputPath: createdFiles[0] || outDir,
    count: createdFiles.length,
    files: createdFiles
  };
}

module.exports = {
  parsePageRanges,
  inspectPdf,
  readPdfBytes,
  mergePdfs,
  splitPdf,
  imagesToPdf,
  compressPdfStructural,
  saveRenderedPdfResult
};
