(() => {
  const CHANNEL_ID = /^UC[a-zA-Z0-9_-]{22}$/;
  let lastContext = '';
  let observer;
  let refreshTimer;
  let lastRecommendationCheck = 0;

  function routeContext() {
    const url = new URL(location.href);
    let surface = null;
    if (url.pathname === '/' || url.pathname.startsWith('/shorts/') || url.pathname.startsWith('/feed/')) {
      surface = 'feed';
    } else if (url.pathname === '/watch') {
      surface = 'video';
    } else if (url.pathname === '/results') {
      surface = 'search';
    } else if (/^\/(?:@[^/]+|channel\/[^/]+)/.test(url.pathname)) {
      surface = 'channel';
    }

    const routeHandle = url.pathname.match(/^\/(@[^/]+)(?:\/|$)/)?.[1];
    const routeId = url.pathname.match(/^\/channel\/([^/]+)(?:\/|$)/)?.[1];
    const ownerLinks = document.querySelectorAll(
      'ytd-video-owner-renderer a[href], ytd-channel-name a[href], #owner a[href]',
    );
    let handle = routeHandle;
    for (const anchor of ownerLinks) {
      handle = new URL(anchor.href, location.origin).pathname.match(/^\/(@[^/]+)(?:\/|$)/)?.[1] ?? handle;
    }
    const metaId = document.querySelector('meta[itemprop="channelId"]')?.content;
    const channelId = [routeId, metaId].find((id) => id && CHANNEL_ID.test(id)) ?? null;
    return {
      channelId,
      handle: handle?.toLowerCase() ?? null,
      surface,
    };
  }

  async function reportContext() {
    const context = routeContext();
    const key = JSON.stringify(context);
    if (key !== lastContext) {
      lastContext = key;
      await chrome.runtime.sendMessage({ type: 'youtube-context', context }).catch(() => null);
    }
    refreshRecommendations();
  }

  async function refreshRecommendations() {
    if (routeContext().surface !== 'video') {
      document.body.classList.toggle('secondbrain-youtube-recommendations-locked', false);
      document.getElementById('secondbrain-youtube-lock-notice')?.remove();
      return;
    }
    if (Date.now() - lastRecommendationCheck < 1500) return;
    lastRecommendationCheck = Date.now();
    const response = await chrome.runtime
      .sendMessage({ type: 'youtube-recommendations' })
      .catch(() => null);
    const blocked = response?.blocked === true;
    document.body.classList.toggle('secondbrain-youtube-recommendations-locked', blocked);
    let notice = document.getElementById('secondbrain-youtube-lock-notice');
    if (blocked && !notice) {
      notice = document.createElement('p');
      notice.id = 'secondbrain-youtube-lock-notice';
      notice.setAttribute('role', 'status');
      notice.textContent = 'Recomendações do YouTube pausadas durante a trava das fontes.';
      Object.assign(notice.style, {
        position: 'fixed',
        top: '12px',
        right: '12px',
        zIndex: '2147483647',
        padding: '12px 16px',
        borderRadius: '8px',
        color: '#fff',
        background: '#382716',
        font: '14px system-ui, sans-serif',
      });
      document.body.append(notice);
    } else if (!blocked) {
      notice?.remove();
    }
    let style = document.getElementById('secondbrain-youtube-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'secondbrain-youtube-style';
      style.textContent = `
        body.secondbrain-youtube-recommendations-locked #related,
        body.secondbrain-youtube-recommendations-locked ytd-watch-next-secondary-results-renderer,
        body.secondbrain-youtube-recommendations-locked ytd-compact-autoplay-renderer,
        body.secondbrain-youtube-recommendations-locked ytd-endscreen {
          visibility: hidden !important;
          pointer-events: none !important;
        }
      `;
      document.documentElement.append(style);
    }
  }

  function scheduleReport() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => void reportContext(), 300);
  }

  reportContext();
  document.addEventListener('yt-navigate-finish', scheduleReport);
  window.addEventListener('popstate', scheduleReport);
  observer = new MutationObserver(scheduleReport);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setInterval(() => {
    if (routeContext().surface === 'video') void reportContext();
  }, 5000);
  setInterval(() => void refreshRecommendations(), 15_000);
})();
