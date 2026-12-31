const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

const label = (id) => LABELS[id] ?? id;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const clock = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function duration(seconds) {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.round(seconds / 60)} min`;
}

function describe(s) {
  if (s.paused) {
    const until = s.pausedUntilMs ? ` Volto às ${clock(s.pausedUntilMs)}.` : '';
    return ['', 'Pausado neste computador', `Nenhuma janela está sendo observada.${until}`];
  }
  if (s.needsLogin) {
    return [
      'warn',
      s.hasCredential ? 'Preciso entrar de novo' : 'Preciso de uma credencial',
      'No SecondBrain, crie uma em Configurações, Vigília, e cole abaixo em Conexão. Até lá, os registros esperam aqui.',
    ];
  }
  if (!s.connected) {
    const why = s.error ?? 'conectando';
    const rest = s.activeInApp
      ? 'Continuo com a última configuração e envio depois.'
      : 'Nada é observado até conectar.';
    return ['warn', 'Sem o SecondBrain', `${why[0].toUpperCase()}${why.slice(1)}. ${rest}`];
  }
  if (!s.activeInApp) {
    return [
      '',
      'Desligado no SecondBrain',
      'Ative o monitoramento em Configurações, na parte de Vigília, para eu começar.',
    ];
  }
  if (s.softPhase) {
    const what = s.softPhase === 'break' ? 'a sua pausa' : 'o seu foco';
    return ['on', `Protegendo ${what}`, 'As fontes da lista ficam cobertas até a sessão acabar.'];
  }
  if (s.quietHours) {
    return [
      'on',
      'Em silêncio',
      'Fora do horário que você escolheu: conto o tempo, mas não pergunto nada.',
    ];
  }
  if (s.currentCategory) return ['on', 'De olho', `Agora: ${label(s.currentCategory)}.`];
  const listed = [
    s.sources && count(s.sources, 'app ou título', 'apps e títulos'),
    s.domains && count(s.domains, 'site', 'sites'),
    s.workLinks && count(s.workLinks, 'vínculo de tarefa', 'vínculos de tarefa'),
    s.documents && count(s.documents, 'documento', 'documentos'),
  ].filter(Boolean);
  if (!listed.length) return ['warn', 'De olho', 'Nenhuma fonte ligada. Cadastre na Torre de Vigília.'];
  return ['on', 'De olho', `${listed.join(' e ')} na lista, ${count(s.rules, 'regra', 'regras')}.`];
}

function warnExtension(s) {
  if (s.paused || !s.activeInApp || !s.domains) return '';
  if (s.bridgeError)
    return 'A porta usada pela extensão está ocupada, então não vejo sites. Reinicie o Guardião.';
  if (s.missingExtension) {
    return `O ${s.missingExtension} está sem a extensão do Guardião ativa, então não vejo os sites dele.`;
  }
  return '';
}

function renderUsage(usage) {
  $('today').hidden = !usage.length;
  $('usage').replaceChildren(
    ...usage.map(({ category, usedSeconds, quotaMinutes }) => {
      const row = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = label(category);
      const used = document.createElement('b');
      used.textContent = quotaMinutes
        ? `${Math.floor(usedSeconds / 60)} de ${quotaMinutes} min`
        : duration(usedSeconds);
      row.append(name);
      if (quotaMinutes) {
        const bar = document.createElement('progress');
        bar.max = quotaMinutes * 60;
        bar.value = usedSeconds;
        bar.setAttribute('aria-label', `Cota de ${label(category)}`);
        row.append(bar);
      }
      row.append(used);
      return row;
    }),
  );
}

const day = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

function renderContract(contract) {
  $('contract').hidden = !contract;
  if (!contract) return;
  const { active, startsAt, endsAt, categories } = contract;
  const what = categories.map(label).join(', ');
  $('contract-detail').textContent = active
    ? `Vale até ${day(endsAt)} às ${clock(endsAt)}: ${what}. Sair ou pausar por mais de 1 minuto fica registrado como quebra.`
    : `Começa em ${day(startsAt)} às ${clock(startsAt)}: ${what}.`;
  $('emergency').hidden = !active;
}

let current = null;

function render(s) {
  const [tone, headline, detail] = describe(s);
  $('dot').className = `dot ${tone}`;
  $('headline').textContent = headline;
  $('detail').textContent =
    detail + (s.pending ? ` ${count(s.pending, 'aviso espera', 'avisos esperam')} envio.` : '');
  const warning = warnExtension(s);
  $('extension').hidden = !warning;
  $('extension').textContent = warning;
  $('pause').textContent = s.paused ? 'Voltar a observar' : 'Pausar neste computador';
  $('pause-hour').hidden = s.paused;
  renderUsage(s.usage);
  renderContract(s.contract);
  $('empty').hidden = s.recent.length > 0;
  $('recent').replaceChildren(
    ...s.recent.map((visit) => {
      const row = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = clock(visit.atMs);
      const what = document.createElement('span');
      what.textContent = visit.app ? `${label(visit.category)} (${visit.app})` : label(visit.category);
      const long = document.createElement('b');
      long.textContent = duration(visit.seconds);
      row.append(time, what, long);
      return row;
    }),
  );
  if (!current) {
    $('url').value = s.backendUrl;
    $('user').value = s.userId;
    $('app-url').value = s.appUrl;
  }
  $('token-hint').textContent = s.hasCredential
    ? 'Já há uma guardada neste computador. Preencha só para trocar.'
    : 'Só é preciso se o servidor pedir senha para entrar.';
  if (s.needsLogin && !current?.needsLogin) $('connection').open = true;
  current = s;
}

const refresh = async () => render(await invoke('status'));

$('pause').addEventListener('click', async () => {
  await invoke('set_paused', { paused: !current?.paused });
  await refresh();
});

$('pause-hour').addEventListener('click', async () => {
  await invoke('set_paused', { paused: true, minutes: 60 });
  await refresh();
});

function describeCapture({ hasKey, pending, error, shortcutTaken }) {
  const lines = [
    hasKey
      ? 'Já há uma guardada neste computador. Preencha só para trocar.'
      : 'Sem a chave, o atalho fica desligado.',
  ];
  if (shortcutTaken) {
    lines.push('Outro programa já usa Ctrl+Alt+D. Use "Anotar na Descarga" no menu da bandeja.');
  }
  if (pending) lines.push(`${count(pending, 'texto espera', 'textos esperam')} envio. ${error ?? ''}`);
  return lines.join(' ').trim();
}

const refreshCapture = async () =>
  ($('capture-hint').textContent = describeCapture(await invoke('capture_status')));

$('capture-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await invoke('set_capture_key', { key: $('capture-key').value });
    $('capture-key').value = '';
    $('capture-message').textContent = 'Salva.';
    await refreshCapture();
  } catch (error) {
    $('capture-message').textContent = String(error);
  }
});

const refreshAutostart = async () => ($('autostart').checked = await invoke('autostart'));

$('autostart').addEventListener('change', async (event) => {
  $('autostart-error').hidden = true;
  try {
    await invoke('set_autostart', { on: event.target.checked });
  } catch (error) {
    $('autostart-error').textContent = String(error);
    $('autostart-error').hidden = false;
  }
  await refreshAutostart();
});

$('emergency').addEventListener('submit', async (event) => {
  event.preventDefault();
  await invoke('emergency', { reason: $('reason').value });
  $('reason').value = '';
  await refresh();
});

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await invoke('set_connection', {
      url: $('url').value,
      user: $('user').value,
      appUrl: $('app-url').value,
      token: $('token').value,
    });
    $('token').value = '';
    $('message').textContent = 'Salvo.';
    await refresh();
  } catch (error) {
    $('message').textContent = String(error);
  }
});

refresh();
refreshAutostart();
refreshCapture();
// pode ter mudado no Gerenciador de Tarefas
window.addEventListener('focus', refreshAutostart);
setInterval(() => {
  if (document.hidden) return;
  refresh();
  refreshCapture();
}, 2000);

const COMPANION = ['companion', 'companion-focus', 'companion-moods'];

async function showCompanion() {
  const s = await invoke('status');
  $('companion').checked = s.companion;
  $('companion-focus').checked = s.companionFocusOnly;
  $('companion-moods').checked = s.companionMoods;
  $('companion-focus').disabled = $('companion-moods').disabled = !s.companion;
}

COMPANION.forEach((id) =>
  $(id).addEventListener('change', async () => {
    await invoke('set_companion', {
      on: $('companion').checked,
      focusOnly: $('companion-focus').checked,
      moods: $('companion-moods').checked,
    });
    await showCompanion();
  }),
);
showCompanion();
