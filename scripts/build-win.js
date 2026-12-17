const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;

const stageDir = path.join(rootDir, 'dist-electron-build');
const outDir = path.join(rootDir, 'dist-electron');
const unpackedDst = path.join(outDir, 'win-unpacked');

fs.rmSync(stageDir, { recursive: true, force: true });

if (process.platform === 'win32') {
  execFileSync(
    'cmd.exe',
    ['/d', '/s', '/c', 'npx electron-builder --win nsis portable -c.directories.output=dist-electron-build'],
    { cwd: rootDir, stdio: 'inherit' }
  );
} else {
  execFileSync(
    'npx',
    ['electron-builder', '--win', 'nsis', 'portable', '-c.directories.output=dist-electron-build'],
    { cwd: rootDir, stdio: 'inherit' }
  );
}

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(unpackedDst, { recursive: true });

const artifacts = [
  `Folia Setup ${version}.exe`,
  `Folia ${version}.exe`,
  `Folia Setup ${version}.exe.blockmap`
];

for (const name of artifacts) {
  const src = path.join(stageDir, name);
  const dst = path.join(outDir, name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
  }
}

const unpackedSrc = path.join(stageDir, 'win-unpacked');
if (fs.existsSync(unpackedSrc)) {
  fs.cpSync(unpackedSrc, unpackedDst, { recursive: true, force: true });
}

fs.rmSync(stageDir, { recursive: true, force: true });
console.log(`Windows build synchronized to ${outDir}`);
