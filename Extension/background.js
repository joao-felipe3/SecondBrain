import { goHome } from './home.js';
import { badgeOf, browserOf, hostOf, latestOnly, lockedInView, look, packBlock, send } from './lib.js';

async function currentTab() {
  const window = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  if (!window) return { tab: null, focused: false };
  const [tab] = await chrome.tabs.query({ active: true, windowId: window.id });
  return { tab: tab ?? null, focused: window.focused };
}

/** Põe a tela da intenção no lugar do site, se a aba ainda estiver nele. */
async function cover(tab, block) {
  const now = await chrome.tabs.get(tab.id);
  if (hostOf(now.url) !== hostOf(tab.url)) return;
  const page = chrome.runtime.getURL('blocked.html');
  await chrome.tabs.update(tab.id, { url: `${page}#${packBlock(block, now.url)}` });
}

/** Cobre também a fonte trancada que está à vista numa janela que não está em uso. */
async function coverInView(browser, inUseId) {
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal', 'popup'] });
  const locked = await lockedInView(windows, inUseId, (host) => look(browser, host));
  await Promise.all(locked.map(({ tab, block }) => cover(tab, block).catch(() => null)));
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
  const reply = await send({
    browser,
    host: hostOf(tab?.url),
    focused,
    canBlock: true,
  });
  const badge = badgeOf(reply);
  await chrome.action.setBadgeText({ text: badge.text });
  await chrome.action.setTitle({ title: `Guardião: ${badge.title}` });
  await wakeAt(reply.pass).catch(() => null);
  if (reply.leave) await goHome(reply.leave).catch(() => null);
  if (reply.block) await cover(tab, reply.block).catch(() => null);
  if (reply.state === 'watching') await coverInView(browser, focused ? tab?.id : null).catch(() => null);
  // uma vez só: a sessão pode ter começado agora, e o Guardião está conferindo
  if (reply.again && !asked) setTimeout(() => void report(), 1500);
  asked = reply.again && !asked;
  return reply.state;
});

chrome.action.setBadgeBackgroundColor({ color: '#8a5a1c' });
chrome.tabs.onActivated.addListener(() => void report());
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  if (tab.active && change.url) void report();
});
chrome.windows.onFocusChanged.addListener(() => void report());

// sinal de vida: é assim que o Guardião sabe que a extensão continua ativa
chrome.alarms.create('alive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => void report());
chrome.runtime.onInstalled.addListener(() => void report());
chrome.runtime.onStartup.addListener(() => void report());

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message !== 'state') return false;
  report().then(reply);
  return true;
});
