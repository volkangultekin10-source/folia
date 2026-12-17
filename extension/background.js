const API_BASE = 'http://127.0.0.1:47821';
const ALARM_NAME = 'folia-poll';

const trackedDownloads = new Map(); // id -> { title, format, tabId }
let pollTimer = null;

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'folia-root',
      title: 'Folia',
      contexts: ['page', 'link', 'video', 'audio', 'image']
    });
    chrome.contextMenus.create({
      id: 'folia-photo-orig',
      parentId: 'folia-root',
      title: 'Folia ile Fotoğrafı İndir (Orijinal)',
      contexts: ['image']
    });
    chrome.contextMenus.create({
      id: 'folia-photo-jpg',
      parentId: 'folia-root',
      title: 'Folia ile Fotoğrafı İndir (JPG)',
      contexts: ['image']
    });
    chrome.contextMenus.create({
      id: 'folia-photo-png',
      parentId: 'folia-root',
      title: 'Folia ile Fotoğrafı İndir (PNG)',
      contexts: ['image']
    });
    chrome.contextMenus.create({
      id: 'folia-photo-sep',
      parentId: 'folia-root',
      type: 'separator',
      contexts: ['image']
    });
    chrome.contextMenus.create({
      id: 'folia-mp4-best',
      parentId: 'folia-root',
      title: 'Folia ile Videoyu İndir (En iyi MP4)',
      contexts: ['page', 'link', 'video', 'audio']
    });
    chrome.contextMenus.create({
      id: 'folia-mp4-1080',
      parentId: 'folia-root',
      title: 'Folia ile Videoyu İndir (1080p MP4)',
      contexts: ['page', 'link', 'video', 'audio']
    });
    chrome.contextMenus.create({
      id: 'folia-mp4-720',
      parentId: 'folia-root',
      title: 'Folia ile Videoyu İndir (720p MP4)',
      contexts: ['page', 'link', 'video', 'audio']
    });
    chrome.contextMenus.create({
      id: 'folia-mp3',
      parentId: 'folia-root',
      title: 'Folia ile Sesi İndir (MP3)',
      contexts: ['page', 'link', 'video', 'audio']
    });
    chrome.contextMenus.create({
      id: 'folia-sep',
      parentId: 'folia-root',
      type: 'separator',
      contexts: ['page', 'link', 'video', 'audio']
    });
    chrome.contextMenus.create({
      id: 'folia-open-app',
      parentId: 'folia-root',
      title: 'Folia uygulamasını aç',
      contexts: ['page', 'link', 'video', 'audio']
    });
  });
}

chrome.runtime.onInstalled.addListener(setupContextMenus);
chrome.runtime.onStartup.addListener(setupContextMenus);

function notifyUser(id, title, message) {
  chrome.notifications.create(id, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message,
    priority: 1
  });
}

function sendTabToast(tabId, message, type = 'info') {
  if (!tabId) return;
  chrome.tabs.sendMessage(tabId, { type: 'SHOW_TOAST', message, variant: type }).catch(() => {});
}

async function getSavedQuality() {
  try {
    const res = await chrome.storage.local.get(['preferredQuality']);
    return res.preferredQuality || 'best';
  } catch (_) {
    return 'best';
  }
}

function updateBadge(activeCount, percentText = null) {
  if (activeCount > 0) {
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
    chrome.action.setBadgeText({ text: percentText || String(activeCount) });
  } else {
    chrome.action.setBadgeText({ text: '' });
  }
}

async function pollOnce() {
  try {
    const res = await fetch(`${API_BASE}/api/downloads`);
    if (!res.ok) throw new Error('offline');
    const data = await res.json();
    const list = data.downloads || [];

    const active = list.filter((d) => d.status === 'downloading' || d.status === 'queued');
    if (active.length === 1 && active[0].percent > 0) {
      updateBadge(1, `${Math.round(active[0].percent)}%`);
    } else {
      updateBadge(active.length);
    }

    for (const [id, meta] of [...trackedDownloads.entries()]) {
      const current = list.find((d) => d.id === id);
      if (!current) {
        trackedDownloads.delete(id);
        continue;
      }
      if (current.status === 'completed') {
        trackedDownloads.delete(id);
        const name = current.title || meta.title || 'Video';
        notifyUser(
          `done:${id}`,
          'Folia · İndirme Tamamlandı',
          `${name} (${current.format.toUpperCase()}) indirildi. Klasörü açmak için tıklayın.`
        );
        sendTabToast(meta.tabId, `İndirildi: ${name}`, 'success');
      } else if (current.status === 'error') {
        trackedDownloads.delete(id);
        notifyUser(
          `err:${id}`,
          'Folia · İndirme Hatası',
          current.error || 'Video indirilemedi.'
        );
        sendTabToast(meta.tabId, `Hata: ${current.error || 'İndirilemedi'}`, 'error');
      } else if (current.status === 'cancelled') {
        trackedDownloads.delete(id);
      }
    }

    if (active.length === 0 && trackedDownloads.size === 0) {
      stopPolling();
    }
  } catch (_) {
    stopPolling();
  }
}

