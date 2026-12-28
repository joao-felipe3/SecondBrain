import { goHome } from './home.js';
import { badgeOf, browserOf, hostOf, latestOnly, lockedInView, look, packBlock, send } from './lib.js';

async function currentTab() {
  const window = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  if (!window) return { tab: null, focused: false };
  const [tab] = await chrome.tabs.query({ active: true, windowId: window.id });
  return { tab: tab ?? null, focused: window.focused };
}

const YOUTUBE_ORIGINS = ['https://youtube.com/*', 'https://www.youtube.com/*'];
const YOUTUBE_SCRIPT = 'youtube-context';
const youtubeTabs = new Map();
let youtubeSyncQueue = Promise.resolve();

function pageSurface(url) {
  try {
    const page = new URL(url);
    if (page.hostname !== 'youtube.com' && page.hostname !== 'www.youtube.com') return null;
    if (page.pathname === '/' || page.pathname.startsWith('/shorts/') || page.pathname.startsWith('/feed/')) {
      return 'feed';
    }
    if (page.pathname === '/watch') return 'video';
    if (page.pathname === '/results') return 'search';
    if (/^\/(?:@[^/]+|channel\/[^/]+)/.test(page.pathname)) return 'channel';
    return null;
  } catch {
    return null;
  }
}

function syncYoutubeScript() {
  const synchronize = async () => {
    const granted = await chrome.permissions.contains({ origins: YOUTUBE_ORIGINS });
    const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [YOUTUBE_SCRIPT] });
    const matchesExpected =
      registered.length === 1 &&
      YOUTUBE_ORIGINS.every((origin) => registered[0].matches.includes(origin));
    if (granted && !matchesExpected) {
      if (registered.length) {
        await chrome.scripting.unregisterContentScripts({ ids: [YOUTUBE_SCRIPT] });
      }
      await chrome.scripting.registerContentScripts([
        {
          id: YOUTUBE_SCRIPT,
          matches: YOUTUBE_ORIGINS,
          js: ['youtube-content.js'],
          runAt: 'document_idle',
          persistAcrossSessions: true,
        },
      ]);
      const tabs = await chrome.tabs.query({ url: YOUTUBE_ORIGINS });
      await Promise.all(
        tabs
          .filter((tab) => tab.id !== undefined)
          .map((tab) =>
            chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['youtube-content.js'] }),
          ),
      );
    } else if (!granted) {
      if (registered.length) {
        await chrome.scripting.unregisterContentScripts({ ids: [YOUTUBE_SCRIPT] });
      }
      youtubeTabs.clear();
    }
  };
  youtubeSyncQueue = youtubeSyncQueue.then(synchronize, synchronize);
  return youtubeSyncQueue;
}

/** Põe a tela da intenção no lugar do site, se a aba ainda estiver nele. */
async function cover(tab, block, context = {}) {
  const now = await chrome.tabs.get(tab.id);
  if (hostOf(now.url) !== hostOf(tab.url)) return;
  const page = chrome.runtime.getURL('blocked.html');
  const youtubeContext = {
    channelId: context.channelId ?? block.youtubeChannelId,
    handle: context.handle ?? block.youtubeHandle,
    surface: context.surface ?? block.youtubeSurface ?? pageSurface(now.url),
  };
  await chrome.tabs.update(tab.id, { url: `${page}#${packBlock(block, now.url, youtubeContext)}` });
}

/** Cobre também a fonte trancada que está à vista numa janela que não está em uso. */
async function coverInView(browser, inUseId) {
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal', 'popup'] });
  const locked = await lockedInView(windows, inUseId, (host, tabId) =>
    look(browser, host, fetch, youtubeTabs.get(tabId) ?? {}),
  );
  await Promise.all(
    locked.map(({ tab, block }) => cover(tab, block, youtubeTabs.get(tab.id) ?? {}).catch(() => null)),
  );
}

/** No fim do passe, confere na hora: a fonte volta a se cobrir com a aba onde estava. */
async function wakeAt(pass) {
  if (!pass) return;
  const when = pass.until + 500;
  const set = await chrome.alarms.get('pass-end');
  // recriar o mesmo alarme perto da hora o empurraria para depois
  if (set?.scheduledTime !== when) await chrome.alarms.create('pass-end', { when });
}

let asked = false;

const report = latestOnly(async () => {
  const { tab, focused } = await currentTab();
  const browser = browserOf(navigator.userAgent);
  const context = tab ? youtubeTabs.get(tab.id) ?? {} : {};
  const reply = await send({
    browser,
    host: hostOf(tab?.url),
    youtubeChannelId: context.channelId,
    youtubeHandle: context.handle,
    youtubeSurface: context.surface ?? pageSurface(tab?.url),
    focused,
    canBlock: true,
  });
  const badge = badgeOf(reply);
  await chrome.action.setBadgeText({ text: badge.text });
  await chrome.action.setTitle({ title: `Guardião: ${badge.title}` });
  await wakeAt(reply.pass).catch(() => null);
  if (reply.leave) await goHome(reply.leave).catch(() => null);
  if (reply.block) await cover(tab, reply.block, context).catch(() => null);
  if (reply.state === 'watching') await coverInView(browser, focused ? tab?.id : null).catch(() => null);
  // uma vez só: a sessão pode ter começado agora, e o Guardião está conferindo
  if (reply.again && !asked) setTimeout(() => void report(), 1500);
  asked = reply.again && !asked;
  return { state: reply.state, youtubeWarning: reply.youtubeWarning };
});

chrome.action.setBadgeBackgroundColor({ color: '#8a5a1c' });
chrome.tabs.onActivated.addListener(() => void report());
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (change.url) youtubeTabs.delete(tab.id);
  if (tab.active && change.url) void report();
});
chrome.tabs.onRemoved.addListener((tabId) => youtubeTabs.delete(tabId));
chrome.windows.onFocusChanged.addListener(() => void report());

// sinal de vida: é assim que o Guardião sabe que a extensão continua ativa
chrome.alarms.create('alive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => void report());
chrome.runtime.onInstalled.addListener(() => void report());
chrome.runtime.onStartup.addListener(() => void report());
chrome.runtime.onInstalled.addListener(() => void syncYoutubeScript());
chrome.permissions.onAdded.addListener(() => void syncYoutubeScript());
chrome.permissions.onRemoved.addListener(() => void syncYoutubeScript());

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message === 'state') {
    report().then(reply);
    return true;
  }
  if (message?.type === 'youtube-context' && Number.isInteger(_sender.tab?.id)) {
    youtubeTabs.set(_sender.tab.id, message.context ?? {});
    report().then(reply);
    return true;
  }
  if (message?.type === 'youtube-recommendations' && Number.isInteger(_sender.tab?.id)) {
    look(browserOf(navigator.userAgent), 'youtube.com', fetch, { surface: 'feed' }).then((block) =>
      reply({ blocked: block?.phase === 'lock' }),
    );
    return true;
  }
  return false;
});

void syncYoutubeScript();
