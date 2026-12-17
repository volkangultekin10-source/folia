const fs = require('fs');
const path = require('path');
const { execFile, execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const BIN_DIR = path.join(ROOT_DIR, 'bin');

function findBinary(localName, systemCommand) {
  const localPath = path.join(BIN_DIR, localName);
  if (fs.existsSync(localPath)) {
    return localPath;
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
    execFile(binPath, args, { timeout: 6000 }, (err, stdout) => {
      if (err) return resolve(null);
      const firstLine = (stdout || '').trim().split(/\r?\n/)[0] || null;
      resolve(firstLine);
    });
  });
}

async function getToolsStatus() {
  const paths = getToolPaths();
  const [ytdlpVersion, ffmpegVersion] = await Promise.all([
    getVersion(paths.ytdlp, ['--version']),
    getVersion(paths.ffmpeg, ['-version'])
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
    nodeVersion: process.version
  };
}

function updateYtDlp() {
  return new Promise((resolve, reject) => {
    const { ytdlp } = getToolPaths();
    if (!ytdlp) {
      return reject(new Error('yt-dlp bulunamadı.'));
    }
    execFile(ytdlp, ['-U'], { timeout: 60000 }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error((stderr || stdout || err.message).trim()));
      }
      resolve((stdout || 'yt-dlp güncel.').trim());
    });
  });
}

module.exports = {
  ROOT_DIR,
  BIN_DIR,
  getToolPaths,
  getToolsStatus,
  updateYtDlp
};