function startPolling() {
  if (!pollTimer) {
    pollTimer = setInterval(pollOnce, 2000);
  }
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  chrome.alarms.clear(ALARM_NAME);
  updateBadge(0);
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    pollOnce();
  }
});

async function focusDesktopApp() {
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
    notifyUser('offline', 'Folia Kapalı', 'Lütfen Folia masaüstü uygulamasını açın.');
  }
}

async function triggerDownload({ url, pageUrl, title, format = 'mp4', quality, kind, tabId }) {
  if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
    notifyUser(
      `invalid-${Date.now()}`,
      'Folia',
      'Bu sayfada indirilebilir geçerli bir web adresi bulunamadı.'
    );
    return { ok: false, error: 'Geçersiz sayfa adresi.' };
  }

  const chosenQuality = quality || (await getSavedQuality());

  try {
    const res = await fetch(`${API_BASE}/api/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        pageUrl,
        title,
        format,
        quality: chosenQuality,
        kind
      })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'İndirme başlatılamadı.');
    }

    const dl = data.download;
    trackedDownloads.set(dl.id, { title: dl.title, format: dl.format, tabId });
    updateBadge(1, '...');
    startPolling();

    const label =
      kind === 'photo'
        ? 'Fotoğraf'
        : format === 'mp3'
        ? 'MP3 Ses'
        : 'MP4 Video';
    notifyUser(`start:${dl.id}`, `Folia · İndirme Başladı (${label})`, dl.title || url);
    sendTabToast(tabId, `İndirme başladı (${label}): ${dl.title || ''}`, 'info');

    return { ok: true, download: dl };
  } catch (err) {
    const isOffline =
      err.message.includes('Failed to fetch') || err.name === 'TypeError';
    const msg = isOffline
      ? 'Folia uygulaması kapalı. Lütfen Folia’yı açın.'
      : err.message;
    notifyUser(`fail-${Date.now()}`, 'Folia · Bağlantı Hatası', msg);
    sendTabToast(tabId, msg, 'error');
    return { ok: false, error: msg };
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'folia-open-app') {
    await focusDesktopApp();
    return;
  }

  if (String(info.menuItemId || '').startsWith('folia-photo-')) {
    const imgUrl = info.srcUrl || info.linkUrl || info.pageUrl || (tab && tab.url);
    if (!imgUrl) return;
    let photoFmt = 'photo';
    if (info.menuItemId === 'folia-photo-jpg') photoFmt = 'jpg';
    else if (info.menuItemId === 'folia-photo-png') photoFmt = 'png';

    await triggerDownload({
      url: imgUrl,
      pageUrl: info.pageUrl || (tab && tab.url) || '',
      title: tab ? tab.title : '',
      format: photoFmt,
      kind: 'photo',
      tabId: tab ? tab.id : undefined
    });
    return;
  }

  const targetUrl = info.linkUrl || info.pageUrl || (tab && tab.url);
  if (!targetUrl) return;

  let format = 'mp4';
  let quality = 'best';
  if (info.menuItemId === 'folia-mp3') {
    format = 'mp3';
  } else if (info.menuItemId === 'folia-mp4-1080') {
    quality = '1080';
  } else if (info.menuItemId === 'folia-mp4-720') {
    quality = '720';
  }

  await triggerDownload({
    url: targetUrl,
    title: info.linkUrl ? '' : tab ? tab.title : '',
    format,
    quality,
    tabId: tab ? tab.id : undefined
  });
});

chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId.startsWith('done:')) {
    const id = notificationId.slice('done:'.length);
    fetch(`${API_BASE}/api/downloads/${id}/open`, { method: 'POST' }).catch(() => {});
  } else if (notificationId.startsWith('start:')) {
    await focusDesktopApp();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'START_DOWNLOAD') {
    const tabId = msg.tabId || (sender.tab ? sender.tab.id : undefined);
    triggerDownload({
      url: msg.url,
      title: msg.title,
      format: msg.format,
      quality: msg.quality,
      tabId
    }).then(sendResponse);
    return true;
  }
});
