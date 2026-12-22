import { goHome } from './home.js';
import { choose, emergency, unpackBlock } from './lib.js';

const $ = (id) => document.getElementById(id);
const button = (choice) => document.querySelector(`[data-choice="${choice}"]`);
const block = unpackBlock(location.hash);

const COVERED = {
  focus: 'durante o foco. Sua missão agora:',
  break: 'na pausa. Que tal:',
  contract: 'pelo seu contrato de foco. O combinado:',
};
const OVER = {
  focus: 'A sessão de foco acabou.',
  break: 'A pausa acabou.',
  contract: 'O contrato de foco acabou.',
};

const isOver = () => !block || Date.now() >= block.endsAt;

function render() {
  if (!block) {
    $('message').textContent = 'Nada para mostrar aqui.';
    document.querySelector('.choices').hidden = true;
    return;
  }
  const inBreak = block.phase === 'break';
  const inContract = block.phase === 'contract';
  $('emergency').hidden = !inContract || isOver();
  if (inBreak) button('back').textContent = 'Voltar para a pausa';
  if (isOver()) {
    document.body.classList.add('is-over');
    $('where').textContent = OVER[block.phase] ?? OVER.focus;
    $('message').textContent = `${block.place} está liberado`;
    button('pass').textContent = 'Abrir o site';
    button('back').textContent = 'Voltar para o SecondBrain';
    return;
  }
  if (inContract) button('pass').textContent = 'Deixar passar por 15 min';
  $('where').textContent = `${block.place} está coberto ${COVERED[block.phase] ?? COVERED.focus}`;
  $('message').textContent = block.message;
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

render();
for (const element of document.querySelectorAll('[data-choice]')) {
  element.addEventListener('click', () => void onChoice(element.dataset.choice));
}
$('emergency').addEventListener('click', async () => {
  // sem o Guardião aberto, nada está sendo coberto: o site abre do mesmo jeito
  await emergency();
  location.replace(block.url);
});
document.addEventListener('visibilitychange', render);
if (block) setTimeout(render, Math.max(0, block.endsAt - Date.now()) + 500);
