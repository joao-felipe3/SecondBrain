const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

async function refresh() {
  const notice = await invoke('notice');
  if (!notice) return;
  $('title').textContent = notice.title;
  $('message').textContent = notice.message;
  $('bar').max = notice.quotaMinutes;
  $('bar').value = notice.usedMinutes;
  $('used').textContent = `${notice.usedMinutes} de ${notice.quotaMinutes} min hoje`;
}

$('close').addEventListener('click', () => invoke('dismiss_notice'));
refresh();
setInterval(refresh, 1000);
