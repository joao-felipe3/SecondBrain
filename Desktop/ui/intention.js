for (const button of document.querySelectorAll('[data-choice]')) {
  button.addEventListener('click', () =>
    window.__TAURI__.core.invoke('choose', { choice: button.dataset.choice }),
  );
}

document.getElementById('emergency').addEventListener('click', () =>
  window.__TAURI__.core.invoke('emergency', {
    reason: document.querySelector('#reason input').value || null,
  }),
);

const WHERE = {
  focus: 'Você está em foco. Sua missão agora:',
  break: 'É hora da pausa. Que tal:',
  contract: 'Você fez um contrato de foco (bloqueio duro). O combinado:',
  protected: 'O combinado:',
  lock: 'A fonte está trancada até você encerrar o dia, ou até usar um passe. Agora:',
  'escalation-warn': 'Escalada no dia (aviso). Sua intenção era:',
  'escalation-soft': 'Reincidência de hoje (bloqueio suave). Sua intenção era:',
  'escalation-hard': 'Reincidência de hoje (bloqueio duro). Sua intenção era:',
};
const HELD = {
  focus: 'Os passes esperam a sessão de foco acabar.',
  contract: 'Os passes esperam o contrato de foco acabar.',
};

function complain(problem) {
  document.getElementById('problem').hidden = !problem;
  document.getElementById('problem').textContent = problem ?? '';
}

function passButton(text, ask) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', async () => {
    button.disabled = true;
    complain(null);
    // se der certo, o Guardião fecha esta janela e devolve o programa
    await window.__TAURI__.core.invoke('start_pass', { ask }).catch(complain);
    button.disabled = false;
  });
  return button;
}

/** Na trava não há "deixar passar": as saídas são um passe e a emergência. */
function renderLock({ passes, freeRewardId, heldBy }) {
  const list = document.getElementById('passes');
  for (const choice of ['snooze', 'pass']) {
    document.querySelector(`[data-choice="${choice}"]`).hidden = true;
  }
  document.getElementById('emergency').textContent = 'Emergência: abrir as fontes até o fim do dia';
  document.getElementById('emergency').hidden = document.getElementById('reason').hidden = false;
  list.hidden = Boolean(heldBy) || !(passes.length || freeRewardId);
  if (heldBy) return complain(HELD[heldBy]);
  const buttons = passes.map(({ id, name, minutes }) =>
    passButton(`Usar passe: ${name}, ${minutes} min`, { passId: id }),
  );
  if (freeRewardId) buttons.push(passButton('Abrir 10 min grátis', { rewardId: freeRewardId }));
  list.replaceChildren(...buttons);
  complain(passes.length ? null : 'Para ter mais tempo, resgate um passe na Taverna do SecondBrain.');
}

let shownOffer = '';
/** O passe pode ser resgatado no celular com esta janela aberta. */
async function followOffer() {
  const prompt = await window.__TAURI__.core.invoke('intention');
  const offer = JSON.stringify(prompt?.offer ?? null);
  if (!prompt?.offer || offer === shownOffer) return;
  shownOffer = offer;
  renderLock(prompt.offer);
}

window.__TAURI__.core.invoke('intention').then((prompt) => {
  if (!prompt) return;
  const category = LABELS[prompt.category] ?? prompt.category;
  const place = prompt.place || 'uma fonte';
  document.getElementById('where').textContent =
    `Você abriu ${place}${category ? ` (${category})` : ''}. ${WHERE[prompt.phase] ?? 'Sua intenção era:'}`;
  document.getElementById('message').textContent = prompt.message;
  if (prompt.phase === 'contract') {
    for (const choice of ['snooze', 'pass']) {
      document.querySelector(`[data-choice="${choice}"]`).hidden = true;
    }
    document.getElementById('emergency').textContent = 'Emergência: encerrar o contrato';
    document.getElementById('emergency').hidden = document.getElementById('reason').hidden = false;
    complain(
      'Sem atalho para passar durante o contrato. Para saída antecipada com espera, abra a Torre de Vigília no SecondBrain.',
    );
  }
  if (prompt.phase === 'escalation-hard') {
    for (const choice of ['snooze', 'pass']) {
      document.querySelector(`[data-choice="${choice}"]`).hidden = true;
    }
    document.getElementById('emergency').textContent = 'Emergência: liberar a escalada até amanhã';
    document.getElementById('emergency').hidden = document.getElementById('reason').hidden = false;
    complain('Escalada do dia ativa nesta categoria. Volta ao padrão amanhã.');
  }
  if (prompt.phase === 'escalation-soft' || prompt.phase === 'protected') {
    document.querySelector('[data-choice="pass"]').textContent = 'Deixar passar por 15 min';
  }
  if (prompt.offer) {
    void followOffer();
    setInterval(() => void followOffer(), 3000);
  }
  if (prompt.phase === 'break') {
    document.querySelector('[data-choice="back"]').textContent = 'Voltar para a pausa';
  }
});
