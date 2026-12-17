const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const jsQR = require('jsqr');
const { buildUniqueOutputPath } = require('./converter');

function parseQrPayload(text) {
  const val = String(text || '').trim();
  if (!val) return { kind: 'text', text: '' };

  if (/^https?:\/\/\S+$/i.test(val)) {
    return { kind: 'url', url: val };
  }

  if (val.toUpperCase().startsWith('WIFI:')) {
    const ssidMatch = val.match(/S:([^;]*)/);
    const passMatch = val.match(/P:([^;]*)/);
    const secMatch = val.match(/T:([^;]*)/);
    return {
      kind: 'wifi',
      ssid: ssidMatch ? ssidMatch[1] : '',
      password: passMatch ? passMatch[1] : '',
      security: secMatch ? secMatch[1] : 'WPA'
    };
  }

  if (/^mailto:/i.test(val)) {
    return { kind: 'email', email: val.replace(/^mailto:/i, '') };
  }

  if (/^tel:/i.test(val)) {
    return { kind: 'phone', phone: val.replace(/^tel:/i, '') };
  }

  return { kind: 'text', text: val };
}

async function decodeQrFromBuffer(inputBuffer) {
  const sharp = require('sharp');

  const pass1 = await sharp(inputBuffer)
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let result = jsQR(
    new Uint8ClampedArray(pass1.data),
    pass1.info.width,
    pass1.info.height,
    { inversionAttempts: 'attemptBoth' }
  );

  if (!result) {
    const pass2 = await sharp(inputBuffer)
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .grayscale()
      .normalise()
      .sharpen()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    result = jsQR(
      new Uint8ClampedArray(pass2.data),
      pass2.info.width,
      pass2.info.height,
      { inversionAttempts: 'attemptBoth' }
    );
  }

  if (!result || !result.data) {
    return { found: false };
  }

  return {
    found: true,
    text: result.data,
    parsed: parseQrPayload(result.data)
  };
}

async function decodeQrFromFile(filePath) {
  const fullPath = path.resolve(filePath);
  if (!fs.existsSync(fullPath)) throw new Error('Görsel bulunamadı.');
  const buf = fs.readFileSync(fullPath);
  const res = await decodeQrFromBuffer(buf);
  return { ...res, filePath: fullPath, name: path.basename(fullPath) };
}

async function generateQr({
  content,
  format = 'png',
  size = 512,
  margin = 2,
  fgColor = '#111318',
  bgColor = '#FFFFFF',
  errorCorrection = 'M'
}) {
  const text = String(content || '').trim();
  if (!text) throw new Error('QR kodu için içerik girin.');

  const opts = {
    width: Math.max(128, Math.min(2048, Number(size) || 512)),
    margin: Math.max(0, Math.min(8, Number(margin) ?? 2)),
    errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(errorCorrection) ? errorCorrection : 'M',
    color: {
      dark: fgColor || '#111318',
      light: bgColor || '#FFFFFF'
    }
  };

  if (format === 'svg') {
    const svg = await QRCode.toString(text, { ...opts, type: 'svg' });
    return { format: 'svg', svg };
  }

  const dataUrl = await QRCode.toDataURL(text, { ...opts, type: 'image/png' });
  return { format: 'png', dataUrl };
}

async function saveQr({
  content,
  format = 'png',
  size = 512,
  margin = 2,
  fgColor = '#111318',
  bgColor = '#FFFFFF',
  errorCorrection = 'M',
  fileName = 'qr-code',
  store
}) {
  const text = String(content || '').trim();
  if (!text) throw new Error('QR kodu için içerik girin.');

  const settings = store.getSettings();
  fs.mkdirSync(settings.exportDir, { recursive: true });
  const ext = format === 'svg' ? 'svg' : 'png';
  const cleanName = (fileName || 'qr-code').replace(/[^a-zA-Z0-9._-]/g, '_') || 'qr-code';
  const baseFake = path.join(settings.exportDir, `${cleanName}.${ext}`);
  const outputPath = buildUniqueOutputPath(baseFake, ext, '', {
    ...settings,
    saveNextToSource: false
  });

  const opts = {
    width: Math.max(128, Math.min(2048, Number(size) || 512)),
    margin: Math.max(0, Math.min(8, Number(margin) ?? 2)),
    errorCorrectionLevel: ['L', 'M', 'Q', 'H'].includes(errorCorrection) ? errorCorrection : 'M',
    color: {
      dark: fgColor || '#111318',
      light: bgColor || '#FFFFFF'
    }
  };

  if (ext === 'svg') {
    const svg = await QRCode.toString(text, { ...opts, type: 'svg' });
    fs.writeFileSync(outputPath, svg, 'utf8');
  } else {
    const buf = await QRCode.toBuffer(text, { ...opts, type: 'png' });
    fs.writeFileSync(outputPath, buf);
  }

  const stat = fs.statSync(outputPath);
  store.addLibraryItem({
    kind: 'qr',
    title: path.basename(outputPath),
    outputPath,
    format: ext,
    outputSize: stat.size,
    createdAt: Date.now()
  });

  return {
    outputPath,
    outputSize: stat.size
  };
}

module.exports = {
  parseQrPayload,
  decodeQrFromBuffer,
  decodeQrFromFile,
  generateQr,
  saveQr
};
