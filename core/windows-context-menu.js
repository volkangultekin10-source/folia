const path = require('path');
const { execFileSync } = require('child_process');

const BASE_KEY = 'HKCU\\Software\\Classes\\*\\shell\\Folia';
const LEGACY_KEY = 'HKCU\\Software\\Classes\\*\\shell\\HizliIndir';

function runReg(args) {
  return execFileSync('reg.exe', args, {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function isExplorerMenuInstalled() {
  if (process.platform !== 'win32') return false;
  try {
    runReg(['query', BASE_KEY]);
    return true;
  } catch (_) {
    return false;
  }
}

function buildCommandString({ rootDir, isPackaged, execPath, mode }) {
  if (isPackaged) {
    return `"${execPath}" --${mode} "%1"`;
  }
  const electronExe = path.join(rootDir, 'node_modules', 'electron', 'dist', 'electron.exe');
  return `"${electronExe}" "${rootDir}" --${mode} "%1"`;
}

function removeLegacyKey() {
  try {
    runReg(['delete', LEGACY_KEY, '/f']);
  } catch (_) {
    // ignore if absent
  }
}

function installExplorerMenu({ rootDir, isPackaged, execPath }) {
  if (process.platform !== 'win32') {
    return { ok: false, installed: false, error: 'Yalnızca Windows üzerinde desteklenir.' };
  }
  try {
    removeLegacyKey();
    try {
      runReg(['delete', BASE_KEY, '/f']);
    } catch (_) {
      // key may not exist yet
    }
    const iconPath = path.join(rootDir, 'assets', 'icon.ico');
    const convertCmd = buildCommandString({ rootDir, isPackaged, execPath, mode: 'convert' });
    const zipCmd = buildCommandString({ rootDir, isPackaged, execPath, mode: 'archive' });
    const pdfCmd = buildCommandString({ rootDir, isPackaged, execPath, mode: 'pdf' });
    const editCmd = buildCommandString({ rootDir, isPackaged, execPath, mode: 'edit' });
    const metadataCmd = buildCommandString({ rootDir, isPackaged, execPath, mode: 'metadata' });

    runReg(['add', BASE_KEY, '/v', 'MUIVerb', '/t', 'REG_SZ', '/d', 'Folia', '/f']);
    runReg(['add', BASE_KEY, '/v', 'Icon', '/t', 'REG_SZ', '/d', iconPath, '/f']);
    runReg(['add', BASE_KEY, '/v', 'SubCommands', '/t', 'REG_SZ', '/d', '', '/f']);

    runReg(['add', `${BASE_KEY}\\shell\\01_convert`, '/ve', '/t', 'REG_SZ', '/d', 'Folia ile Dönüştür...', '/f']);
    runReg(['add', `${BASE_KEY}\\shell\\01_convert\\command`, '/ve', '/t', 'REG_SZ', '/d', convertCmd, '/f']);

    runReg(['add', `${BASE_KEY}\\shell\\02_zip`, '/ve', '/t', 'REG_SZ', '/d', 'Folia ile ZIP Yap / Çıkar...', '/f']);
    runReg(['add', `${BASE_KEY}\\shell\\02_zip\\command`, '/ve', '/t', 'REG_SZ', '/d', zipCmd, '/f']);

    runReg(['add', `${BASE_KEY}\\shell\\03_pdf`, '/ve', '/t', 'REG_SZ', '/d', "Folia ile PDF'e Dönüştür...", '/f']);
    runReg(['add', `${BASE_KEY}\\shell\\03_pdf\\command`, '/ve', '/t', 'REG_SZ', '/d', pdfCmd, '/f']);

    runReg(['add', `${BASE_KEY}\\shell\\04_edit`, '/ve', '/t', 'REG_SZ', '/d', 'Folia ile Kes ve Kaydet...', '/f']);
    runReg(['add', `${BASE_KEY}\\shell\\04_edit\\command`, '/ve', '/t', 'REG_SZ', '/d', editCmd, '/f']);

    runReg(['add', `${BASE_KEY}\\shell\\05_metadata`, '/ve', '/t', 'REG_SZ', '/d', 'Folia ile Metadata Temizle...', '/f']);
    runReg(['add', `${BASE_KEY}\\shell\\05_metadata\\command`, '/ve', '/t', 'REG_SZ', '/d', metadataCmd, '/f']);

    return { ok: true, installed: true };
  } catch (err) {
    return { ok: false, installed: isExplorerMenuInstalled(), error: err.message };
  }
}

function uninstallExplorerMenu() {
  if (process.platform !== 'win32') {
    return { ok: false, installed: false };
  }
  removeLegacyKey();
  try {
    runReg(['delete', BASE_KEY, '/f']);
  } catch (_) {
    // key may already be absent
  }
  return { ok: true, installed: isExplorerMenuInstalled() };
}

module.exports = {
  isExplorerMenuInstalled,
  installExplorerMenu,
  uninstallExplorerMenu
};
