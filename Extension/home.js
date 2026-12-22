import { originOf } from './lib.js';

/** "Voltar para a tarefa": vai à aba do SecondBrain, ou abre uma. A aba do site continua onde estava. */
export async function goHome(url) {
  const tabs = await chrome.tabs.query({});
  const home = tabs.find((tab) => originOf(tab.url) === originOf(url));
  if (!home) return chrome.tabs.create({ url });
  await chrome.tabs.update(home.id, { active: true });
  return chrome.windows.update(home.windowId, { focused: true });
}
