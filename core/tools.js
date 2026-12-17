const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');

function getCandidateBinDirs() {
  const dirs = [];
  if (process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'bin'));
  }
  dirs.push(path.join(ROOT_DIR, 'bin'));
  return dirs;
}

function findBinary(localName, systemCommand) {
  for (const dir of getCandidateBinDirs()) {
    const candidate = path.join(dir, localName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(cmd, [systemCommand], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    const first = out.split(/\r?\n/)[0];
    if (first && fs.existsSync(first)) return first;
  } catch (_) {
    // not found in PATH
  }
  return null;
}

function getToolPaths() {
  const ytdlp = findBinary('yt-dlp.exe', 'yt-dlp');
  const ffmpeg = findBinary('ffmpeg.exe', 'ffmpeg');
  const ffprobe = findBinary('ffprobe.exe', 'ffprobe');
  return {
    ytdlp,
    ffmpeg,
    ffprobe,
    ffmpegDir: ffmpeg ? path.dirname(ffmpeg) : null
  };
}

function getVersion(binPath, args) {
  return new Promise((resolve) => {
    if (!binPath) return resolve(null);
    execFile(binPath, args, { timeout: 6000, windowsHide: true }, (err, stdout) => {
      if (err) return resolve(null);
      const firstLine = (stdout || '').trim().split(/\r?\n/)[0] || null;
      resolve(firstLine);
    });
  });
}

function getSevenZipPath() {
  try {
    const sevenBin = require('7zip-bin');
    let p = sevenBin && sevenBin.path7za ? sevenBin.path7za : null;
    if (p && p.includes('app.asar') && !p.includes('app.asar.unpacked')) {
      p = p.replace('app.asar', 'app.asar.unpacked');
    }
    if (p && fs.existsSync(p)) return p;
  } catch (_) {
    // ignore missing 7zip-bin
  }
  return findBinary('7za.exe', '7z');
}

function getPdfLibStatus() {
  try {
    const pkg = require('pdf-lib/package.json');
    return { installed: true, version: pkg.version || 'ready' };
  } catch (err) {
    return { installed: false, version: null, error: err.message };
  }
}

function getSharpStatus() {
  try {
    const sharp = require('sharp');
    const ver = (sharp.versions && sharp.versions.sharp) || null;
    return {
      installed: true,
      version: ver || 'ready'
    };
  } catch (err) {
    return {
      installed: false,
      version: null,
      error: err.message
    };
  }
}

async function getToolsStatus() {
  const paths = getToolPaths();
  const sevenZipPath = getSevenZipPath();
  const [ytdlpVersion, ffmpegVersion, ffprobeVersion] = await Promise.all([
    getVersion(paths.ytdlp, ['--version']),
    getVersion(paths.ffmpeg, ['-version']),
    getVersion(paths.ffprobe, ['-version'])
  ]);
  return {
    ytdlp: {
      installed: Boolean(paths.ytdlp),
      path: paths.ytdlp,
      version: ytdlpVersion
    },
    ffmpeg: {
      installed: Boolean(paths.ffmpeg),
      path: paths.ffmpeg,
      version: ffmpegVersion ? ffmpegVersion.split(' ').slice(0, 3).join(' ') : null
    },
    ffprobe: {
      installed: Boolean(paths.ffprobe),
      path: paths.ffprobe,
      version: ffprobeVersion ? ffprobeVersion.split(' ').slice(0, 3).join(' ') : null
    },
    sharp: getSharpStatus(),
    sevenZip: {
      installed: Boolean(sevenZipPath),
      path: sevenZipPath,
      version: sevenZipPath ? '7za' : null
    },
    pdfLib: getPdfLibStatus(),
    nodeVersion: process.version,
    electronVersion: process.versions.electron || null
  };
}

function updateYtDlp() {
  return new Promise((resolve, reject) => {
    const { ytdlp } = getToolPaths();
    if (!ytdlp) {
      return reject(new Error('yt-dlp bulunamadı.'));
    }
    execFile(ytdlp, ['-U'], { timeout: 60000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error((stderr || stdout || err.message).trim()));
      }
      resolve((stdout || 'yt-dlp güncel.').trim());
    });
  });
}

async function maybeAutoUpdateYtDlp(store) {
  const settings = store.getSettings();
  if (!settings.autoUpdateYtDlp) return { skipped: true };
  const now = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  if (settings.lastYtDlpCheck && now - settings.lastYtDlpCheck < DAY_MS) {
    return { skipped: true };
  }
  try {
    const output = await updateYtDlp();
    store.updateSettings({ lastYtDlpCheck: now });
    return { updated: true, output };
  } catch (err) {
    return { error: err.message };
  }
}

function probeMedia(filePath) {
  return new Promise((resolve) => {
    const { ffprobe } = getToolPaths();
    if (!ffprobe || !filePath || !fs.existsSync(filePath)) {
      return resolve(null);
    }
    execFile(
      ffprobe,
      ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 10000, windowsHide: true, encoding: 'utf8' },
      (err, stdout) => {
        if (err || !stdout) return resolve(null);
        try {
          const data = JSON.parse(stdout);
          const format = data.format || {};
          const streams = Array.isArray(data.streams) ? data.streams : [];
          const video = streams.find((s) => s.codec_type === 'video');
          const audio = streams.find((s) => s.codec_type === 'audio');
          resolve({
            duration: format.duration ? parseFloat(format.duration) : 0,
            bitrate: format.bit_rate ? Math.round(Number(format.bit_rate) / 1000) : 0,
            width: video ? Number(video.width) || 0 : 0,
            height: video ? Number(video.height) || 0 : 0,
            videoCodec: video ? video.codec_name : null,
            audioCodec: audio ? audio.codec_name : null
          });
        } catch (_) {
          resolve(null);
        }
      }
    );
  });
}

module.exports = {
  ROOT_DIR,
  getToolPaths,
  getSevenZipPath,
  getToolsStatus,
  updateYtDlp,
  maybeAutoUpdateYtDlp,
  probeMedia
};
