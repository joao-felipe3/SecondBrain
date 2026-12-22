for (const button of document.querySelectorAll('[data-choice]')) {
  button.addEventListener('click', () =>
    window.__TAURI__.core.invoke('choose', { choice: button.dataset.choice }),
  );
}

const WHERE = {
  focus: 'Você está em foco. Sua missão agora:',
  break: 'É hora da pausa. Que tal:',
};

window.__TAURI__.core.invoke('intention').then((prompt) => {
  if (!prompt) return;
  const category = LABELS[prompt.category] ?? prompt.category;
  const place = prompt.place || 'uma fonte';
  document.getElementById('where').textContent =
    `Você abriu ${place} (${category}). ${WHERE[prompt.phase] ?? 'Sua intenção era:'}`;
  document.getElementById('message').textContent = prompt.message;
  if (prompt.phase === 'break') {
    document.querySelector('[data-choice="back"]').textContent = 'Voltar para a pausa';
  }
});
