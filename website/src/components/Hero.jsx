import React from 'react';
import { Download, ArrowDown } from 'lucide-react';
import { formatBytes } from '../content';

export default function Hero({ t, release }) {
  const setupUrl = release?.setup?.url || '#indir';
  const version = release?.version || '3.0.1';
  const setupSize = release?.setup?.size ? formatBytes(release.setup.size) : '276 MB';

  return (
    <section id="top" className="hero-section">
      <div className="hero-glow" aria-hidden="true" />
      <div className="wrap hero-grid">
        <div className="hero-copy" data-enter="1">
          <div className="hero-badge">
            <span className="pulse-dot" aria-hidden="true" />
            <span>{t.hero.badge}</span>
            <span className="tabular hero-ver">v{version}</span>
          </div>

          <h1 className="hero-h1">{t.hero.title}</h1>
          <p className="hero-sub">{t.hero.subtitle}</p>

          <div className="hero-actions">
            <a href={setupUrl} className="btn btn-primary btn-lg">
              <Download size={17} />
              <span>{t.hero.primaryBtn}</span>
              <span className="btn-meta tabular">
                v{version} · {setupSize}
              </span>
            </a>

            <a href="#ozellikler" className="btn btn-ghost-light btn-lg">
              <span>{t.hero.secondaryBtn}</span>
              <ArrowDown size={16} />
            </a>
          </div>

          <p className="hero-footnote">{t.hero.metaLine}</p>
        </div>

        <div className="hero-visual" data-enter="2">
          <div className="app-bezel">
            <img
              src="/screens/downloader.webp"
              alt="Folia desktop app"
              width="1180"
              height="780"
              loading="eager"
              decoding="async"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
