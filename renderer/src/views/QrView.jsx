import React, { useEffect, useState } from 'react';
import { QrCode, Clipboard, Copy, ExternalLink, Download, Image as ImageIcon } from 'lucide-react';

export default function QrView({ t, qrInputPath, setQrInputPath, notify }) {
  const [tab, setTab] = useState('read'); // read | create
  const [decoded, setDecoded] = useState(null);
  const [readError, setReadError] = useState('');

  const [payloadType, setPayloadType] = useState('text'); // text | wifi
  const [textVal, setTextVal] = useState('https://github.com/orkunisitmak/nashi-app');
  const [ssid, setSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState('WPA');
  const [size, setSize] = useState(512);
  const [ecc, setEcc] = useState('M');
  const [colorMode, setColorMode] = useState('light');
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!qrInputPath) return;
    setTab('read');
    decodePath(qrInputPath);
  }, [qrInputPath]);

  async function decodePath(filePath) {
    setReadError('');
    setDecoded(null);
    try {
      const res = await window.hizli.qr.decodeFile(filePath);
      if (res.found) setDecoded(res);
      else setReadError(t.qr.notFound);
    } catch (err) {
      setReadError(err.message);
    }
  }

  async function pickQrImage() {
    const paths = await window.hizli.files.pickFiles([
      { name: 'Görseller', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }
    ]);
    if (paths && paths[0]) {
      setQrInputPath(paths[0]);
      await decodePath(paths[0]);
    }
  }

  async function readFromClipboard() {
    setReadError('');
    setDecoded(null);
    const res = await window.hizli.qr.decodeClipboard();
    if (res.emptyClipboard) {
      setReadError(t.qr.clipboardEmpty);
    } else if (res.found) {
      setDecoded(res);
    } else {
      setReadError(t.qr.notFound);
    }
  }

  const qrContent =
    payloadType === 'wifi'
      ? `WIFI:T:${wifiSec};S:${ssid};P:${wifiPass};;`
      : textVal;

  useEffect(() => {
    let alive = true;
    if (!qrContent.trim()) {
      setPreviewUrl('');
      return;
    }
    const fgColor = colorMode === 'dark' ? '#F8FAF9' : '#082B1E';
    const bgColor = colorMode === 'dark' ? '#062016' : '#FFFFFF';
    window.hizli.qr
      .generate({ content: qrContent, format: 'png', size: Number(size), fgColor, bgColor, errorCorrection: ecc })
      .then((res) => {
        if (alive && res?.dataUrl) setPreviewUrl(res.dataUrl);
      })
      .catch(() => {
        if (alive) setPreviewUrl('');
      });
    return () => {
      alive = false;
    };
  }, [qrContent, size, ecc, colorMode]);

  async function saveOutput(fmt) {
    try {
      const fgColor = colorMode === 'dark' ? '#F8FAF9' : '#082B1E';
      const bgColor = colorMode === 'dark' ? '#062016' : '#FFFFFF';
      const res = await window.hizli.qr.save({
        content: qrContent,
        format: fmt,
        size: Number(size),
        fgColor,
        bgColor,
        errorCorrection: ecc,
        fileName: 'folia-qr'
      });
      notify(`${t.common.saved}: ${res.outputPath}`, 'ok');
    } catch (err) {
      notify(err.message, 'err');
    }
  }

  if (tab === 'read') {
    return (
      <div className="view-shell">
        <div className="toolbar-band">
          <div className="toolbar-top">
            <div>
              <h2 className="view-title">{t.qr.title}</h2>
              <p className="view-sub">{t.qr.subtitle}</p>
            </div>
            <div className="segmented" style={{ width: 220 }}>
              <button type="button" className="seg-btn active" onClick={() => setTab('read')}>
                {t.qr.readTab}
              </button>
              <button type="button" className="seg-btn" onClick={() => setTab('create')}>
                {t.qr.createTab}
              </button>
            </div>
          </div>
        </div>

        <div className="list-viewport">
          <div className="staged-Area-empty" onClick={pickQrImage}>
            <ImageIcon size={24} strokeWidth={1.5} />
            <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{t.qr.dropRead}</div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 6 }}
              onClick={(e) => {
                e.stopPropagation();
                readFromClipboard();
              }}
            >
              <Clipboard size={14} />
              {t.qr.readClipboard}
            </button>
          </div>

          {readError && (
            <div className="section-band" style={{ color: 'var(--err)' }}>
              {readError}
            </div>
          )}

          {decoded && (
            <div className="section-band">
              <div className="toolbar-top" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>{t.qr.decodedTitle}</span>
                  <span className="fmt-label ok">
                    {decoded.parsed?.kind === 'url'
                      ? t.qr.kindUrl
                      : decoded.parsed?.kind === 'wifi'
                      ? t.qr.kindWifi
                      : t.qr.kindText}
                  </span>
                </div>
                <div className="toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={async () => {
                      await window.hizli.files.copyText(decoded.text);
                      notify(t.common.copied, 'ok');
                    }}
                  >
                    <Copy size={13} />
                    {t.common.copied === 'Copied' ? 'Copy' : 'Kopyala'}
                  </button>
                  {decoded.parsed?.kind === 'url' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => window.hizli.files.openFile(decoded.parsed.url)}
                    >
                      <ExternalLink size={13} />
                      {t.qr.openUrl}
                    </button>
                  )}
                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  background: 'var(--bg-sidebar)',
                  border: '1px solid var(--line)',
                  borderRadius: 6,
                  wordBreak: 'break-all'
                }}
              >
                {decoded.text}
              </div>

              {decoded.parsed?.kind === 'wifi' && (
                <div style={{ marginTop: 12, borderTop: '1px solid var(--line)' }}>
                  <div className="kv-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                    <span className="kv-key">{t.qr.wifiSsid}</span>
                    <span className="kv-val">{decoded.parsed.ssid}</span>
                  </div>
                  <div className="kv-row" style={{ paddingLeft: 0, paddingRight: 0 }}>
                    <span className="kv-key">{t.qr.wifiPass}</span>
                    <span className="kv-val">{decoded.parsed.password || '-'}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="split-studio">
      <div className="studio-canvas">
        <div className="canvas-head">
          <div>
            <h2 className="view-title">{t.qr.title}</h2>
            <p className="view-sub">{t.qr.subtitle}</p>
          </div>
          <div className="segmented" style={{ width: 220 }}>
            <button type="button" className="seg-btn" onClick={() => setTab('read')}>
              {t.qr.readTab}
            </button>
            <button type="button" className="seg-btn active" onClick={() => setTab('create')}>
              {t.qr.createTab}
            </button>
          </div>
        </div>

        <div className="qr-preview-stage">
          {previewUrl ? (
            <div className={`qr-frame ${colorMode === 'dark' ? 'dark-bg' : ''}`}>
              <img src={previewUrl} alt="QR" />
            </div>
          ) : (
            <div className="empty-block">
              <QrCode size={32} strokeWidth={1.4} />
            </div>
          )}
          <div className="toolbar-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!qrContent.trim()}
              onClick={() => saveOutput('png')}
            >
              <Download size={14} />
              {t.qr.savePng}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!qrContent.trim()}
              onClick={() => saveOutput('svg')}
            >
              <Download size={14} />
              {t.qr.saveSvg}
            </button>
          </div>
        </div>
      </div>

      <aside className="studio-inspector">
        <div className="inspector-scroll">
          <div className="inspector-section">
            <span className="inspector-label">{t.qr.payloadType}</span>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${payloadType === 'text' ? 'active' : ''}`}
                onClick={() => setPayloadType('text')}
              >
                URL / Metin
              </button>
              <button
                type="button"
                className={`seg-btn ${payloadType === 'wifi' ? 'active' : ''}`}
                onClick={() => setPayloadType('wifi')}
              >
                Wi-Fi
              </button>
            </div>
          </div>

          {payloadType === 'text' ? (
            <div className="inspector-section">
              <span className="inspector-label">{t.qr.textInput}</span>
              <input
                type="text"
                className="input"
                value={textVal}
                onChange={(e) => setTextVal(e.target.value)}
              />
            </div>
          ) : (
            <>
              <div className="inspector-section">
                <span className="inspector-label">{t.qr.wifiSsid}</span>
                <input
                  type="text"
                  className="input"
                  value={ssid}
                  onChange={(e) => setSsid(e.target.value)}
                />
              </div>
              <div className="inspector-section">
                <span className="inspector-label">{t.qr.wifiPass}</span>
                <input
                  type="text"
                  className="input"
                  value={wifiPass}
                  onChange={(e) => setWifiPass(e.target.value)}
                />
              </div>
              <div className="inspector-section">
                <span className="inspector-label">{t.qr.wifiSec}</span>
                <select className="select" value={wifiSec} onChange={(e) => setWifiSec(e.target.value)}>
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Şifresiz</option>
                </select>
              </div>
            </>
          )}

          <div className="inspector-section">
            <span className="inspector-label">{t.qr.size}</span>
            <select className="select tabular" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="256">256 × 256</option>
              <option value="512">512 × 512</option>
              <option value="1024">1024 × 1024</option>
            </select>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.qr.errorCorr}</span>
            <select className="select" value={ecc} onChange={(e) => setEcc(e.target.value)}>
              <option value="L">L (7%)</option>
              <option value="M">M (15%)</option>
              <option value="Q">Q (25%)</option>
              <option value="H">H (30%)</option>
            </select>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">{t.qr.colorPreset}</span>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${colorMode === 'light' ? 'active' : ''}`}
                onClick={() => setColorMode('light')}
              >
                {t.qr.colorDark}
              </button>
              <button
                type="button"
                className={`seg-btn ${colorMode === 'dark' ? 'active' : ''}`}
                onClick={() => setColorMode('dark')}
              >
                {t.qr.colorInvert}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
