const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { getSevenZipPath } = require('./tools');
const { buildUniqueOutputPath } = require('./converter');

function runSevenZip(args) {
  return new Promise((resolve, reject) => {
    const bin = getSevenZipPath();
    if (!bin) return reject(new Error('7-Zip motoru bulunamadı.'));
    execFile(
      bin,
      args,
      { timeout: 180000, windowsHide: true, encoding: 'utf8', maxBuffer: 1024 * 1024 * 16 },
      (err, stdout, stderr) => {
        if (err) return reject(new Error((stderr || stdout || err.message).trim()));
        resolve(stdout || '');
      }
    );
  });
}

async function inspectArchive(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('Arşiv dosyası bulunamadı.');
  const stat = fs.statSync(fullPath);

  const output = await runSevenZip(['l', '-slt', fullPath]);
  const lines = output.split(/\r?\n/);
  const entries = [];
  let inEntries = false;
  let current = {};

  const pushCurrent = () => {
    if (current.path && current.folder !== '+') {
      entries.push({
        path: current.path,
        size: Number(current.size) || 0,
        packedSize: Number(current.packedSize) || 0
      });
    }
    current = {};
  };

  for (const line of lines) {
    if (!inEntries) {
      if (line.startsWith('----------')) {
        inEntries = true;
      }
      continue;
    }
    if (!line.trim()) {
      pushCurrent();
      continue;
    }
    const eq = line.indexOf(' = ');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 3).trim();
    if (key === 'Path') current.path = val;
    else if (key === 'Size') current.size = val;
    else if (key === 'Packed Size') current.packedSize = val;
    else if (key === 'Folder') current.folder = val;
  }
  pushCurrent();

  const totalUncompressed = entries.reduce((sum, e) => sum + e.size, 0);

  return {
    path: fullPath,
    name: path.basename(fullPath),
    size: stat.size,
    entryCount: entries.length,
    totalUncompressed,
    entries: entries.slice(0, 500)
  };
}

function getPathSizeRecursive(targetPath) {
  try {
    const st = fs.statSync(targetPath);
    if (st.isFile()) return st.size;
    if (st.isDirectory()) {
      let total = 0;
      for (const item of fs.readdirSync(targetPath, { withFileTypes: true })) {
        total += getPathSizeRecursive(path.join(targetPath, item.name));
      }
      return total;
    }
  } catch (_) {
    // ignore inaccessible entry
  }
  return 0;
}

async function createArchive({ files, format = 'zip', level = 5, archiveName, store }) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('Arşivlemek için en az bir dosya seçin.');
  }

  const validFiles = files.map((f) => path.resolve(f)).filter((f) => fs.existsSync(f));
  if (validFiles.length === 0) throw new Error('Geçerli dosya veya klasör bulunamadı.');

  const settings = store.getSettings();
  const fmt = format === '7z' ? '7z' : 'zip';
  const mx = Math.max(1, Math.min(9, Number(level) || 5));

  const firstFile = validFiles[0];
  const rawName = (archiveName || '').trim().replace(/\.(zip|7z)$/i, '') || path.parse(firstFile).name;
  const fakeBase = path.join(path.dirname(firstFile), `${rawName}.${fmt}`);
  const outputPath = buildUniqueOutputPath(fakeBase, fmt, '', settings);

  const inputSize = validFiles.reduce((sum, f) => sum + getPathSizeRecursive(f), 0);

  await runSevenZip(['a', `-t${fmt}`, `-mx=${mx}`, '-y', outputPath, ...validFiles]);

  const outStat = fs.statSync(outputPath);
  store.addLibraryItem({
    kind: 'archive',
    title: path.basename(outputPath),
    inputPath: firstFile,
    outputPath,
    format: fmt,
    inputSize,
    outputSize: outStat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    inputSize,
    outputSize: outStat.size,
    count: validFiles.length
  };
}

function countFilesRecursive(dir) {
  let total = 0;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (item.isDirectory()) total += countFilesRecursive(path.join(dir, item.name));
    else total += 1;
  }
  return total;
}

async function extractArchive({ filePath, store }) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('Arşiv dosyası bulunamadı.');

  const settings = store.getSettings();
  const parentDir = settings.saveNextToSource ? path.dirname(fullPath) : settings.exportDir;
  fs.mkdirSync(parentDir, { recursive: true });

  const baseName = path.parse(fullPath).name;
  let destDir = path.join(parentDir, baseName);
  let i = 1;
  while (fs.existsSync(destDir)) {
    destDir = path.join(parentDir, `${baseName} (${i})`);
    i += 1;
  }
  fs.mkdirSync(destDir, { recursive: true });

  await runSevenZip(['x', '-y', `-o${destDir}`, fullPath]);
  const fileCount = countFilesRecursive(destDir);

  store.addLibraryItem({
    kind: 'archive',
    title: `${path.basename(destDir)} (${fileCount} dosya)`,
    inputPath: fullPath,
    outputPath: destDir,
    format: 'folder',
    outputSize: fs.statSync(fullPath).size,
    createdAt: Date.now()
  });

  return {
    outputDir: destDir,
    fileCount
  };
}

module.exports = {
  inspectArchive,
  createArchive,
  extractArchive
};
