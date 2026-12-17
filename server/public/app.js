const downloadsMap = new Map();
let downloadsOrder = [];

const serverStatus = document.getElementById('serverStatus');
const statusText = document.getElementById('statusText');
const downloadForm = document.getElementById('downloadForm');
const urlInput = document.getElementById('urlInput');
const formatSelect = document.getElementById('formatSelect');
const qualitySelect = document.getElementById('qualitySelect');
const downloadsList = document.getElementById('downloadsList');
const downloadCount = document.getElementById('downloadCount');
const clearFinishedBtn = document.getElementById('clearFinishedBtn');
const openFolderBtn = document.getElementById('openFolderBtn');

const settingsForm = document.getElementById('settingsForm');
const downloadDirInput = document.getElementById('downloadDirInput');
const defaultFormatInput = document.getElementById('defaultFormatInput');
const defaultQualityInput = document.getElementById('defaultQualityInput');
const maxConcurrentInput = document.getElementById('maxConcurrentInput');
const ytdlpStatus = document.getElementById('ytdlpStatus');
const ffmpegStatus = document.getElementById('ffmpegStatus');
const updateYtdlpBtn = document.getElementById('updateYtdlpBtn');
const toastContainer = document.getElementById('toastContainer');

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function syncQualityDisabled() {
  qualitySelect.disabled = formatSelect.value === 'mp3';
}
formatSelect.addEventListener('change', syncQualityDisabled);

function applySettings(settings) {
  if (!settings) return;
  downloadDirInput.value = settings.downloadDir || '';
  defaultFormatInput.value = settings.defaultFormat || 'mp4';
  defaultQualityInput.value = settings.defaultQuality || 'best';
  maxConcurrentInput.value = String(settings.maxConcurrent || 3);
  formatSelect.value = settings.defaultFormat || 'mp4';
  qualitySelect.value = settings.defaultQuality || 'best';
  syncQualityDisabled();
}

function renderDownloads() {
  downloadCount.textContent = String(downloadsOrder.length);
  if (downloadsOrder.length === 0) {
    downloadsList.innerHTML =
      '<div class="empty-state">Henüz indirme yok. YouTube\'da gezerken <strong>Alt+Shift+D</strong> tuşlarına basın veya yukarıya bir link yapıştırın.</div>';
    return;
  }

  downloadsList.innerHTML = downloadsOrder
    .map((id) => downloadsMap.get(id))
    .filter(Boolean)
    .map((item) => {
      const isRunning = item.status === 'downloading' || item.status === 'queued';
      const pct = item.status === 'completed' ? 100 : item.percent || 0;
      const qualityLabel =
        item.format === 'mp3'
          ? 'MP3 320k'
          : item.quality === 'best'
          ? 'En İyi'
          : `${item.quality}p`;

      const statsParts = [];
      if (item.speed) statsParts.push(item.speed);
      if (item.eta) statsParts.push(`Kalan: ${item.eta}`);
      const rightText =
        item.status === 'completed'
          ? '%100'
          : statsParts.length
          ? `${pct}% • ${statsParts.join(' • ')}`
          : `${pct}%`;

      return `
        <div class="dl-item" data-id="${escapeHtml(item.id)}">
          <div class="dl-top">
            <div>
              <div class="dl-title">${escapeHtml(item.title || item.url)}</div>
              <div class="dl-meta">
                <span class="tag ${item.format === 'mp3' ? 'mp3' : ''}">${escapeHtml(item.format)}</span>
                <span>${escapeHtml(qualityLabel)}</span>
              </div>
            </div>
            <div class="dl-actions">
              ${
                item.status === 'completed'
                  ? `<button class="btn btn-ghost btn-sm" data-action="open" data-id="${escapeHtml(item.id)}">Klasörde Göster</button>`
                  : ''
              }
              ${
                item.status === 'error' || item.status === 'cancelled'
                  ? `<button class="btn btn-ghost btn-sm" data-action="retry" data-id="${escapeHtml(item.id)}">Tekrar Dene</button>`
                  : ''
              }
              <button class="btn ${isRunning ? 'btn-danger' : 'btn-ghost'} btn-sm" data-action="remove" data-id="${escapeHtml(item.id)}">
                ${isRunning ? 'İptal' : 'Sil'}
              </button>
            </div>
          </div>

          <div class="progress-track">
            <div class="progress-fill ${escapeHtml(item.status)}" style="width: ${pct}%"></div>
          </div>

          <div class="dl-status-row">
            <span>${escapeHtml(item.stage || item.status)}</span>
            <span>${escapeHtml(rightText)}</span>
          </div>

          ${item.error ? `<div class="dl-error">${escapeHtml(item.error)}</div>` : ''}
        </div>
      `;
    })
    .join('');
}

