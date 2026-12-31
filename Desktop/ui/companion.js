const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

/** O tamanho de um quadro nas folhas de `companion/`. */
const CELL = { width: 106, height: 89 };
const CLIPS = {
  breathe: { frames: 16, fps: 7 },
  look: { frames: 16, fps: 9 },
  glasses: { frames: 16, fps: 9 },
  drink: { frames: 16, fps: 9 },
  stretch: { frames: 16, fps: 9 },
  read: { frames: 16, fps: 6 },
  open: { frames: 5, fps: 8 },
  shake: { frames: 16, fps: 10 },
  cheer: { frames: 16, fps: 10 },
  strike: { frames: 16, fps: 12 },
  sad: { frames: 16, fps: 8 },
  angry: { frames: 16, fps: 10 },
};
const GESTURES = ['look', 'glasses', 'stretch', 'drink'];
/** De quanto em quanto tempo, parado, ele faz um gesto. */
const gestureIn = () => 20_000 + Math.random() * 20_000;

const sheets = Object.fromEntries(
  Object.keys(CLIPS).map((name) => {
    const image = new Image();
    image.src = `companion/${name}.png`;
    return [name, image];
  }),
);

const canvas = $('hero');
const context = canvas.getContext('2d');

/** Cada ponto da arte ocupa um número inteiro de pixels da tela, senão ela borra. */
function resize() {
  const scale = Math.max(1, Math.round(devicePixelRatio * 1.4));
  canvas.width = CELL.width * scale;
  canvas.height = CELL.height * scale;
  canvas.style.width = `${canvas.width / devicePixelRatio}px`;
  canvas.style.height = `${canvas.height / devicePixelRatio}px`;
  context.imageSmoothingEnabled = false;
}

function draw(name, frame) {
  const image = sheets[name];
  if (!image.complete) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    frame * CELL.width,
    0,
    CELL.width,
    CELL.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}

let playing = { name: 'breathe', frame: 0, back: false };
let next = [];
let reading = false;
let gestureAt = Date.now() + gestureIn();
let view = { phase: null, endsAt: 0, act: null, seq: null };

function play(name, back = false) {
  playing = { name, frame: back ? CLIPS[name].frames - 1 : 0, back };
}

/** O que vem quando o clipe acaba: a fila, o livro aberto ou fechado conforme o foco, ou a respiração. */
function follow() {
  if (next.length) return play(next.shift());
  const focusing = view.phase === 'focus';
  if (focusing !== reading) {
    reading = focusing;
    return play('open', !focusing);
  }
  if (reading) return play('read');
  if (Date.now() >= gestureAt) {
    gestureAt = Date.now() + gestureIn();
    return play(GESTURES[Math.floor(Math.random() * GESTURES.length)]);
  }
  play('breathe');
}

function tick() {
  const { name, frame, back } = playing;
  draw(name, frame);
  const step = back ? -1 : 1;
  playing.frame += step;
  const over = playing.frame < 0 || playing.frame >= CLIPS[name].frames;
  if (over) follow();
  setTimeout(tick, 1000 / CLIPS[name].fps);
}

const two = (n) => String(n).padStart(2, '0');

function showTime() {
  const left = view.phase ? Math.max(0, Math.ceil((view.endsAt - Date.now()) / 1000)) : 0;
  $('time').hidden = !left;
  if (!left) return;
  const time = `${two(Math.floor(left / 60))}:${two(left % 60)}`;
  $('time').textContent = view.phase === 'break' ? `pausa ${time}` : time;
}

async function refresh() {
  const fresh = await invoke('companion_view');
  // ao abrir, a reação que já passou não toca; o fim de um foco, sim: a janela pode ter aberto por ele
  const isNew = view.seq === null ? fresh.act === 'cheer' : fresh.seq !== view.seq;
  view = fresh;
  if (isNew && fresh.act) {
    next = [];
    // a comemoração já começa de pé, sem o livro: não há o que fechar depois
    if (fresh.act === 'cheer') reading = false;
    play(fresh.act);
  }
  showTime();
  // vira para dentro da tela, para o golpe ir na direção das janelas
  const middle = window.screenX + window.innerWidth / 2;
  canvas.classList.toggle('turned', middle > (screen.availLeft ?? 0) + screen.availWidth / 2);
}

document.addEventListener('mousedown', (event) => {
  if (event.button === 0) invoke('drag_companion');
});
document.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('resize', resize);

resize();
tick();
refresh();
setInterval(refresh, 500);
