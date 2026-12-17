import React from 'react';
import { ShieldAlert, ArrowRight, Chrome } from 'lucide-react';

export default function InstallGuide({ t }) {
  return (
    <section id="kurulum" className="install-section">
      <div className="wrap">
        <div className="section-head">
          <div className="eyebrow">{t.install.eyebrow}</div>
          <h2 className="h2">{t.install.title}</h2>
          <p className="section-sub">{t.install.subtitle}</p>
        </div>

        <div className="install-steps-grid">
          {t.install.steps.map((step) => (
            <div className="install-step-card" key={step.num}>
              <span className="install-num tabular">{step.num}</span>
              <h3 className="install-step-title">{step.title}</h3>
              <p className="install-step-desc">{step.desc}</p>
            </div>
          ))}
        </div>

        <div className="install-helpers-grid">
          <div className="smartscreen-card">
            <div className="smartscreen-top">
              <ShieldAlert size={18} aria-hidden="true" />
              <span>{t.install.smartScreen.header}</span>
            </div>
            <p className="smartscreen-body">{t.install.smartScreen.body}</p>

            <div className="smartscreen-actions-guide">
              <div className="ss-row">
                <span>{t.install.smartScreen.step1Label}</span>
                <span className="ss-pill-link">{t.install.smartScreen.step1Action}</span>
              </div>
              <div className="ss-row">
                <span>{t.install.smartScreen.step2Label}</span>
                <span className="ss-pill-btn">
                  <ArrowRight size={13} aria-hidden="true" />
                  {t.install.smartScreen.step2Action}
                </span>
              </div>
            </div>
          </div>

          <div className="ext-guide-card">
            <div className="ext-guide-head">
              <Chrome size={18} aria-hidden="true" />
              <h3>{t.install.extensionBox.title}</h3>
            </div>
            <ol className="ext-guide-list">
              {t.install.extensionBox.steps.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
