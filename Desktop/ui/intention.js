for (const button of document.querySelectorAll('[data-choice]')) {
  button.addEventListener('click', () =>
    window.__TAURI__.core.invoke('choose', { choice: button.dataset.choice }),
  );
}

window.__TAURI__.core.invoke('intention').then((prompt) => {
  if (!prompt) return;
  const category = LABELS[prompt.category] ?? prompt.category;
  const place = prompt.place || 'uma fonte';
  document.getElementById('where').textContent = `Você abriu ${place} (${category}). Sua intenção era:`;
  document.getElementById('message').textContent = prompt.message;
});
