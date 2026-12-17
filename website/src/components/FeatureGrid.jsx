import React from 'react';
import {
  Download,
  ArrowRightLeft,
  Archive,
  Crop,
  Scissors,
  FileText,
  QrCode,
  Shield,
  FolderArchive,
  HardDrive,
  PackageCheck,
  ShieldCheck,
  SunMoon
} from 'lucide-react';

const TOOL_ICONS = [
  Download,
  ArrowRightLeft,
  Archive,
  Crop,
  Scissors,
  FileText,
  QrCode,
  Shield,
  FolderArchive
];

const TRUST_ICONS = [HardDrive, PackageCheck, ShieldCheck, SunMoon];

export default function FeatureGrid({ t }) {
  return (
    <>
      <section id="araclar" className="tools-section">
        <div className="wrap">
          <div className="section-head">
            <div className="eyebrow">{t.grid.eyebrow}</div>
            <h2 className="h2">{t.grid.title}</h2>
            <p className="section-sub">{t.grid.subtitle}</p>
          </div>

          <div className="tools-grid">
            {t.grid.items.map((item, idx) => {
              const Icon = TOOL_ICONS[idx] || FileText;
              return (
                <div className="tool-card" key={item.name}>
                  <div className="tool-icon-wrap" aria-hidden="true">
                    <Icon size={20} />
                  </div>
                  <h3 className="tool-title">{item.name}</h3>
                  <p className="tool-desc">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="trust-section">
        <div className="wrap trust-grid">
          <div className="trust-copy">
            <div className="eyebrow">{t.trust.eyebrow}</div>
            <h2 className="h2">{t.trust.title}</h2>
            <p className="section-sub">{t.trust.subtitle}</p>

            <div className="trust-points">
              {t.trust.points.map((pt, idx) => {
                const Icon = TRUST_ICONS[idx] || ShieldCheck;
                return (
                  <div className="trust-point" key={pt.title}>
                    <div className="trust-icon" aria-hidden="true">
                      <Icon size={18} />
                    </div>
                    <div>
                      <h3 className="trust-point-title">{pt.title}</h3>
                      <p className="trust-point-desc">{pt.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="trust-visual">
            <div className="app-bezel bezel-light-frame">
              <img
                src="/screens/settings-light.webp"
                alt={t.trust.previewAlt}
                width="1180"
                height="780"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
