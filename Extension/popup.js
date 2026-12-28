import { STATES } from './lib.js';

const report = await chrome.runtime.sendMessage('state').catch(() => null);
const state = STATES[report?.state] ?? STATES.unreachable;
document.getElementById('title').textContent = report?.youtubeWarning
  ? 'Canal não identificado'
  : state.title;
document.getElementById('detail').textContent = report?.youtubeWarning
  ? 'O vídeo abriu, mas a trava por canal não está funcionando. Atualize a página ou confira o Guardião.'
  : state.detail;

const permissionButton = document.getElementById('youtube-permission');
const youtubeOrigins = ['https://youtube.com/*', 'https://www.youtube.com/*'];
const hasPermission = await chrome.permissions.contains({ origins: youtubeOrigins });
permissionButton.textContent = hasPermission
  ? 'Proteção por canal ativa'
  : 'Ativar proteção por canal do YouTube';
permissionButton.disabled = hasPermission;
permissionButton.addEventListener('click', async () => {
  const granted = await chrome.permissions.request({ origins: youtubeOrigins });
  if (granted) {
    permissionButton.textContent = 'Proteção por canal ativa';
    permissionButton.disabled = true;
  }
});
