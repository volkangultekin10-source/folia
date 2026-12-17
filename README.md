# Folia

*Tek tıkla indir, zahmetsizce dönüştür.*

Doğanın yalın ve taze enerjisini dijital belgeler ve medya araçlarıyla buluşturan; tamamen yerel, ücretsiz, açık kaynak ve sağ tık odaklı Windows masaüstü medya/dosya stüdyosu + Opera/Chrome tarayıcı eklentisi.

- **Resmi Web Sitesi:** https://folia-ashy-phi.vercel.app
- **Doğrudan İndir (Son Sürüm):** https://github.com/volkangultekin10-source/folia/releases/latest
- **Lisans:** [MIT](LICENSE)

---

## Özellikler

- **Video, Ses ve Fotoğraf İndirici (`yt-dlp` + `ffmpeg` + `sharp`):**
  - YouTube, X, Instagram, TikTok ve 1000+ siteden **MP4 / MKV / WebM** video (4K’ya kadar) veya **MP3 / M4A / WAV / FLAC** ses indirme.
  - Doğrudan görsel URL’lerinden ve web sayfalarından (`og:image` / `twitter:image`) **orijinal kalite fotoğraf indirme** veya **JPG / PNG / WebP** dönüştürme.
  - Video (`downloadDir`) ve fotoğraflar (`photoDir`, örn. `Resimler\Folia`) için **otomatik ayrı kayıt klasörleri**.
  - Opera / Opera GX / Chrome çerez desteği ve TR/EN altyazı gömme.
- **Format Dönüştürücü & PDF’e Çevirme (`sharp` + `ffmpeg` + `pdf-lib`):**
  - WebP, AVIF, PNG, JPG, ICO, MP4, MKV, MP3, WAV ve FLAC arası yerel dönüşüm ve hedef boyut (KB/MB) sıkıştırma.
  - Görselleri tekli veya çoklu sayfa olarak **A4 veya tam boyut PDF belgesine dönüştürme**.
- **ZIP Yap & Arşiv Araçları (`7zip-bin`):**
  - Dosyaları ve tüm alt klasörleriyle klasörleri tek tıkla **ZIP** veya **7Z** paketine dönüştürme; ZIP, 7Z, RAR ve TAR arşivlerini inceleyip çıkarma.
- **Görsel Editörü:**
  - Kırpma, döndürme, renk ayarı, ok/kutu/kalem çizimi, piksel mozaik ve siyah kutu sansür.
  - Boyut (`16–140 px`), hizalama (`sol/orta/sağ`) ve açı (`-180°..+180°`) ayarlı, sürüklenebilir çok satırlı metin ekleme.
- **Video Kesme Editörü:**
  - Uzun videodan **5 / 10 / 15 / 30 sn** veya saniyesi belirlenen tam kesit alma (**Aralığı Kırp**).
  - Videonun ortasındaki istenmeyen bölümleri işaretleyip çıkararak kalan kısımları tek videoda birleştirme (**Bölüm Çıkar & Birleştir**).
  - Sessiz dışa aktarma veya animasyonlu GIF üretimi.
- **PDF Araçları, QR Kod & Gizlilik (Metadata):**
  - Çevrimdışı PDF birleştirme, sayfa ayırma, görsele dönüştürme ve küçültme.
  - Dosya veya panodaki görselden QR kod çözme ve PNG/SVG QR kod üretme.
  - EXIF/GPS konum, kamera, ses ID3 ve PDF yazar bilgilerini temizleme.
- **Sağ Tık İş Akışı & Uygulama İçi Güncelleyici:**
  - Opera/Chrome sağ tık menüsü (`Folia ile Videoyu / Sesi / Fotoğrafı İndir`) ve YouTube oynatıcı butonu.
  - Windows Gezgini sağ tık menüsü ve SHA-256 doğrulamalı otomatik uygulama içi güncelleme (`GitHub Releases`).

---

## Kurulum (Son Kullanıcı)

1. [GitHub Releases](https://github.com/volkangultekin10-source/folia/releases/latest) veya [Folia Web Sitesi](https://folia-ashy-phi.vercel.app/#indir) üzerinden **`Folia Setup`** kurulum dosyasını indirin ve çalıştırın.
2. İsteğe bağlı tarayıcı eklentisi için `folia-tarayici-eklentisi-v*.zip` dosyasını bir klasöre çıkarın, `opera://extensions` veya `chrome://extensions` sayfasında **Geliştirici modu**nu açıp **Paketlenmemiş yükle** ile klasörü seçin.

---

## Geliştirme ve Derleme

> **Not:** `bin/ffmpeg.exe`, `bin/ffprobe.exe` ve `bin/yt-dlp.exe` dosyaları 100 MB dosya boyutu sınırı nedeniyle Git deposunda tutulmaz; uygulama derlenirken yerel `bin/` klasöründen pakete dahil edilir.

```bash
npm install
npm start          # Masaüstü uygulamasını geliştirici modunda başlatır
npm run build:exe  # Windows NSIS Setup + Portable (.exe) üretir
npm run pack:release
```

Web sitesi (`website/`) ayrı bir Vite + React projesidir:

```bash
cd website
npm install
npm run dev
npm run build
```
