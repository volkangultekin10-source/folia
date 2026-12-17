const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const pkgPath = path.join(rootDir, 'package.json');
const manifestPath = path.join(rootDir, 'extension', 'manifest.json');
const configPath = path.join(rootDir, 'release-config.json');

function parseArgs(argv) {
  const opts = {
    bump: null,
    notes: '',
    skipBuild: false,
    updateExisting: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--bump' && argv[i + 1]) {
      opts.bump = argv[i + 1].toLowerCase();
      i += 1;
    } else if (a === '--notes' && argv[i + 1]) {
      opts.notes = argv[i + 1];
      i += 1;
    } else if (a === '--skip-build') {
      opts.skipBuild = true;
    } else if (a === '--update-existing') {
      opts.updateExisting = true;
    }
  }
  return opts;
}

function bumpVersion(current, kind) {
  const parts = String(current || '3.0.0')
    .trim()
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const major = parts[0] || 0;
  const minor = parts[1] || 0;
  const patch = parts[2] || 0;

  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  if (kind === 'patch') return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Gecersiz --bump degeri: ${kind} (patch, minor veya major kullanin)`);
}

function runNpm(scriptName) {
  console.log(`\n> npm run ${scriptName}`);
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/d', '/s', '/c', `npm run ${scriptName}`], {
      cwd: rootDir,
      stdio: 'inherit'
    });
  } else {
    execFileSync('npm', ['run', scriptName], {
      cwd: rootDir,
      stdio: 'inherit'
    });
  }
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function runGdrive(args, retriesLeft = 3) {
  try {
    const out =
      process.platform === 'win32'
        ? execFileSync('cmd.exe', ['/d', '/c', 'gdrive', ...args], {
            cwd: rootDir,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe']
          })
        : execFileSync('gdrive', args, {
            cwd: rootDir,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe']
          });
    return String(out || '').trim();
  } catch (err) {
    const detail = String(err.stderr || err.stdout || err.message || '');
    if (retriesLeft > 0 && /rateLimitExceeded|RATE_LIMIT_EXCEEDED|Quota exceeded/i.test(detail)) {
      console.log('Google Drive API hiz siniri (rate limit) nedeniyle 20 sn bekleniyor...');
      sleepSync(20000);
      return runGdrive(args, retriesLeft - 1);
    }
    throw new Error(detail ? `${err.message}\n${detail}` : err.message);
  }
}

function extractDriveId(output) {
  if (!output) return null;
  try {
    const parsed = JSON.parse(output);
    if (parsed && typeof parsed === 'object' && parsed.id) {
      return String(parsed.id);
    }
  } catch (_) {
    // fallback to plain-text ID format
  }
  const match = output.match(/\(ID:\s*([A-Za-z0-9_-]+)\)/);
  return match ? match[1] : null;
}

function listDriveFolder(folderId) {
  const raw = runGdrive(['readonly', 'ls', folderId, '--json']);
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [];
}

function parseSha256Sums(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^([a-fA-F0-9]{64})\s+(.+)$/);
    if (match) {
      map.set(match[2].trim(), match[1].toLowerCase());
    }
  }
  return map;
}

function driveDownloadUrl(fileId) {
  return `https://drive.usercontent.google.com/download?id=${fileId}&export=download`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(configPath)) {
    throw new Error('release-config.json bulunamadi.');
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  if (opts.bump) {
    const nextVersion = bumpVersion(pkg.version, opts.bump);
    console.log(`Surum yukseltiliyor: ${pkg.version} -> ${nextVersion}`);
    pkg.version = nextVersion;
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

    if (fs.existsSync(manifestPath)) {
      const extManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      extManifest.version = nextVersion;
      fs.writeFileSync(manifestPath, JSON.stringify(extManifest, null, 2) + '\n', 'utf8');
    }
  }

  const version = pkg.version;
  const releaseFolderName = `folia-v${version}`;
  const releaseDir = path.join(rootDir, 'release', releaseFolderName);

  if (!opts.skipBuild) {
    runNpm('build:exe');
  }
  runNpm('pack:release');

  const setupName = `Folia Setup ${version}.exe`;
  const portableName = `Folia ${version}.exe`;
  const extZipName = `folia-tarayici-eklentisi-v${version}.zip`;
  const filesToUpload = [
    setupName,
    portableName,
    extZipName,
    'KURULUM.txt',
    'SHA256SUMS.txt'
  ];

  console.log(`\nGoogle Drive klasoru kontrol ediliyor: ${releaseFolderName}`);
  const rootItems = listDriveFolder(config.releasesFolderId);
  const existingFolder = rootItems.find(
    (item) =>
      item &&
      item.name === releaseFolderName &&
      item.mimeType === 'application/vnd.google-apps.folder'
  );

  let versionFolderId;
  if (existingFolder) {
    if (!opts.updateExisting) {
      throw new Error(
        `Drive uzerinde "${releaseFolderName}" klasoru zaten var. Uzerine yazmak icin --update-existing veya yeni surum icin --bump patch ekleyin.`
      );
    }
    versionFolderId = existingFolder.id;
    console.log(`Mevcut klasor kullaniliyor: ${releaseFolderName} (${versionFolderId})`);
  } else {
    const mkdirOut = runGdrive([
      'mutate',
      'mkdir',
      releaseFolderName,
      '--parent',
      config.releasesFolderId,
      '--json'
    ]);
    versionFolderId = extractDriveId(mkdirOut);
    if (!versionFolderId) {
      throw new Error(`Drive klasor ID'si alinamadi: ${mkdirOut}`);
    }
    console.log(`Klasor olusturuldu: ${releaseFolderName} (${versionFolderId})`);
  }

  const existingFiles = listDriveFolder(versionFolderId);
  const existingByName = new Map(existingFiles.map((f) => [f.name, f]));
  const uploadedIds = new Map();

  for (const fname of filesToUpload) {
    const localFile = path.join(releaseDir, fname);
    if (!fs.existsSync(localFile)) {
      throw new Error(`Eksik dagitim dosyasi: ${localFile}`);
    }

    const existing = existingByName.get(fname);
    if (existing) {
      console.log(`Guncelleniyor (in-place): ${fname} -> ${existing.id}`);
      runGdrive(['mutate', 'update', existing.id, localFile]);
      uploadedIds.set(fname, existing.id);
    } else {
      console.log(`Yukleniyor: ${fname}`);
      const upOut = runGdrive([
        'mutate',
        'upload',
        localFile,
        '--parent',
        versionFolderId,
        '--json'
      ]);
      const fileId = extractDriveId(upOut);
      if (!fileId) {
        throw new Error(`${fname} icin dosya ID'si alinamadi: ${upOut}`);
      }
      uploadedIds.set(fname, fileId);
    }
  }

  const shaMap = parseSha256Sums(path.join(releaseDir, 'SHA256SUMS.txt'));
  const buildAssetEntry = (fname) => {
    const fullPath = path.join(releaseDir, fname);
    const stat = fs.statSync(fullPath);
    const id = uploadedIds.get(fname);
    return {
      name: fname,
      url: driveDownloadUrl(id),
      size: stat.size,
      sha256: shaMap.get(fname) || null
    };
  };

  const latestManifest = {
    app: 'folia',
    version,
    publishedAt: new Date().toISOString(),
    notes: opts.notes || `Folia v${version}`,
    releasePageUrl: `https://drive.google.com/drive/folders/${versionFolderId}`,
    setup: buildAssetEntry(setupName),
    portable: buildAssetEntry(portableName),
    extension: buildAssetEntry(extZipName)
  };

  const latestLocalPath = path.join(rootDir, 'release', 'latest.json');
  const latestJsonStr = JSON.stringify(latestManifest, null, 2) + '\n';
  fs.writeFileSync(latestLocalPath, latestJsonStr, 'utf8');

  const websiteFallbackPath = path.join(rootDir, 'website', 'src', 'release-fallback.json');
  if (fs.existsSync(path.dirname(websiteFallbackPath))) {
    fs.writeFileSync(websiteFallbackPath, latestJsonStr, 'utf8');
  }

  console.log(`\nlatest.json guncelleniyor -> ${config.manifestFileId}`);
  runGdrive([
    'mutate',
    'update',
    config.manifestFileId,
    latestLocalPath,
    '--mime-type',
    'application/json'
  ]);

  console.log('\nGuncelleme basariyla yayinlandi!');
  console.log(`  Surum:            v${version}`);
  console.log(`  Surum klasoru:    ${latestManifest.releasePageUrl}`);
  console.log(`  Ana arsiv:        ${config.releasesFolderUrl}`);
  console.log(`  Feed URL:         ${config.updateFeedUrl}`);
}

try {
  main();
} catch (err) {
  console.error(`\nYayin hatasi: ${err.message}`);
  process.exit(1);
}
