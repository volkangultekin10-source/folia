(function () {
  const CONTAINER_ID = 'hizli-indir-yt-group';
  const TOAST_HOST_ID = 'hizli-indir-toast-host';

  function ensureToastHost() {
    let host = document.getElementById(TOAST_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = TOAST_HOST_ID;
      document.body.appendChild(host);
    }
    return host;
  }

  function showToast(message, variant = 'info') {
    const host = ensureToastHost();
    const el = document.createElement('div');
    el.className = `hizli-indir-toast hizli-indir-toast--${variant}`;
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => {
      el.classList.add('hizli-indir-toast--hide');
      setTimeout(() => el.remove(), 250);
    }, 3600);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'SHOW_TOAST') {
      showToast(msg.message, msg.variant || 'info');
    }
  });

  function sendDownload(format, btnEl) {
    const originalText = btnEl.dataset.label || btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = 'Gönderiliyor...';

    chrome.runtime.sendMessage(
      {
        type: 'START_DOWNLOAD',
        url: window.location.href,
        title: document.title,
        format
      },
      (resp) => {
        btnEl.disabled = false;
        if (resp && resp.ok) {
          btnEl.textContent = 'Başladı ✓';
          setTimeout(() => {
            btnEl.textContent = originalText;
          }, 1800);
        } else {
          btnEl.textContent = originalText;
        }
      }
    );
  }

  function buildButtonGroup(compact = false) {
    const wrap = document.createElement('div');
    wrap.id = CONTAINER_ID;
    wrap.className = compact ? 'hi-yt-group hi-yt-group--floating' : 'hi-yt-group';

    const mp4Btn = document.createElement('button');
    mp4Btn.type = 'button';
    mp4Btn.className = 'hi-yt-btn hi-yt-btn--primary';
    mp4Btn.dataset.label = 'İndir';
    mp4Btn.textContent = 'İndir';
    mp4Btn.title = 'Folia: Video İndir (MP4)';
    mp4Btn.addEventListener('click', (e) => {
      e.stopPropagation();
      sendDownload('mp4', mp4Btn);
    });

    const mp3Btn = document.createElement('button');
    mp3Btn.type = 'button';
    mp3Btn.className = 'hi-yt-btn hi-yt-btn--mp3';
    mp3Btn.dataset.label = 'MP3';
    mp3Btn.textContent = 'MP3';
    mp3Btn.title = 'Folia: Sadece Ses (MP3)';
    mp3Btn.addEventListener('click', (e) => {
      e.stopPropagation();
      sendDownload('mp3', mp3Btn);
    });

    wrap.appendChild(mp4Btn);
    wrap.appendChild(mp3Btn);
    return wrap;
  }

  function removeButton() {
    const existing = document.getElementById(CONTAINER_ID);
    if (existing) existing.remove();
  }

  function injectButton() {
    const path = window.location.pathname;
    const isWatch = path === '/watch';
    const isShorts = path.startsWith('/shorts/');

    if (!isWatch && !isShorts) {
      removeButton();
      return;
    }

    if (isWatch) {
      const target =
        document.querySelector('#above-the-fold #actions-inner #top-level-buttons-computed') ||
        document.querySelector('ytd-watch-metadata #top-level-buttons-computed') ||
        document.querySelector('#top-level-buttons-computed');

      if (target) {
        const existing = document.getElementById(CONTAINER_ID);
        if (existing && target.contains(existing)) return;
        removeButton();
        target.prepend(buildButtonGroup(false));
        return;
      }
    }

    if (isShorts) {
      const existing = document.getElementById(CONTAINER_ID);
      if (existing && existing.classList.contains('hi-yt-group--floating')) return;
      removeButton();
      document.body.appendChild(buildButtonGroup(true));
    }
  }

  let debounceTimer = null;
  function scheduleInject() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(injectButton, 300);
  }

  window.addEventListener('yt-navigate-finish', scheduleInject);
  window.addEventListener('popstate', scheduleInject);

  const observer = new MutationObserver(scheduleInject);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  scheduleInject();
})();
