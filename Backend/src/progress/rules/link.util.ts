export const LINK_KINDS = ['repo', 'folder', 'document', 'event', 'site', 'app'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const MAX_LINKS_PER_TASK = 10;
const MAX_VALUE = 400;

const REPO = /^[a-z0-9](?:[a-z0-9-]{0,38})\/[a-z0-9._-]{1,100}$/;
const APP = /^[^\\/:*?"<>|]{1,100}\.exe$/;
/** O programa que abre todos os sites não diz qual é a tarefa: para isso existe o vínculo de site. */
const BROWSERS = new Set(['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe']);
const HOST = /^(?=.{1,253}$)[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+$/;

function hostOf(value: string): string | null {
  const text = value.includes('://') ? value : `https://${value}`;
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const host = url.hostname.toLowerCase();
    return host.startsWith('www.') ? host.slice(4) : host;
  } catch {
    return null;
  }
}

/** `dono/nome` em minúsculas, a partir do nome ou do endereço do GitHub. */
function repoOf(value: string): string | null {
  let path = value;
  if (value.includes('://') || value.toLowerCase().startsWith('github.com/')) {
    if (hostOf(value) !== 'github.com') return null;
    path = new URL(value.includes('://') ? value : `https://${value}`).pathname.slice(1);
  }
  const [owner, name] = path.toLowerCase().split('/');
  const repo = `${owner ?? ''}/${(name ?? '').replace(/\.git$/, '')}`;
  return REPO.test(repo) ? repo : null;
}

/**
 * O valor do vínculo num formato só, para o mesmo alvo não entrar duas vezes. `null`: não serve para este tipo.
 * Site guarda só o domínio: o endereço completo não é usado por ninguém.
 */
export function normalizeLinkValue(kind: LinkKind, raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > MAX_VALUE) return null;
  switch (kind) {
    case 'repo':
      return repoOf(value);
    case 'site': {
      const host = hostOf(value);
      return host && HOST.test(host) ? host : null;
    }
    case 'app': {
      const name = (value.split(/[\\/]/).pop() ?? '').trim().toLowerCase();
      const exe = name.endsWith('.exe') ? name : `${name}.exe`;
      return name && APP.test(exe) && !BROWSERS.has(exe) ? exe : null;
    }
    case 'folder': {
      let end = value.length;
      while (end > 1 && (value[end - 1] === '\\' || value[end - 1] === '/')) end -= 1;
      const path = value.slice(0, end);
      // "C:" sozinho seria o disco inteiro
      return path.length > 2 ? path : null;
    }
    case 'document':
    case 'event':
      return value;
  }
}

/** Domínios citados num texto (a descrição da tarefa), sem repetir. */
export function sitesInText(text: string | undefined, max = 3): string[] {
  const found = new Set<string>();
  for (const word of (text ?? '').split(/\s+/)) {
    if (!word.startsWith('http://') && !word.startsWith('https://')) continue;
    const site = normalizeLinkValue('site', word);
    if (site && site !== 'github.com') found.add(site);
    if (found.size >= max) break;
  }
  return [...found];
}
