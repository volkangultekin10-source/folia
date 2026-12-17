import React, { useEffect, useState } from 'react';
import fallbackRelease from './release-fallback.json';
import { CONTENT } from './content';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ScrollShowcase from './components/ScrollShowcase';
import FeatureGrid from './components/FeatureGrid';
import InstallGuide from './components/InstallGuide';
import DownloadCenter from './components/DownloadCenter';
import FaqSection from './components/FaqSection';
import Footer from './components/Footer';

export default function App() {
  const [lang, setLang] = useState('tr');
  const [release, setRelease] = useState(fallbackRelease);
  const [isLiveFeed, setIsLiveFeed] = useState(false);

  const t = CONTENT[lang] || CONTENT.tr;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'Folia — Download in one click, convert effortlessly.'
        : 'Folia — Tek tıkla indir, zahmetsizce dönüştür.';
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/latest', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then((data) => {
        if (!cancelled && data && data.version && data.setup?.url) {
          setRelease(data);
          setIsLiveFeed(true);
        }
      })
      .catch(() => {
        // Keep immediate fallback release cleanly
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="site-root">
      <a href="#main-content" className="skip-link">
        {t.skipLink}
      </a>

      <Navbar t={t} lang={lang} setLang={setLang} />

      <main id="main-content">
        <Hero t={t} release={release} />
        <ScrollShowcase t={t} />
        <FeatureGrid t={t} />
        <InstallGuide t={t} />
        <DownloadCenter t={t} lang={lang} release={release} isLiveFeed={isLiveFeed} />
        <FaqSection t={t} />
      </main>

      <Footer t={t} release={release} />
    </div>
  );
}
