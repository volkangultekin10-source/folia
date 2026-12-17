const API_BASE = 'http://127.0.0.1:47821';

const statusRow = document.getElementById('statusRow');
const statusLabel = document.getElementById('statusLabel');
const offlineBanner = document.getElementById('offlineBanner');
const tabTitleEl = document.getElementById('tabTitle');
const tabUrlEl = document.getElementById('tabUrl');
const qualitySelect = document.getElementById('qualitySelect');
const downloadMp4Btn = document.getElementById('downloadMp4Btn');
const downloadMp3Btn = document.getElementById('downloadMp3Btn');
const recentList = document.getElementById('recentList');
const openDashboardBtn = document.getElementById('openDashboardBtn');
const openFolderBtn = document.getElementById('openFolderBtn');

let currentTab = null;
let serverOnline = false;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function initTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab || null;
  if (!currentTab || !currentTab.url) {
    tabTitleEl.textContent = 'Sekme bulunamadı';
    tabUrlEl.textContent = '';
    return;
  }
  tabTitleEl.textContent = currentTab.title || currentTab.url;
  tabUrlEl.textContent = currentTab.url;

  const isWeb =
    currentTab.url.startsWith('http://') || currentTab.url.startsWith('https://');
  if (!isWeb) {
    downloadMp4Btn.disabled = true;
    downloadMp3Btn.disabled = true;
  }
}

async function initQuality() {
  const saved = await chrome.storage.local.get(['preferredQuality']);
  if (saved.preferredQuality) {
    qualitySelect.value = saved.preferredQuality;
  }
  qualitySelect.addEventListener('change', () => {
    chrome.storage.local.set({ preferredQuality: qualitySelect.value });
  });
}

async function refreshServerState() {
  try {
    const res = await fetch(`${API_BASE}/api/downloads`);
    if (!res.ok) throw new Error('offline');
    const data = await res.json();

    serverOnline = true;
    statusRow.classList.remove('offline');
    statusRow.classList.add('online');
    statusLabel.textContent = 'Sunucu bağlı';
    offlineBanner.classList.add('hidden');

    renderRecent(data.downloads || []);
  } catch (_) {
    serverOnline = false;
    statusRow.classList.remove('online');
    statusRow.classList.add('offline');
    statusLabel.textContent = 'Sunucu kapalı';
    offlineBanner.classList.remove('hidden');
  }
}

function renderRecent(list) {
  const top = list.slice(0, 6);
  if (top.length === 0) {
    recentList.innerHTML = '<div class="empty">Henüz indirme yok.</div>';
    return;
  }

  recentList.innerHTML = top
    .map((item) => {
      const pct = item.status === 'completed' ? 100 : item.percent || 0;
      const isRunning = item.status === 'downloading' || item.status === 'queued';
      const rightLabel =
        item.status === 'completed'
          ? item.format.toUpperCase()
          : item.speed
          ? `${pct}% • ${item.speed}`
          : `${pct}%`;

      return `
        <div class="item">
          <div class="item-top">
            <div class="item-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
            ${
              item.status === 'completed'
                ? `<button class="item-btn" data-action="open" data-id="${escapeHtml(item.id)}">Aç</button>`
                : isRunning
                ? `<button class="item-btn" data-action="cancel" data-id="${escapeHtml(item.id)}">İptal</button>`
                : ''
            }
          </div>
          <div class="bar">
            <div class="bar-fill ${escapeHtml(item.status)}" style="width: ${pct}%"></div>
          </div>
          <div class="item-sub">
            <span>${escapeHtml(item.stage || item.status)}</span>
            <span>${escapeHtml(rightLabel)}</span>
          </div>
        </div>
      `;
    })
    .join('');
}

async function startDownload(format, btn) {
  if (!currentTab || !currentTab.url) return;
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Başlatılıyor...';

  chrome.runtime.sendMessage(
    {
      type: 'START_DOWNLOAD',
      url: currentTab.url,
      title: currentTab.title,
      format,
      quality: qualitySelect.value,
      tabId: currentTab.id
    },
    (resp) => {
      btn.disabled = false;
      btn.textContent = resp && resp.ok ? 'Başladı ✓' : oldText;
      setTimeout(() => {
        btn.textContent = oldText;
      }, 1400);
      refreshServerState();
    }
  );
}

downloadMp4Btn.addEventListener('click', () => startDownload('mp4', downloadMp4Btn));
downloadMp3Btn.addEventListener('click', () => startDownload('mp3', downloadMp3Btn));

openDashboardBtn.addEventListener('click', async () => {
  try {
    const res = await fetch(`${API_BASE}/api/focus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tab: 'downloader' })
    });
    const data = await res.json();
    if (!data.focused) {
      chrome.tabs.create({ url: API_BASE });
    }
  } catch (_) {
    chrome.tabs.create({ url: API_BASE });
  }
});

openFolderBtn.addEventListener('click', () => {
  if (!serverOnline) return;
  fetch(`${API_BASE}/api/open-folder`, { method: 'POST' }).catch(() => {});
});

recentList.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  if (action === 'open') {
    await fetch(`${API_BASE}/api/downloads/${id}/open`, { method: 'POST' });
  } else if (action === 'cancel') {
    await fetch(`${API_BASE}/api/downloads/${id}`, { method: 'DELETE' });
    refreshServerState();
  }
});

initTab();
initQuality();
refreshServerState();
setInterval(refreshServerState, 1500);
