import { browserOf, hostOf, latestOnly, originOf, send, STATES } from './lib.js';

async function currentTab() {
  const window = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  if (!window) return { host: null, focused: false };
  const [tab] = await chrome.tabs.query({ active: true, windowId: window.id });
  return { host: hostOf(tab?.url), focused: window.focused };
}

/** "Voltar para a tarefa": vai à aba do SecondBrain, ou abre uma. A aba do site continua onde estava. */
async function goHome(url) {
  const tabs = await chrome.tabs.query({});
  const home = tabs.find((tab) => originOf(tab.url) === originOf(url));
  if (!home) return chrome.tabs.create({ url });
  await chrome.tabs.update(home.id, { active: true });
  return chrome.windows.update(home.windowId, { focused: true });
}

const report = latestOnly(async () => {
  const { state, leave } = await send({
    browser: browserOf(navigator.userAgent),
    ...(await currentTab()),
  });
  await chrome.action.setBadgeText({ text: STATES[state].badge });
  await chrome.action.setTitle({ title: `Guardião: ${STATES[state].title}` });
  if (leave) await goHome(leave).catch(() => null);
  return state;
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
