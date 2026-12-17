import React from 'react';
import { FoliaLogo } from './FoliaMark';
import { GITHUB_RELEASES_URL } from '../content';

export default function Footer({ t, release }) {
  const version = release?.version || '3.0.1';

  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        <div className="footer-brand-col">
          <FoliaLogo size={26} variant="dark" />
          <p className="footer-tagline">{t.footer.tagline}</p>
        </div>

        <div className="footer-links-col">
          <div className="footer-heading">{t.footer.linksTitle}</div>
          <a href="#ozellikler">{t.nav.features}</a>
          <a href="#araclar">{t.nav.tools}</a>
          <a href="#kurulum">{t.nav.install}</a>
          <a href="#indir">{t.nav.download}</a>
          <a href={GITHUB_RELEASES_URL} target="_blank" rel="noopener noreferrer">
            {t.footer.archiveLabel}
          </a>
        </div>
      </div>

      <div className="wrap footer-bottom">
        <span>Folia · v{version}</span>
        <span>{t.footer.rightNote}</span>
      </div>
    </footer>
  );
}
