const { invoke } = window.__TAURI__.core;
const $ = (id) => document.getElementById(id);

async function hint() {
  const { hasKey, pending, error } = await invoke('capture_status');
  if (!hasKey) {
    $('hint').textContent = 'Sem a chave, o texto espera neste computador. Ela vai na janela do Guardião.';
  } else if (pending && error) {
    $('hint').textContent = `${error} ${pending === 1 ? '1 texto espera' : `${pending} textos esperam`} aqui.`;
  }
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!$('text').value.trim()) return;
  try {
    // guardado, o Guardião fecha a janela
    await invoke('add_thought', { text: $('text').value });
  } catch (error) {
    $('hint').textContent = String(error);
  }
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') invoke('close_capture');
});
$('text').focus();
hint();
