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
    updateExisting: false,
    noDriveMirror: false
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
    } else if (a === '--no-drive-mirror') {
      opts.noDriveMirror = true;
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

function resolveGhBinary() {
  if (process.platform === 'win32') {
    const fallback = 'C:\\Program Files\\GitHub CLI\\gh.exe';
    try {
      execFileSync('gh', ['--version'], { stdio: 'ignore' });
      return 'gh';
    } catch (_) {
      if (fs.existsSync(fallback)) {
        return fallback;
      }
    }
  }
  return 'gh';
}

function runGh(args, allowFailure = false) {
  const ghBin = resolveGhBinary();
  try {
    const out = execFileSync(ghBin, args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return String(out || '').trim();
  } catch (err) {
    if (allowFailure) return null;
    const detail = String(err.stderr || err.stdout || err.message || '').trim();
    throw new Error(detail ? `gh ${args[0]} hatasi: ${detail}` : err.message);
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

function normalizeAssetKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(configPath)) {
    throw new Error('release-config.json bulunamadi.');
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const githubRepo = config.githubRepo;
  if (!githubRepo) {
    throw new Error('release-config.json icinde "githubRepo" tanimli olmali (orn. owner/folia).');
  }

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
  const tagName = `v${version}`;
  const releaseTitle = `Folia v${version}`;
  const releaseNotes = opts.notes || `Folia v${version}`;
  const releaseFolderName = `folia-v${version}`;
  const releaseDir = path.join(rootDir, 'release', releaseFolderName);

  if (!opts.skipBuild) {
    runNpm('build:exe');
  }
  runNpm('pack:release');

  const setupName = `Folia Setup ${version}.exe`;
  const portableName = `Folia ${version}.exe`;
  const extZipName = `folia-tarayici-eklentisi-v${version}.zip`;
  const filesToUpload = [setupName, portableName, extZipName, 'KURULUM.txt', 'SHA256SUMS.txt'];
  const filePaths = filesToUpload.map((fname) => {
    const full = path.join(releaseDir, fname);
    if (!fs.existsSync(full)) {
      throw new Error(`Eksik dagitim dosyasi: ${full}`);
    }
    return full;
  });

  console.log(`\nGitHub Release kontrol ediliyor (${githubRepo} @ ${tagName})...`);
  const existingJson = runGh(
    ['release', 'view', tagName, '--repo', githubRepo, '--json', 'tagName'],
    true
  );

  if (existingJson) {
    if (!opts.updateExisting) {
      throw new Error(
        `GitHub uzerinde "${tagName}" surumu zaten var. Uzerine yazmak icin --update-existing veya yeni surum icin --bump patch ekleyin.`
      );
    }
    console.log(`Mevcut surum guncelleniyor (--clobber): ${tagName}`);
    runGh(['release', 'upload', tagName, ...filePaths, '--clobber', '--repo', githubRepo]);
    runGh(['release', 'edit', tagName, '--title', releaseTitle, '--notes', releaseNotes, '--repo', githubRepo]);
  } else {
    console.log(`Yeni GitHub Release olusturuluyor: ${tagName}`);
    runGh([
      'release',
      'create',
      tagName,
      ...filePaths,
      '--repo',
      githubRepo,
      '--title',
      releaseTitle,
      '--notes',
      releaseNotes
    ]);
  }

  // GitHub converts spaces in uploaded asset filenames to dots in download URLs;
  // inspect actual assets from GitHub to guarantee exact matching URLs.
  const releaseMetaRaw = runGh([
    'release',
    'view',
    tagName,
    '--repo',
    githubRepo,
    '--json',
    'url,assets'
  ]);
  const releaseMeta = JSON.parse(releaseMetaRaw);
  const assetsByKey = new Map();
  for (const asset of releaseMeta.assets || []) {
    if (asset && asset.name) {
      assetsByKey.set(normalizeAssetKey(asset.name), asset);
    }
  }

  const shaMap = parseSha256Sums(path.join(releaseDir, 'SHA256SUMS.txt'));
  const buildAssetEntry = (fname) => {
    const fullPath = path.join(releaseDir, fname);
    const stat = fs.statSync(fullPath);
    const remoteAsset = assetsByKey.get(normalizeAssetKey(fname));
    const url =
      (remoteAsset && remoteAsset.url) ||
      `https://github.com/${githubRepo}/releases/download/${tagName}/${fname.replace(/\s+/g, '.')}`;
    return {
      name: fname,
      url,
      size: (remoteAsset && Number(remoteAsset.size)) || stat.size,
      sha256: shaMap.get(fname) || null
    };
  };

  const latestManifest = {
    app: 'folia',
    version,
    publishedAt: new Date().toISOString(),
    notes: releaseNotes,
    releasePageUrl: releaseMeta.url || `https://github.com/${githubRepo}/releases/tag/${tagName}`,
    setup: buildAssetEntry(setupName),
    portable: buildAssetEntry(portableName),
    extension: buildAssetEntry(extZipName)
  };

  const latestLocalPath = path.join(rootDir, 'release', 'latest.json');
  const latestJsonStr = JSON.stringify(latestManifest, null, 2) + '\n';
  fs.writeFileSync(latestLocalPath, latestJsonStr, 'utf8');

  console.log('\nlatest.json GitHub Release uzerine yukleniyor...');
  runGh(['release', 'upload', tagName, latestLocalPath, '--clobber', '--repo', githubRepo]);

  const websiteFallbackPath = path.join(rootDir, 'website', 'src', 'release-fallback.json');
  if (fs.existsSync(path.dirname(websiteFallbackPath))) {
    fs.writeFileSync(websiteFallbackPath, latestJsonStr, 'utf8');
  }

  if (!opts.noDriveMirror && config.manifestFileId) {
    try {
      console.log(`\nEski surumlerin gecisi icin Drive latest.json aynalaniyor -> ${config.manifestFileId}`);
      runGdrive([
        'mutate',
        'update',
        config.manifestFileId,
        latestLocalPath,
        '--mime-type',
        'application/json'
      ]);
    } catch (err) {
      console.warn(`Uyari: Drive latest.json aynalama basarisiz (GitHub Release basarili): ${err.message}`);
    }
  }

  console.log('\nGuncelleme basariyla yayinlandi!');
  console.log(`  Surum:            ${tagName}`);
  console.log(`  GitHub Release:   ${latestManifest.releasePageUrl}`);
  console.log(`  Setup URL:        ${latestManifest.setup.url}`);
  console.log(`  Feed URL:         https://github.com/${githubRepo}/releases/latest/download/latest.json`);
}

try {
  main();
} catch (err) {
  console.error(`\nYayin hatasi: ${err.message}`);
  process.exit(1);
}
