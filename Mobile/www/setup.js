// A tela antes do app: pede o endereço na primeira vez e, depois, só aparece se o servidor não responder.
const KEY = 'server';
const TIMEOUT_MS = 8000;
const $ = (id) => document.getElementById(id);

function show(part, message) {
  $('status').textContent = message;
  $('form').hidden = part !== 'form';
  $('offline').hidden = part !== 'offline';
}

async function open(origin) {
  show(null, 'Abrindo…');
  try {
    // `no-cors`: basta saber que respondeu
    await fetch(`${origin}/api/health`, { mode: 'no-cors', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    show('offline', 'O servidor não respondeu. O Tailscale está ligado e o computador de casa, aceso?');
    return;
  }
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
