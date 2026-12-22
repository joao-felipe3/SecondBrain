const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

const LABELS = {
  social: 'Redes sociais',
  'short-video': 'Vídeo curto',
  games: 'Jogos',
  news: 'Notícias',
  shopping: 'Compras',
};
const label = (id) => LABELS[id] ?? id;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function duration(seconds) {
  if (seconds < 60) return `${seconds} s`;
  return `${Math.round(seconds / 60)} min`;
}

function describe(s) {
  if (s.paused) return ['', 'Pausado neste computador', 'Nenhuma janela está sendo observada.'];
  if (!s.connected) {
    const why = s.error ?? 'conectando';
    const rest = s.activeInApp
      ? 'Continuo com a última configuração e envio depois.'
      : 'Nada é observado até conectar.';
    return ['warn', 'Sem o SecondBrain', `${why[0].toUpperCase()}${why.slice(1)}. ${rest}`];
  }
  if (!s.activeInApp) {
    return ['', 'Desligado no SecondBrain', 'Ligue o monitoramento na Torre de Vigia para eu começar.'];
  }
  if (s.currentCategory) return ['on', 'De olho', `Agora: ${label(s.currentCategory)}.`];
  const listed = [
    s.sources && count(s.sources, 'app ou título', 'apps e títulos'),
    s.domains && count(s.domains, 'site', 'sites'),
  ].filter(Boolean);
  if (!listed.length) return ['warn', 'De olho', 'Nenhuma fonte ligada. Cadastre na Torre de Vigia.'];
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
  $('empty').hidden = s.recent.length > 0;
  $('recent').replaceChildren(
    ...s.recent.map((visit) => {
      const row = document.createElement('li');
      const time = document.createElement('time');
      time.textContent = new Date(visit.atMs).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });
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
  }
  current = s;
}

const refresh = async () => render(await invoke('status'));

$('pause').addEventListener('click', async () => {
  await invoke('set_paused', { paused: !current?.paused });
  await refresh();
});

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await invoke('set_connection', { url: $('url').value, user: $('user').value });
    $('message').textContent = 'Salvo.';
    await refresh();
  } catch (error) {
    $('message').textContent = String(error);
  }
});

refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 2000);
