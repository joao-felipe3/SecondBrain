// O endereço do servidor de casa. Não vai no código nem no APK: a pessoa escreve uma vez, no aparelho.

/**
 * Devolve a origem do endereço escrito, ou `null`. Só `https` num nome do Tailscale: é o que o app pode abrir
 * (`allowNavigation` em `capacitor.config.json`), e assim o login nunca sai em texto aberto.
 */
function serverOrigin(text) {
  const typed = String(text ?? '').trim();
  if (!typed) return null;
  try {
    const url = new URL(typed.includes('://') ? typed : `https://${typed}`);
    const ok = url.protocol === 'https:' && url.hostname.endsWith('.ts.net') && !url.username && !url.password;
    return ok ? url.origin : null;
  } catch {
    return null;
  }
}

if (typeof module !== 'undefined') module.exports = { serverOrigin };
