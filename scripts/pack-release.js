const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { path7za } = require('7zip-bin');

const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version;

const distDir = path.join(rootDir, 'dist-electron');
const extDir = path.join(rootDir, 'extension');
const outDir = path.join(rootDir, 'release', `folia-v${version}`);

const setupExeName = `Folia Setup ${version}.exe`;
const portableExeName = `Folia ${version}.exe`;
const extZipName = `folia-tarayici-eklentisi-v${version}.zip`;

const setupSrc = path.join(distDir, setupExeName);
const portableSrc = path.join(distDir, portableExeName);
const extManifest = path.join(extDir, 'manifest.json');

const missing = [];
if (!fs.existsSync(setupSrc)) missing.push(setupSrc);
if (!fs.existsSync(portableSrc)) missing.push(portableSrc);
if (!fs.existsSync(extManifest)) missing.push(extManifest);

if (missing.length > 0) {
  console.error('Hata: Gerekli derleme dosyalari bulunamadi:');
  for (const m of missing) {
    console.error(`  - ${m}`);
  }
  console.error('Lutfen once "npm run build:exe" komutunu calistirin.');
  process.exit(1);
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function main() {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const setupDst = path.join(outDir, setupExeName);
  const portableDst = path.join(outDir, portableExeName);
  const extZipDst = path.join(outDir, extZipName);

  fs.copyFileSync(setupSrc, setupDst);
  fs.copyFileSync(portableSrc, portableDst);

  execFileSync(path7za, ['a', '-tzip', '-mx=9', extZipDst, '.'], {
    cwd: extDir,
    stdio: 'pipe',
  });

  const kurulumLines = [
    `Folia v${version} — Kurulum ve Paylaşım Rehberi`,
    `================================================`,
    ``,
    `1. Hangi dosyayı indirmeliyim?`,
    `------------------------------`,
    `- ${setupExeName} (Önerilen): Normal Windows kurulum dosyasıdır.`,
    `  Masaüstü ve Başlat Menüsü kısayolu oluşturur, Ayarlar > Uygulamalar bölümünden kolayca kaldırılabilir.`,
    `- ${portableExeName}: Kurulumsuz (portable) sürümdür. Çift tıklayıp hemen açabilirsiniz.`,
    `- Ekstra kurulum gerekmez: yt-dlp, ffmpeg, 7zip ve diğer tüm araçlar uygulamanın içinde gömülüdür.`,
    ``,
    `2. Windows "Kişisel bilgisayarınızı korudu" (SmartScreen) uyarısı çıkarsa`,
    `---------------------------------------------------------------------`,
    `- Uygulama bağımsız bir açık dağıtım olduğu için ilk açılışta Windows SmartScreen uyarısı gösterebilir.`,
    `- Açılan pencerede "Ek bilgi" -> "Yine de çalıştır" seçeneğine tıklayarak kurulumu tamamlayabilirsiniz.`,
    ``,
    `3. Tarayıcı Eklentisi Kurulumu (İsteğe Bağlı — Opera, Chrome, Edge, Brave)`,
    `-------------------------------------------------------------------------`,
    `- ${extZipName} dosyasına sağ tıklayıp "Tümünü Ayıkla..." deyin.`,
    `- Tarayıcınızda uzantılar sayfasını açın:`,
    `  * Opera: opera://extensions`,
    `  * Chrome: chrome://extensions`,
    `  * Edge: edge://extensions`,
    `- Sağ üstten "Geliştirici modu" (Developer mode) seçeneğini açın.`,
    `- "Paketlenmemiş öğe yükle" (Load unpacked) butonuna tıklayıp çıkardığınız klasörü seçin.`,
    `- Artık herhangi bir video veya bağlantıya sağ tıklayıp -> Folia menüsünden tek tıkla`,
    `  indirebilirsiniz (Folia masaüstü uygulaması açıkken).`,
    ``,
    `4. Windows Sağ Tık Menüsü (İsteğe Bağlı)`,
    `----------------------------------------`,
    `- Uygulama içindeki Ayarlar sekmesinden Windows Dosya Gezgini sağ tık menüsünü`,
    `  tek tıkla ekleyebilir veya kaldırabilirsiniz (yönetici izni gerekmez).`,
    ``,
    `5. Doğrulama (SHA256SUMS.txt)`,
    `-----------------------------`,
    `- İndirdiğiniz dosyaların bütünlüğünü SHA256SUMS.txt içindeki SHA-256 değerleriyle`,
    `  karşılaştırarak doğrulayabilirsiniz.`,
    ``,
  ];

  const kurulumPath = path.join(outDir, 'KURULUM.txt');
  fs.writeFileSync(kurulumPath, '\uFEFF' + kurulumLines.join('\r\n'), 'utf8');

  const hashTargets = [setupExeName, portableExeName, extZipName];
  const sumLines = [];
  for (const name of hashTargets) {
    const hash = await sha256File(path.join(outDir, name));
    sumLines.push(`${hash}  ${name}`);
  }

  const sumsPath = path.join(outDir, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, sumLines.join('\r\n') + '\r\n', 'utf8');

  const createdFiles = [
    setupExeName,
    portableExeName,
    extZipName,
    'KURULUM.txt',
    'SHA256SUMS.txt',
  ];

  console.log(`Dagitim paketi hazirlandi: ${outDir}\n`);
  for (const name of createdFiles) {
    const stat = fs.statSync(path.join(outDir, name));
    console.log(`  ${name.padEnd(40)} ${formatSize(stat.size)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
