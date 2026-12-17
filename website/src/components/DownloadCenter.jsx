import React, { useState } from 'react';
import {
  Download,
  HardDriveDownload,
  Puzzle,
  ExternalLink,
  Copy,
  Check,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { DRIVE_ARCHIVE_URL, formatBytes } from '../content';

export default function DownloadCenter({ t, lang, release, isLiveFeed }) {
  const [showChecksums, setShowChecksums] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const version = release?.version || '3.0.1';
  const publishedDate = release?.publishedAt
    ? new Date(release.publishedAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'tr-TR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : '';

  const setup = release?.setup || {};
  const portable = release?.portable || {};
  const extension = release?.extension || {};

  async function copyHash(key, hash) {
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch (_) {
      // ignore clipboard restrictions
    }
  }

  return (
    <section id="indir" className="download-section">
      <div className="wrap">
        <div className="download-head">
          <div>
            <div className="eyebrow eyebrow-light">{t.downloads.eyebrow}</div>
            <h2 className="h2 h2-light">{t.downloads.title}</h2>
            <p className="section-sub section-sub-light">{t.downloads.subtitle}</p>
          </div>

          <div className="release-meta-box">
            <div className="release-status-row">
              <span className="pulse-dot" aria-hidden="true" />
              <span>{isLiveFeed ? t.downloads.liveLabel : t.downloads.fallbackLabel}</span>
              <span className="tabular release-ver-pill">v{version}</span>
              {publishedDate && <span className="release-date tabular">{publishedDate}</span>}
            </div>
            {release?.notes && (
              <div className="release-notes">
                <strong>{t.downloads.notesLabel}:</strong> {release.notes}
              </div>
            )}
          </div>
        </div>

        <div className="download-cards-grid">
          <div className="dl-card dl-card-featured">
            <div className="dl-card-top">
              <div className="dl-icon" aria-hidden="true">
                <Download size={20} />
              </div>
              <span className="dl-badge dl-badge-primary">{t.downloads.setupBadge}</span>
            </div>
            <h3 className="dl-title">{t.downloads.setupTitle}</h3>
            <p className="dl-desc">{t.downloads.setupDesc}</p>
            <div className="dl-file-meta tabular">
              <span>{setup.name || `Folia Setup ${version}.exe`}</span>
              {setup.size > 0 && <span>{formatBytes(setup.size)}</span>}
            </div>
            <a href={setup.url || DRIVE_ARCHIVE_URL} className="btn btn-primary dl-btn">
              <Download size={16} />
              {t.downloads.setupBtn}
            </a>
          </div>

          <div className="dl-card">
            <div className="dl-card-top">
              <div className="dl-icon" aria-hidden="true">
                <HardDriveDownload size={20} />
              </div>
              <span className="dl-badge">{t.downloads.portableBadge}</span>
            </div>
            <h3 className="dl-title">{t.downloads.portableTitle}</h3>
            <p className="dl-desc">{t.downloads.portableDesc}</p>
            <div className="dl-file-meta tabular">
              <span>{portable.name || `Folia ${version}.exe`}</span>
              {portable.size > 0 && <span>{formatBytes(portable.size)}</span>}
            </div>
            <a href={portable.url || DRIVE_ARCHIVE_URL} className="btn btn-secondary-dark dl-btn">
              <Download size={16} />
              {t.downloads.portableBtn}
            </a>
          </div>

          <div className="dl-card">
            <div className="dl-card-top">
              <div className="dl-icon" aria-hidden="true">
                <Puzzle size={20} />
              </div>
              <span className="dl-badge">{t.downloads.extBadge}</span>
            </div>
            <h3 className="dl-title">{t.downloads.extTitle}</h3>
            <p className="dl-desc">{t.downloads.extDesc}</p>
            <div className="dl-file-meta tabular">
              <span>{extension.name || `folia-tarayici-eklentisi-v${version}.zip`}</span>
              {extension.size > 0 && <span>{formatBytes(extension.size)}</span>}
            </div>
            <a href={extension.url || DRIVE_ARCHIVE_URL} className="btn btn-secondary-dark dl-btn">
              <Download size={16} />
              {t.downloads.extBtn}
            </a>
          </div>
        </div>

        <div className="download-footer-bar">
          <button
            type="button"
            className="btn btn-ghost-light btn-sm"
            aria-expanded={showChecksums}
            onClick={() => setShowChecksums((v) => !v)}
          >
            {showChecksums ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {showChecksums ? t.downloads.checksumToggleHide : t.downloads.checksumToggleShow}
          </button>

          <a
            href={release?.releasePageUrl || DRIVE_ARCHIVE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost-light btn-sm"
          >
            <ExternalLink size={14} />
            {t.downloads.driveArchiveBtn}
          </a>
        </div>

        {showChecksums && (
          <div className="checksum-panel">
            {[
              { key: 'setup', label: setup.name, hash: setup.sha256 },
              { key: 'portable', label: portable.name, hash: portable.sha256 },
              { key: 'extension', label: extension.name, hash: extension.sha256 }
            ]
              .filter((r) => r.hash)
              .map((row) => (
                <div className="checksum-row" key={row.key}>
                  <span className="checksum-name">{row.label}</span>
                  <code className="checksum-hash tabular">{row.hash}</code>
                  <button
                    type="button"
                    className="btn btn-secondary-dark btn-sm"
                    onClick={() => copyHash(row.key, row.hash)}
                  >
                    {copiedKey === row.key ? <Check size={13} /> : <Copy size={13} />}
                    {copiedKey === row.key ? t.downloads.copiedBtn : t.downloads.copyBtn}
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>
    </section>
  );
}
