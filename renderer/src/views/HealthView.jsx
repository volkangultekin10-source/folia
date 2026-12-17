import React, { useEffect, useState } from 'react';
import { RefreshCw, Copy, Activity } from 'lucide-react';

export default function HealthView({ t, notify }) {
  const [health, setHealth] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [testing, setTesting] = useState(false);

  async function refresh() {
    const data = await window.hizli.health.get();
    setHealth(data);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleUpdateYtDlp() {
    setUpdating(true);
    try {
      const res = await window.hizli.health.updateYtDlp();
      notify(res.output || 'yt-dlp güncel.', 'ok');
      await refresh();
    } catch (err) {
      notify(err.message || 'Güncelleme başarısız.', 'err');
    } finally {
      setUpdating(false);
    }
  }

  async function handleTestBridge() {
    setTesting(true);
    const res = await window.hizli.health.testBridge();
    setTesting(false);
    if (res.ok) {
      notify(t.health.bridgeOk, 'ok');
    } else {
      notify(`${t.health.bridgeFail}: ${res.error || res.status}`, 'err');
    }
    await refresh();
  }

  async function handleCopyExtPath() {
    if (!health?.extensionDir) return;
    await window.hizli.files.copyText(health.extensionDir);
    notify(t.common.copied, 'ok');
  }

  const tools = health?.tools;
  const bridge = health?.bridge;

  return (
    <div className="view-shell">
      <div className="toolbar-band">
        <div className="toolbar-top">
          <div>
            <h2 className="view-title">{t.health.title}</h2>
            <p className="view-sub">{t.health.subtitle}</p>
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleTestBridge} disabled={testing}>
              <Activity size={14} />
              {t.health.testBridge}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleUpdateYtDlp} disabled={updating}>
              <RefreshCw size={14} />
              {updating ? t.health.updating : t.health.updateYtDlp}
            </button>
          </div>
        </div>
      </div>

      <div className="list-viewport">
        <div className="section-band">
          <div className="pref-row">
            <div>
              <div className="pref-title">yt-dlp</div>
              <div className="pref-desc tabular">{tools?.ytdlp?.version || 'Bulunamadı'}</div>
            </div>
            <span className={`fmt-label ${tools?.ytdlp?.installed ? 'ok' : 'err'}`}>
              {tools?.ytdlp?.installed ? 'OK' : 'Eksik'}
            </span>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">FFmpeg & FFprobe</div>
              <div className="pref-desc tabular">{tools?.ffmpeg?.version || 'Bulunamadı'}</div>
            </div>
            <span className={`fmt-label ${tools?.ffmpeg?.installed ? 'ok' : 'err'}`}>
              {tools?.ffmpeg?.installed ? 'OK' : 'Eksik'}
            </span>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">Sharp</div>
              <div className="pref-desc tabular">v{tools?.sharp?.version || '-'}</div>
            </div>
            <span className={`fmt-label ${tools?.sharp?.installed ? 'ok' : 'err'}`}>
              {tools?.sharp?.installed ? 'OK' : 'Eksik'}
            </span>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">PDF Motoru (pdf-lib)</div>
              <div className="pref-desc tabular">v{tools?.pdfLib?.version || '-'}</div>
            </div>
            <span className={`fmt-label ${tools?.pdfLib?.installed ? 'ok' : 'err'}`}>
              {tools?.pdfLib?.installed ? 'OK' : 'Eksik'}
            </span>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">7-Zip (7za)</div>
              <div className="pref-desc tabular">{tools?.sevenZip?.version || 'Bulunamadı'}</div>
            </div>
            <span className={`fmt-label ${tools?.sevenZip?.installed ? 'ok' : 'err'}`}>
              {tools?.sevenZip?.installed ? 'OK' : 'Eksik'}
            </span>
          </div>

          <div className="pref-row">
            <div>
              <div className="pref-title">HTTP API Köprüsü</div>
              <div className="pref-desc tabular">
                {bridge?.listening ? `http://127.0.0.1:${bridge.port}` : bridge?.error || 'Kapalı'}
              </div>
            </div>
            <span className={`fmt-label ${bridge?.listening ? 'ok' : 'err'}`}>
              {bridge?.listening ? 'Aktif' : 'Kapalı'}
            </span>
          </div>
        </div>

        <div className="section-band">
          <div className="section-heading">{t.health.extCardTitle}</div>
          <p className="pref-desc" style={{ marginBottom: 12 }}>
            {t.health.extCardDesc}
          </p>
          <div className="path-control" style={{ maxWidth: 640 }}>
            <input className="input" type="text" readOnly value={health?.extensionDir || ''} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyExtPath}>
              <Copy size={13} />
              {t.health.copyPath}
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            <span className={`fmt-label ${bridge?.extensionSeenAt ? 'ok' : ''}`}>
              {bridge?.extensionSeenAt ? t.health.extConnected : t.health.extWaiting}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
