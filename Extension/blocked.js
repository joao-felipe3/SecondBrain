import { goHome } from './home.js';
import { choose, unpackBlock } from './lib.js';

const $ = (id) => document.getElementById(id);
const button = (choice) => document.querySelector(`[data-choice="${choice}"]`);
const block = unpackBlock(location.hash);

const isOver = () => !block || Date.now() >= block.endsAt;

function render() {
  if (!block) {
    $('message').textContent = 'Nada para mostrar aqui.';
    document.querySelector('.choices').hidden = true;
    return;
  }
  const inBreak = block.phase === 'break';
  if (inBreak) button('back').textContent = 'Voltar para a pausa';
  if (isOver()) {
    document.body.classList.add('is-over');
    $('where').textContent = inBreak ? 'A pausa acabou.' : 'A sessão de foco acabou.';
    $('message').textContent = `${block.place} está liberado`;
    button('pass').textContent = 'Abrir o site';
    button('back').textContent = 'Voltar para o SecondBrain';
    return;
  }
  $('where').textContent = inBreak
    ? `${block.place} está coberto na pausa. Que tal:`
    : `${block.place} está coberto durante o foco. Sua missão agora:`;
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
document.addEventListener('visibilitychange', render);
if (block) setTimeout(render, Math.max(0, block.endsAt - Date.now()) + 500);