function upsertItem(item) {
  if (!downloadsMap.has(item.id)) {
    downloadsOrder.unshift(item.id);
  }
  downloadsMap.set(item.id, item);
  renderDownloads();
}

async function fetchHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    serverStatus.classList.remove('offline');
    serverStatus.classList.add('online');
    statusText.textContent = 'Sunucu Hazır';

    ytdlpStatus.textContent = data.tools.ytdlp.installed
      ? data.tools.ytdlp.version || 'Hazır'
      : 'Yok';
    ytdlpStatus.className = `tool-badge ${data.tools.ytdlp.installed ? 'ok' : 'missing'}`;

    ffmpegStatus.textContent = data.tools.ffmpeg.installed
      ? 'Hazır'
      : 'Yok';
    ffmpegStatus.className = `tool-badge ${data.tools.ffmpeg.installed ? 'ok' : 'missing'}`;
  } catch (_) {
    serverStatus.classList.remove('online');
    serverStatus.classList.add('offline');
    statusText.textContent = 'Bağlantı Yok';
  }
}

function connectEvents() {
  const es = new EventSource('/api/events');
  es.addEventListener('init', (e) => {
    const data = JSON.parse(e.data);
    downloadsMap.clear();
    downloadsOrder = [];
    for (const item of data.downloads || []) {
      downloadsMap.set(item.id, item);
      downloadsOrder.push(item.id);
    }
    applySettings(data.settings);
    renderDownloads();
    serverStatus.classList.remove('offline');
    serverStatus.classList.add('online');
    statusText.textContent = 'Sunucu Hazır';
  });

  es.addEventListener('download', (e) => {
    upsertItem(JSON.parse(e.data));
  });

  es.addEventListener('removed', (e) => {
    const { id } = JSON.parse(e.data);
    downloadsMap.delete(id);
    downloadsOrder = downloadsOrder.filter((x) => x !== id);
    renderDownloads();
  });

  es.addEventListener('cleared', () => {
    for (const id of [...downloadsOrder]) {
      const it = downloadsMap.get(id);
      if (it && it.status !== 'downloading' && it.status !== 'queued') {
        downloadsMap.delete(id);
      }
    }
    downloadsOrder = downloadsOrder.filter((id) => downloadsMap.has(id));
    renderDownloads();
  });

  es.addEventListener('settings', (e) => {
    applySettings(JSON.parse(e.data));
  });

  es.onerror = () => {
    serverStatus.classList.remove('online');
    serverStatus.classList.add('offline');
    statusText.textContent = 'Yeniden bağlanıyor...';
  };
}

downloadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;
  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        format: formatSelect.value,
        quality: qualitySelect.value
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'İndirme başlatılamadı.');
    urlInput.value = '';
    toast('İndirme kuyruğa eklendi.');
  } catch (err) {
    toast(err.message);
  }
});

downloadsList.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  if (action === 'remove') {
    await fetch(`/api/downloads/${id}`, { method: 'DELETE' });
  } else if (action === 'open') {
    await fetch(`/api/downloads/${id}/open`, { method: 'POST' });
  } else if (action === 'retry') {
    const item = downloadsMap.get(id);
    if (!item) return;
    await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: item.url,
        format: item.format,
        quality: item.quality,
        title: item.title
      })
    });
    toast('Tekrar kuyruğa eklendi.');
  }
});

clearFinishedBtn.addEventListener('click', async () => {
  await fetch('/api/downloads', { method: 'DELETE' });
});

openFolderBtn.addEventListener('click', async () => {
  await fetch('/api/open-folder', { method: 'POST' });
});

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        downloadDir: downloadDirInput.value.trim(),
        defaultFormat: defaultFormatInput.value,
        defaultQuality: defaultQualityInput.value,
        maxConcurrent: Number(maxConcurrentInput.value)
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Ayarlar kaydedilemedi.');
    toast('Ayarlar kaydedildi.');
  } catch (err) {
    toast(err.message);
  }
});

updateYtdlpBtn.addEventListener('click', async () => {
  updateYtdlpBtn.disabled = true;
  updateYtdlpBtn.textContent = 'Güncelleniyor...';
  try {
    const res = await fetch('/api/update-ytdlp', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Güncelleme başarısız.');
    toast('yt-dlp güncellendi!');
    fetchHealth();
  } catch (err) {
    toast(err.message);
  } finally {
    updateYtdlpBtn.disabled = false;
    updateYtdlpBtn.textContent = 'yt-dlp Güncelle';
  }
});

fetchHealth();
connectEvents();
