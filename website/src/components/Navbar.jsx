import React, { useEffect, useState } from 'react';
import { Menu, X, Download } from 'lucide-react';
import { FoliaLogo } from './FoliaMark';

export default function Navbar({ t, lang, setLang }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const links = [
    { href: '#ozellikler', label: t.nav.features },
    { href: '#araclar', label: t.nav.tools },
    { href: '#kurulum', label: t.nav.install },
    { href: '#indir', label: t.nav.download }
  ];

  return (
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="wrap nav-inner">
        <a href="#top" className="nav-brand" aria-label="Folia">
          <FoliaLogo size={26} variant="dark" />
        </a>

        <nav className="nav-links" aria-label="Ana menü">
          {links.map((item) => (
            <a key={item.href} href={item.href} className="nav-link">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="nav-actions">
          <div className="lang-pill" role="group" aria-label="Dil seçimi">
            <button
              type="button"
              className={`lang-btn ${lang === 'tr' ? 'active' : ''}`}
              onClick={() => setLang('tr')}
            >
              TR
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
            >
              EN
            </button>
          </div>

          <a href="#indir" className="btn btn-primary btn-sm nav-cta">
            <Download size={14} />
            {t.nav.download}
          </a>

          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-drawer">
          <div className="wrap mobile-drawer-inner">
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="mobile-nav-link"
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
            <a
              href="#indir"
              className="btn btn-primary btn-lg"
              style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
              onClick={() => setMenuOpen(false)}
            >
              <Download size={16} />
              {t.hero.primaryBtn}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
