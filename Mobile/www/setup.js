// A tela antes do app: pede o endereço na primeira vez e, depois, só aparece se o servidor não responder.
const KEY = 'server';
const TIMEOUT_MS = 8000;
const $ = (id) => document.getElementById(id);

function show(part, message) {
  $('status').textContent = message;
  $('form').hidden = part !== 'form';
  $('offline').hidden = part !== 'offline';
}

/**
 * O servidor responde? Quem pergunta é a parte nativa do app: a página não pode, porque o servidor só deixa o próprio
 * site ler o que ele manda (`Cross-Origin-Resource-Policy`), e a proteção fica.
 */
async function answers(origin) {
  const http = window.Capacitor?.Plugins?.CapacitorHttp;
  if (!http) return true; // sem como perguntar, tenta abrir
  try {
    const { status } = await http.get({
      url: `${origin}/api/health`,
      connectTimeout: TIMEOUT_MS,
      readTimeout: TIMEOUT_MS,
    });
    return status < 500;
  } catch {
    return false;
  }
}

async function open(origin) {
  show(null, 'Abrindo…');
  if (!(await answers(origin))) {
    show('offline', 'O servidor não respondeu. O Tailscale está ligado e o computador de casa, aceso?');
    return;
  }
  // o app só abre o endereço liberado; um endereço novo faz a tela recarregar
  const server = window.Capacitor?.Plugins?.ServerAddress;
  if (server && (await server.allow({ host: new URL(origin).hostname })).restarting) return;
  // aviso tocado com o app fechado: abre direto na tela do assunto
  const notices = window.Capacitor?.Plugins?.Notices;
  const path = notices ? (await notices.takeTapped()).url : null;
  if (path) return window.location.replace(origin + path);
  // `replace`: o botão voltar não traz esta tela de novo
  window.location.replace(origin);
}

function ask() {
  $('address').value = localStorage.getItem(KEY) ?? '';
  show('form', 'Na primeira vez, diga onde está o seu app.');
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const origin = serverOrigin($('address').value);
  if (!origin) {
    $('status').textContent = 'Use o endereço https que termina em .ts.net.';
    return;
  }
  localStorage.setItem(KEY, origin);
  void open(origin);
});
$('retry').addEventListener('click', () => open(localStorage.getItem(KEY)));
$('change').addEventListener('click', ask);

const saved = serverOrigin(localStorage.getItem(KEY));
if (saved) void open(saved);
else ask();
