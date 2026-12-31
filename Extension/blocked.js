import { goHome } from './home.js';
import {
  browserOf,
  choose,
  emergency,
  hostOf,
  isHardBlock,
  look,
  startPass,
  unpackBlock,
} from './lib.js';

const $ = (id) => document.getElementById(id);
const button = (choice) => document.querySelector(`[data-choice="${choice}"]`);
/** Com a página à vista, de quanto em quanto tempo ela pergunta se o bloqueio já acabou ou se um passe abriu. */
const LOOK_EVERY = 10_000;

const block = unpackBlock(location.hash);
const inLock = block?.phase === 'lock';
const isHard = isHardBlock(block);
/** Um passe começou, o contrato terminou ou a emergência foi apertada em outro lugar. */
let isOpen = false;
let shownOffer = '';

const COVERED = {
  focus: 'durante o foco. Sua missão agora:',
  break: 'na pausa. Que tal:',
  contract: 'pelo seu contrato de foco (bloqueio duro). O combinado:',
  protected: 'agora. O combinado:',
  lock: 'até você encerrar o dia, ou até usar um passe. Agora:',
  'escalation-soft': 'por reincidência hoje (bloqueio suave). Sua intenção era:',
  'escalation-hard': 'por reincidência hoje (bloqueio duro). Sua intenção era:',
};
const OVER = {
  focus: 'A sessão de foco acabou.',
  break: 'A pausa acabou.',
  contract: 'O contrato de foco acabou.',
  protected: 'O horário reservado acabou.',
  lock: 'A fonte está aberta agora.',
  'escalation-soft': 'O bloqueio suave de hoje acabou.',
  'escalation-hard': 'A escalada de hoje foi liberada.',
};
const HELD = {
  focus: 'Os passes esperam a sessão de foco acabar.',
  contract: 'Os passes esperam o contrato de foco acabar.',
};

const isOver = () => !block || isOpen || Date.now() >= block.endsAt;

function passButton(text, pass) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.addEventListener('click', () => void onPass(pass));
  return element;
}

/** Na trava não há "deixar passar": as saídas são um passe, a Taverna e a emergência. */
function renderLock() {
  const { passes = [], freeRewardId = null, heldBy = null } = block.offer ?? {};
  button('pass').hidden = button('snooze').hidden = !isOver();
  $('tavern').hidden = $('reason').hidden = isOver();
  $('passes').hidden = isOver() || Boolean(heldBy);
  $('held').hidden = isOver() || !heldBy;
  $('held').textContent = HELD[heldBy] ?? '';
  $('emergency').textContent = 'Emergência: abrir as fontes até o fim do dia';
  // refazer os botões à toa tiraria o foco de quem usa o teclado
  const offered = JSON.stringify([passes, freeRewardId]);
  if (offered === shownOffer) return;
  shownOffer = offered;
  const buttons = passes.map(({ id, name, minutes }) =>
    passButton(`Usar passe: ${name}, ${minutes} min`, { passId: id }),
  );
  if (freeRewardId) buttons.push(passButton('Abrir 10 min grátis', { rewardId: freeRewardId }));
  $('passes').replaceChildren(...buttons);
}

/** No contrato e no nível 2 da escalada não há "deixar passar": apenas voltar para a tarefa ou emergência. */
function renderHard() {
  const over = isOver();
  const isEscalation = block.phase === 'escalation-hard';
  button('pass').hidden = button('snooze').hidden = !over;
  $('reason').hidden = $('emergency').hidden = over;
  $('held').hidden = over;
  $('held').textContent = isEscalation
    ? 'Escalada do dia ativa nesta categoria. Volta ao padrão amanhã.'
    : 'Sem atalho para passar durante o contrato. Para saída antecipada com espera, abra a Torre de Vigília no SecondBrain.';
  $('emergency').textContent = isEscalation
    ? 'Emergência: liberar a escalada até amanhã'
    : 'Emergência: encerrar o contrato';
}

function render() {
  if (!block) {
    $('message').textContent = 'Nada para mostrar aqui.';
    document.querySelector('.choices').hidden = true;
    return;
  }
  const inContract = block.phase === 'contract';
  const inEscalationHard = block.phase === 'escalation-hard';
  $('emergency').hidden = !(inContract || inLock || inEscalationHard) || isOver();
  if (inLock) renderLock();
  else if (isHard) renderHard();
  if (block.phase === 'break') button('back').textContent = 'Voltar para a pausa';
  document.body.classList.toggle('is-over', isOver());
  if (isOver()) {
    $('where').textContent = OVER[block.phase] ?? OVER.focus;
    $('message').textContent = `${block.place} está liberado`;
    button('pass').textContent = 'Abrir o site';
    button('back').textContent = 'Voltar para o SecondBrain';
    return;
  }
  if (block.phase === 'escalation-soft' || block.phase === 'protected')
    button('pass').textContent = 'Deixar passar por 15 min';
  $('where').textContent = `${block.place} está coberto ${COVERED[block.phase] ?? COVERED.focus}`;
  $('message').textContent = block.message;
}

function complain(problem) {
  $('problem').hidden = !problem;
  $('problem').textContent = problem ?? '';
}

async function onPass(pass) {
  const buttons = [...$('passes').children];
  buttons.forEach((element) => (element.disabled = true));
  const problem = await startPass(pass);
  if (!problem) return location.replace(block.url);
  complain(problem);
  buttons.forEach((element) => (element.disabled = false));
}

async function onChoice(choice) {
  // depois do fim não há o que registrar; sem o Guardião, "deixar passar" continua valendo
  const home = isOver() && choice !== 'back' ? null : await choose(block, choice);
  if (choice === 'back') {
    if (home) await goHome(home);
    return;
  }
  location.replace(block.url);
}

/** Pergunta de novo: o passe pode ter sido resgatado no celular, o contrato encerrado ou a escalada liberada. */
async function refresh() {
  if (!isHard || document.hidden) return;
  const now = await look(
    browserOf(navigator.userAgent),
    hostOf(block.url),
    fetch,
    block.youtubeContext ?? {},
  );
  // sem resposta, fica como está: a emergência continua abrindo
  if (now === undefined) return;
  isOpen = now === null;
  if (now) Object.assign(block, now);
  render();
}

render();
for (const element of document.querySelectorAll('[data-choice]')) {
  element.addEventListener('click', () => void onChoice(element.dataset.choice));
}
$('tavern').addEventListener('click', async () => {
  const home = await choose(block, 'back');
  if (home) await chrome.tabs.create({ url: new URL('/shop', home).href });
  else complain('O Guardião não respondeu. Abra a Taverna no SecondBrain.');
});
$('emergency').addEventListener('click', async () => {
  // sem o Guardião aberto, nada está sendo coberto: o site abre do mesmo jeito
  await emergency(document.querySelector('#reason input').value);
  location.replace(block.url);
});
document.addEventListener('visibilitychange', () => {
  render();
  void refresh();
});
if (block) setTimeout(render, Math.min(2 ** 31 - 1, Math.max(0, block.endsAt - Date.now()) + 500));
if (isHard) {
  void refresh();
  setInterval(() => void refresh(), LOOK_EVERY);
}
