export const GITHUB_REPO_URL = 'https://github.com/volkangultekin10-source/folia';
export const GITHUB_RELEASES_URL = 'https://github.com/volkangultekin10-source/folia/releases';

export const CONTENT = {
  tr: {
    skipLink: 'Ana içeriğe geç',
    nav: {
      features: 'Özellikler',
      tools: 'Tüm Araçlar',
      install: 'Kurulum',
      download: 'İndir'
    },
    hero: {
      badge: 'Windows 10 / 11 · Ücretsiz ve yerel',
      title: 'Video indir, dosya dönüştür, PDF ve ZIP yap.',
      subtitle:
        'İnternetten video ve ses indirin; elinizdeki fotoğraf, video, PDF ve arşiv dosyalarını internete yüklemeden doğrudan kendi bilgisayarınızda düzenleyin.',
      primaryBtn: 'Windows için İndir',
      secondaryBtn: 'Özellikleri Gör',
      metaLine: 'Tek dosya kurulum · Ekstra program gerektirmez'
    },
    showcase: {
      eyebrow: 'Adım Adım Özellikler',
      title: 'Aşağı indikçe Folia penceresi değişir',
      subtitle:
        'Tek bir program kurup günlük dosya işlerinin tamamını reklam görmeden ve dosya boyutu sınırına takılmadan halledin.',
      subTabsTitle: 'Gizlilik ve Belge Araçları',
      chapters: [
        {
          id: 'downloader',
          step: '01',
          tag: 'Video, Ses ve Fotoğraf',
          title: 'Tek tıkla video, MP3 veya fotoğraf indir',
          body: 'YouTube, X, Instagram veya TikTok bağlantısını yapıştırın. Videoları video klasörüne, fotoğrafları ise otomatik olarak ayrı bir fotoğraf klasörüne kaydeder.',
          bullets: [
            '4K’ya kadar MP4 video veya sadece MP3 / M4A / FLAC ses',
            'Orijinal, JPG, PNG veya WebP olarak fotoğraf indirme (ayrı klasörde)',
            'Opera ve Chrome sağ tık menüsü + çerez desteği'
          ],
          image: '/screens/downloader.webp',
          alt: 'Folia İndirici ekranı'
        },
        {
          id: 'convert',
          step: '02',
          tag: 'Format ve PDF',
          title: 'Fotoğraf, video, ses ve PDF dönüşümü',
          body: 'Açılmayan WebP veya AVIF görsellerini saniyeler içinde JPG, PNG veya tek bir PDF belgesine çevirin. Videoları MP4 yapın ya da içinden sesini ayırın.',
          bullets: [
            'Görselleri A4 veya tam boyutlu PDF dosyasına dönüştürme',
            'Birden fazla fotoğrafı tek PDF belgesinde birleştirme',
            'WebP, JPG, PNG, ICO, MP4, MP3, WAV ve FLAC desteği'
          ],
          image: '/screens/convert.webp',
          alt: 'Folia Dönüştür ekranı'
        },
        {
          id: 'zip',
          step: '03',
          tag: 'Arşivleme',
          title: 'Dosya ve klasörleri tek tıkla ZIP yap',
          body: 'Göndermek istediğiniz dağınık dosyaları ve klasörleri tek bir ZIP veya 7Z paketine toplayın. Elinize ulaşan ZIP, RAR ve TAR arşivlerinin içini açmadan inceleyip çıkarın.',
          bullets: [
            'Tek dosya veya tüm klasörü alt klasörleriyle ZIP yapma',
            'ZIP ve 7Z biçimlerinde hızlı, normal veya yüksek sıkıştırma',
            'ZIP, 7Z, RAR ve TAR arşivlerini temiz bir klasöre çıkarma'
          ],
          image: '/screens/zip.webp',
          alt: 'Folia ZIP Yap ekranı'
        },
        {
          id: 'image-editor',
          step: '04',
          tag: 'Görsel Düzenleme',
          title: 'Kırp, sansürle ve istediğin yönde metin yaz',
          body: 'Ekran görüntüsü veya fotoğraf paylaşmadan önce gereksiz kenarları kesin, telefon numarası gibi özel bilgileri mozaikleyin ve yönünü, boyutunu, hizalamasını ayarladığınız net yazılar ekleyin.',
          bullets: [
            'Serbest veya 16:9, 1:1, 9:16 oranlarında hassas kırpma',
            'Piksel mozaik veya siyah kutu ile gizli alanları kapatma',
            'Boyutu, açısı (-180° / +180°) ve hizası ayarlanabilen sürüklenebilir metin'
          ],
          image: '/screens/image-editor.webp',
          alt: 'Folia Görsel Editör ekranı'
        },
        {
          id: 'video-trim',
          step: '05',
          tag: 'Video Kurgu',
          title: 'İstediğin saniyeyi kırp veya aradan bölüm çıkar',
          body: 'Uzun bir videonun içinden sadece 5 saniyelik bir kesit alın ya da ortadaki hatalı bölümü çıkarıp kalan parçaları tek videoda birleştirin.',
          bullets: [
            '5 sn, 10 sn, 15 sn ve 30 sn tek tıkla hızlı klip seçimi',
            'Birden fazla bölümü işaretleyip çıkararak kalanları birleştirme',
            'Sessiz video dışa aktarma veya seçili aralığı GIF yapma'
          ],
          image: '/screens/video-trim.webp',
          alt: 'Folia Video Kes ekranı'
        },
        {
          id: 'docs',
          step: '06',
          tag: 'PDF, QR ve Gizlilik',
          title: 'PDF birleştir, QR oku ve gizli izleri sil',
          body: 'Kimlik veya evrak PDF’lerini birleştirip küçültün, ekrandaki ya da panodaki QR kodu çözün ve fotoğraf paylaşmadan önce konum ile cihaz bilgilerini tek tıkla temizleyin.',
          bullets: [
            'PDF birleştirme, sayfa ayırma, görsele çevirme ve sıkıştırma',
            'Panoya kopyalanan görselden bile anında QR kod okuma ve üretme',
            'EXIF konum, kamera ve PDF yazar bilgilerini temizleme'
          ],
          image: '/screens/pdf.webp',
          alt: 'Folia PDF, QR ve Metadata ekranları',
          subTabs: [
            { id: 'pdf', label: 'PDF Araçları', image: '/screens/pdf.webp' },
            { id: 'qr', label: 'QR Kod', image: '/screens/qr.webp' },
            { id: 'metadata', label: 'Metadata', image: '/screens/metadata.webp' }
          ]
        }
      ]
    },
    grid: {
      eyebrow: 'Bütün Araçlar Tek Pencerede',
      title: 'Günlük dosya işlerinin dokuz aracı',
      subtitle:
        'Her işlem için ayrı internet sitesi aramak zorunda kalmayın. İhtiyacınız olan tüm temel araçlar sol menüde hazır bekler.',
      items: [
        {
          name: 'İndirici',
          desc: 'Videoları ve müzikleri indirir; fotoğrafları ise ayrı bir fotoğraf klasörüne orijinal kalitede kaydeder.'
        },
        {
          name: 'Dönüştür',
          desc: 'Fotoğraf, video ve ses dosyalarını istediğiniz formata çevirir; görselleri tek PDF belgesi yapar.'
        },
        {
          name: 'ZIP Yap',
          desc: 'Seçtiğiniz dosya ve klasörleri ZIP paketi haline getirir veya gelen arşivleri çıkarır.'
        },
        {
          name: 'Görsel Editör',
          desc: 'Kırpma, döndürme, ok, kutu, sansür ve yönü ayarlanabilir metin ekleme araçları sunar.'
        },
        {
          name: 'Video Kes',
          desc: 'Video içinden tam saniyelik kesit alır ya da ortadan istenmeyen bölümleri kesip birleştirir.'
        },
        {
          name: 'PDF Araçları',
          desc: 'PDF sayfalarını birleştirir, böler, görsele dönüştürür ve dosya boyutunu küçültür.'
        },
        {
          name: 'QR Kod',
          desc: 'Görselden veya kopyaladığınız ekran görüntüsünden QR okur; metin ve Wi-Fi için QR üretir.'
        },
        {
          name: 'Metadata',
          desc: 'Fotoğraf ve belgelerin içine gizlenmiş konum, tarih, cihaz ve yazar bilgilerini temizler.'
        },
        {
          name: 'Kütüphane ve Sağ Tık',
          desc: 'İşlediğiniz tüm dosyalara kolayca ulaşmanızı sağlar; Windows sağ tık menüsüyle tek tıkla açılır.'
        }
      ]
    },
    trust: {
      eyebrow: 'Güvenli ve Sade',
      title: 'Bilgisayarınızda çalışır, dosyalarınızı dışarı göndermez',
      subtitle:
        'Çevrimiçi sitelerde fotoğraf, kimlik PDF’i veya özel videolarınızı tanımadığınız sunuculara yüklersiniz. Folia tüm işlemleri doğrudan kendi bilgisayarınızda yürütür.',
      points: [
        {
          title: 'İnternete yükleme yok',
          desc: 'Dönüştürme, ZIP, PDF ve sansür araçları internet bağlantısı olmadan bile çalışır.'
        },
        {
          title: 'Gerekli her şey içinde hazır',
          desc: 'FFmpeg, yt-dlp ve 7-Zip motorları kurulumla birlikte gelir; ayrıca indirme yapmazsınız.'
        },
        {
          title: 'SHA-256 doğrulamalı güncelleme',
          desc: 'Yeni sürüm çıktığında uygulama içinde haber verir ve dosyayı doğrulayarak kurar.'
        },
        {
          title: 'Açık ve koyu görünüm',
          desc: 'Gündüz açık tema, gece göz yormayan koyu orman teması tek tıkla değiştirilir.'
        }
      ],
      previewAlt: 'Folia Ayarlar ve açık tema görünümü'
    },
    install: {
      eyebrow: 'Adım Adım Başlangıç',
      title: 'İlk kez kuranlar için 3 kolay adım',
      subtitle:
        'Bilgisayar bilginiz ileri seviye olmasa da birkaç dakika içinde kurup kullanmaya başlayabilirsiniz.',
      steps: [
        {
          num: '01',
          title: 'Kurulum dosyasını indirin',
          desc: 'Aşağıdaki "Windows Kurulum" düğmesine tıklayın ve inen Folia Setup dosyasını açın. Kurulum Masaüstü simgesini kendisi oluşturur.'
        },
        {
          num: '02',
          title: 'Windows uyarısı çıkarsa onaylayın',
          desc: 'Folia bağımsız bir uygulama olduğu için ilk açılışta Windows mavi bir koruma penceresi gösterebilir. Bu normaldir.'
        },
        {
          num: '03',
          title: 'İsterseniz tarayıcı eklentisini ekleyin',
          desc: 'Uygulama tek başına çalışır. Opera veya Chrome’da videoya sağ tıklayıp indirmek isterseniz eklenti dosyasını tarayıcıya ekleyebilirsiniz.'
        }
      ],
      smartScreen: {
        header: 'Windows kişisel bilgisayarınızı korudu',
        body: 'Tanınmayan bir uygulamanın çalıştırılması engellendi.',
        step1Label: '1. Sol taraftaki yazıya tıklayın:',
        step1Action: 'Ek bilgi',
        step2Label: '2. Altta açılan düğmeye basın:',
        step2Action: 'Yine de çalıştır'
      },
      extensionBox: {
        title: 'Tarayıcı Eklentisi Nasıl Eklenir? (Opera / Chrome / Edge)',
        steps: [
          'Aşağıdan "Tarayıcı Eklentisi (.zip)" dosyasını indirip sağ tıklayın ve "Tümünü Ayıkla" ile bir klasöre çıkarın.',
          'Tarayıcı adres çubuğuna opera://extensions (veya chrome://extensions) yazıp Enter tuşuna basın.',
          'Sağ üstteki "Geliştirici modu" anahtarını açın.',
          '"Paketlenmemiş öğe yükle" butonuna basıp çıkardığınız klasörü seçin.'
        ]
      }
    },
    downloads: {
      eyebrow: 'İndirme Merkezi',
      title: 'Her zaman en güncel Folia sürümü',
      subtitle:
        'Bu sayfa resmi sürüm akışından anlık bilgi çeker. Yeni sürüm yayınlandığında kurulum bağlantıları ve doğrulama kodları otomatik yenilenir.',
      liveLabel: 'Canlı sürüm',
      fallbackLabel: 'Hazır sürüm',
      notesLabel: 'Bu sürümdeki yenilikler',
      setupTitle: 'Windows Kurulum',
      setupBadge: 'Önerilen',
      setupDesc:
        'Standart kurulum dosyası. Masaüstü kısayolu ekler ve Ayarlar > Uygulamalar üzerinden kolayca kaldırılır.',
      setupBtn: 'Kurulum Dosyasını İndir',
      portableTitle: 'Taşınabilir Sürüm',
      portableBadge: 'Kurulumsuz',
      portableDesc:
        'Kurulum gerektirmeyen tek parça dosya. USB bellekten veya indirdiğiniz klasörden çift tıklayıp açabilirsiniz.',
      portableBtn: 'Taşınabilir Sürümü İndir',
      extTitle: 'Tarayıcı Eklentisi',
      extBadge: 'İsteğe Bağlı',
      extDesc:
        'Opera, Chrome, Edge ve Brave sağ tık menüsüne "Folia ile İndir" seçeneğini ve YouTube indirme butonunu ekler.',
      extBtn: 'Eklenti Paketini İndir',
      driveArchiveBtn: 'GitHub Releases Sayfasını Aç',
      checksumToggleShow: 'SHA-256 güvenlik doğrulama kodlarını göster',
      checksumToggleHide: 'SHA-256 güvenlik doğrulama kodlarını gizle',
      copyBtn: 'Kodu Kopyala',
      copiedBtn: 'Kopyalandı'
    },
    faq: {
      eyebrow: 'Merak Edilenler',
      title: 'Sık sorulan sorular',
      items: [
        {
          q: 'Folia gerçekten ücretsiz mi ve internet kotası veya dosya sınırı var mı?',
          a: 'Tamamen ücretsizdir ve reklamsızdır. Dönüştürme, ZIP, PDF, görsel ve video düzenleme araçları bilgisayarınızda çalıştığı için dosya boyutu veya günlük kullanım sınırı yoktur.'
        },
        {
          q: 'Windows kurulumda neden "Ek bilgi / Yine de çalıştır" soruyor?',
          a: 'Büyük yazılım şirketlerinin kullandığı yıllık ücretli kod imzalama sertifikası henüz bulunmadığı için Windows yeni bağımsız programlarda bu uyarıyı gösterir. İsteyenler SHA-256 kodunu karşılaştırarak dosyanın doğruluğunu kontrol edebilir.'
        },
        {
          q: 'Kullanıcılarım veya arkadaşlarım yeni güncellemeleri nasıl alacak?',
          a: 'Folia her açılışta güncellemeleri otomatik kontrol eder. Yeni sürüm yayınlandığında pencerenin üstünde bildirim çıkar ve kullanıcı tek tıkla güncelleyebilir.'
        },
        {
          q: '50 saniyelik bir videonun içinden sadece 5 saniyelik kısım veya ortasını çıkarma nasıl yapılır?',
          a: 'Video Kes ekranında "Aralığı Kırp" sekmesini seçip başlangıç saniyesini ayarladıktan sonra "5 sn" butonuna tıklayabilirsiniz. Ortadaki bir bölümü silmek için "Bölüm Çıkar & Birleştir" sekmesini kullanmanız yeterlidir.'
        },
        {
          q: 'Opera veya Chrome eklentisini kurmadan da kullanabilir miyim?',
          a: 'Evet. Masaüstü uygulaması tek başına çalışır; link kopyalayıp yapıştırarak tüm özellikleri kullanabilirsiniz. Eklenti sadece tarayıcıda sağ tıklamayı kolaylaştırmak içindir.'
        }
      ]
    },
    footer: {
      tagline: 'Tek tıkla indir, zahmetsizce dönüştür. Windows için yerel medya ve dosya stüdyosu.',
      linksTitle: 'Sayfalar',
      archiveLabel: 'GitHub & Sürümler',
      rightNote: 'Tüm dönüştürme ve düzenleme işlemleri bilgisayarınızda yerel olarak gerçekleşir.'
    }
  },
  en: {
    skipLink: 'Skip to main content',
    nav: {
      features: 'Features',
      tools: 'All Tools',
      install: 'Setup Guide',
      download: 'Download'
    },
    hero: {
      badge: 'Windows 10 / 11 · Free and local',
      title: 'Download video, convert files, build PDFs and ZIPs.',
      subtitle:
        'Save videos and audio from the web, then convert, trim, edit, zip, and clean your files directly on your own computer without uploading anything online.',
      primaryBtn: 'Download for Windows',
      secondaryBtn: 'Explore Features',
      metaLine: 'All-in-one installer · No extra tools needed'
    },
    showcase: {
      eyebrow: 'Interactive Walkthrough',
      title: 'Scroll down to step through every Folia tool',
      subtitle:
        'Replace dozens of ad-filled websites with one calm desktop app that keeps every file on your own drive.',
      subTabsTitle: 'Privacy and Document Tools',
      chapters: [
        {
          id: 'downloader',
          step: '01',
          tag: 'Video, Audio & Photos',
          title: 'Download video, MP3, or photos in one click',
          body: 'Paste a link from YouTube, X, Instagram, or TikTok, or right-click media in Opera or Chrome. Videos and photos stay neatly organized in separate folders.',
          bullets: [
            'MP4 video up to 4K or pure audio in MP3, M4A, and FLAC',
            'Save photos as Original, JPG, PNG, or WebP in a separate photo folder',
            'Built-in Opera and Chrome right-click menus and cookie support'
          ],
          image: '/screens/downloader.webp',
          alt: 'Folia Downloader window'
        },
        {
          id: 'convert',
          step: '02',
          tag: 'Convert & PDF',
          title: 'Convert photos, videos, audio, and PDFs',
          body: 'Turn stubborn WebP or AVIF pictures into JPG, PNG, ICO, or a clean PDF document. Convert videos to MP4 or extract crisp audio tracks locally.',
          bullets: [
            'Convert images into A4 or exact-fit PDF documents',
            'Combine multiple images into a single multi-page PDF',
            'Supports WebP, JPG, PNG, ICO, MP4, MKV, MP3, WAV, and FLAC'
          ],
          image: '/screens/convert.webp',
          alt: 'Folia Convert window'
        },
        {
          id: 'zip',
          step: '03',
          tag: 'Archiving',
          title: 'Pack files and folders into a ZIP in seconds',
          body: 'Bundle loose files or whole nested folders into a neat ZIP or 7Z archive, or inspect and unpack ZIP, RAR, and TAR files without extra software.',
          bullets: [
            'Zip single files or entire folder trees with sub-folders intact',
            'Fast, balanced, or maximum compression in ZIP and 7Z formats',
            'Inspect contents and extract ZIP, 7Z, RAR, and TAR cleanly'
          ],
          image: '/screens/zip.webp',
          alt: 'Folia Create ZIP window'
        },
        {
          id: 'image-editor',
          step: '04',
          tag: 'Image Studio',
          title: 'Crop, redact, and place text at any angle',
          body: 'Trim edges before sharing screenshots, hide sensitive details with pixel mosaic or solid black boxes, and add crisp labels with adjustable size, alignment, and rotation.',
          bullets: [
            'Freeform crop or 16:9, 1:1, and 9:16 social aspect presets',
            'One-drag pixel redaction, arrows, shapes, and freehand pen',
            'Draggable multi-line text with font size, alignment, and -180° to +180° rotation'
          ],
          image: '/screens/image-editor.webp',
          alt: 'Folia Image Editor window'
        },
        {
          id: 'video-trim',
          step: '05',
          tag: 'Video Trim',
          title: 'Keep exact clips or cut sections out and stitch',
          body: 'Pull a clean 5-second clip from anywhere inside a long video, or mark unwanted middle parts to cut them out and stitch the rest seamlessly.',
          bullets: [
            'One-click 5s, 10s, 15s, and 30s clip presets plus exact seconds input',
            'Remove multiple unwanted sections and stitch remaining segments',
            'Optional audio removal or direct animated GIF export'
          ],
          image: '/screens/video-trim.webp',
          alt: 'Folia Video Trim window'
        },
        {
          id: 'docs',
          step: '06',
          tag: 'PDF, QR & Privacy',
          title: 'Manage PDFs, read QR codes, and strip hidden metadata',
          body: 'Merge or split PDFs, decode QR codes straight from your clipboard, and erase hidden GPS location, camera, or author tags before sending files.',
          bullets: [
            'Merge, split, render pages to images, or shrink PDF size',
            'Decode QR codes from files or clipboard images and export PNG/SVG',
            'Strip EXIF, GPS, audio ID3, and PDF author properties cleanly'
          ],
          image: '/screens/pdf.webp',
          alt: 'Folia PDF, QR Code, and Metadata views',
          subTabs: [
            { id: 'pdf', label: 'PDF Tools', image: '/screens/pdf.webp' },
            { id: 'qr', label: 'QR Code', image: '/screens/qr.webp' },
            { id: 'metadata', label: 'Metadata', image: '/screens/metadata.webp' }
          ]
        }
      ]
    },
    grid: {
      eyebrow: 'Everything in One Window',
      title: 'Nine everyday tools built into Folia',
      subtitle:
        'Stop hunting for trustworthy websites every time you need to convert a photo, zip a folder, or trim a clip.',
      items: [
        {
          name: 'Downloader',
          desc: 'Save videos up to 4K, extract MP3 audio, and store photos in a dedicated separate folder.'
        },
        {
          name: 'Convert',
          desc: 'Convert images, video, and audio locally, including exporting images straight to PDF.'
        },
        {
          name: 'Create ZIP',
          desc: 'Package files and full folders into ZIP/7Z archives or inspect and extract existing ones.'
        },
        {
          name: 'Image Editor',
          desc: 'Crop, rotate, draw arrows, redact private numbers, and add rotated multi-line text.'
        },
        {
          name: 'Video Trim',
          desc: 'Extract exact sub-second clips or cut unwanted sections out and stitch the rest.'
        },
        {
          name: 'PDF Tools',
          desc: 'Merge, split, convert pages to images, and shrink PDFs offline.'
        },
        {
          name: 'QR Code',
          desc: 'Read QR codes from images or clipboard and generate PNG or SVG QR codes.'
        },
        {
          name: 'Metadata',
          desc: 'Inspect and erase hidden GPS, camera, and author data before sharing files.'
        },
        {
          name: 'Library & Right-Click',
          desc: 'Browse recent outputs easily and send files straight to Folia from Windows Explorer.'
        }
      ]
    },
    trust: {
      eyebrow: 'Private by Design',
      title: 'Runs on your PC without uploading files anywhere',
      subtitle:
        'Online tools ask you to upload personal photos, documents, and videos to someone else’s server. Folia keeps every byte on your computer.',
      points: [
        {
          title: 'Zero file uploads',
          desc: 'Converting, zipping, PDF editing, and redaction work completely offline.'
        },
        {
          title: 'Engines included',
          desc: 'FFmpeg, yt-dlp, and 7-Zip come bundled inside the installer with no extra setup.'
        },
        {
          title: 'Verified in-app updates',
          desc: 'Notifies users inside the app when a new version ships and checks SHA-256 hashes.'
        },
        {
          title: 'Dark and light themes',
          desc: 'Switch between deep forest dark mode and clean daylight mode whenever you want.'
        }
      ],
      previewAlt: 'Folia Settings view in light theme'
    },
    install: {
      eyebrow: 'Quick Start',
      title: 'Ready in three simple steps',
      subtitle:
        'Designed so anyone can download, install, and start using Folia in under two minutes.',
      steps: [
        {
          num: '01',
          title: 'Download the installer',
          desc: 'Click the Windows Setup button below and open the downloaded file. It creates your Desktop and Start Menu shortcuts automatically.'
        },
        {
          num: '02',
          title: 'Allow Windows SmartScreen once',
          desc: 'Because Folia is an independent release without a paid certificate, Windows may show a protective prompt on first launch.'
        },
        {
          num: '03',
          title: 'Add the browser extension (optional)',
          desc: 'Folia works on its own. If you also want right-click downloads in Opera or Chrome, load the unpacked extension folder.'
        }
      ],
      smartScreen: {
        header: 'Windows protected your PC',
        body: 'Microsoft Defender SmartScreen prevented an unrecognized app from starting.',
        step1Label: '1. Click the link on the left:',
        step1Action: 'More info',
        step2Label: '2. Click the button that appears:',
        step2Action: 'Run anyway'
      },
      extensionBox: {
        title: 'Optional Browser Extension Setup (Opera / Chrome / Edge)',
        steps: [
          'Download "Browser Extension (.zip)" below, right-click it, and click "Extract All..." into a folder.',
          'Open opera://extensions (or chrome://extensions) in your browser address bar.',
          'Turn on "Developer mode" in the top-right corner.',
          'Click "Load unpacked" and select the extracted folder.'
        ]
      }
    },
    downloads: {
      eyebrow: 'Download Center',
      title: 'Always the latest Folia release',
      subtitle:
        'This section syncs with our live release feed so installer links, file sizes, and SHA-256 checksums update automatically.',
      liveLabel: 'Live feed',
      fallbackLabel: 'Release ready',
      notesLabel: 'What is new in this release',
      setupTitle: 'Windows Setup',
      setupBadge: 'Recommended',
      setupDesc:
        'Standard Windows installer. Adds Desktop and Start Menu shortcuts and uninstalls cleanly from Windows Settings.',
      setupBtn: 'Download Setup',
      portableTitle: 'Portable Edition',
      portableBadge: 'No Install',
      portableDesc:
        'Single standalone executable. Run straight from any folder or USB drive with zero installation.',
      portableBtn: 'Download Portable',
      extTitle: 'Browser Extension',
      extBadge: 'Optional',
      extDesc:
        'Adds the right-click Folia download menu and YouTube download buttons to Opera, Chrome, Edge, and Brave.',
      extBtn: 'Download Extension',
      driveArchiveBtn: 'Open GitHub Releases',
      checksumToggleShow: 'Show SHA-256 verification checksums',
      checksumToggleHide: 'Hide SHA-256 verification checksums',
      copyBtn: 'Copy Hash',
      copiedBtn: 'Copied'
    },
    faq: {
      eyebrow: 'Questions',
      title: 'Frequently asked questions',
      items: [
        {
          q: 'Is Folia free and are there any file size or daily limits?',
          a: 'Yes, Folia is free and ad-free. Because conversion, ZIP, PDF, image editing, and video trimming run on your own CPU, there are no file size caps or daily limits.'
        },
        {
          q: 'Why does Windows show SmartScreen on first launch?',
          a: 'Folia does not yet carry a paid commercial Authenticode certificate, so Windows prompts once on fresh unsigned installers. You can verify the download checksums below against SHA-256.'
        },
        {
          q: 'How do people who already installed Folia receive updates?',
          a: 'Folia checks for updates automatically in the background and shows an in-app banner so users can download, verify SHA-256, and launch the new installer in one click.'
        },
        {
          q: 'How do I grab a 5-second clip from a longer video or remove the middle?',
          a: 'Open Video Trim, set your start second and click the 5s preset button to keep a clean 5-second clip. Switch to Cut Out & Stitch to mark sections to remove and join the rest.'
        },
        {
          q: 'Do I have to install the browser extension?',
          a: 'No. The desktop app works completely on its own; the extension simply adds convenient right-click download shortcuts inside Opera and Chromium browsers.'
        }
      ]
    },
    footer: {
      tagline: 'Download in one click, convert effortlessly. Local media and file studio for Windows.',
      linksTitle: 'Navigation',
      archiveLabel: 'GitHub & Releases',
      rightNote: 'All file conversions and edits stay strictly on your own computer.'
    }
  }
};

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** i;
  return `${val >= 100 || i === 0 ? Math.round(val) : val.toFixed(1)} ${units[i]}`;
}
