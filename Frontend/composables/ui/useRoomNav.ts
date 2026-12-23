// Salas da guilda e a navegação entre elas: a barra global (GuildRoomNav) e os atalhos de teclado usam esta lista.
export interface GuildRoomLink {
  id: 'hall' | 'tasks' | 'projects' | 'calendar' | 'shop' | 'day' | 'chronicles';
  path: string;
  label: string;
  icon: string;
}

export const GUILD_ROOMS: readonly GuildRoomLink[] = [
  { id: 'hall', path: '/', label: 'Saguão', icon: '🏛️' },
  { id: 'tasks', path: '/tasks', label: 'Mural de Contratos', icon: '📜' },
  { id: 'projects', path: '/projects', label: 'Biblioteca', icon: '📚' },
  { id: 'calendar', path: '/calendar', label: 'Sala de Campanhas', icon: '🗺️' },
  { id: 'shop', path: '/shop', label: 'Taverna', icon: '🍺' },
  { id: 'day', path: '/day', label: 'Gabinete do Dia', icon: '⏳' },
  { id: 'chronicles', path: '/chronicles', label: 'Salão de Crônicas', icon: '📖' },
];

function cleanPath(path: string): string {
  const clean = path.toLowerCase().replace(/\/+$/, '') || '/';
  return clean === '/task' ? '/tasks' : clean;
}

/** Sala de um endereço (aceita o apelido antigo `/task`, maiúsculas e barra no fim); nulo para telas fora das salas. */
export function roomOf(path: string): GuildRoomLink | null {
  const clean = cleanPath(path);
  return GUILD_ROOMS.find((room) => room.path === clean) ?? null;
}

/** Telas que não são salas, mas de onde também se navega: a Evolução abre pelo diário, e não pela barra. */
const SIDE_PAGES: readonly string[] = ['/evolution'];

/** O endereço limpo de uma tela com a navegação das salas; nulo para as outras. */
export function guildPathOf(path: string): string | null {
  const clean = cleanPath(path);
  return roomOf(clean) || SIDE_PAGES.includes(clean) ? clean : null;
}

/** Tecla H: abre o dia (sem Alt, Ctrl, Meta nem Shift e fora de campos de texto). */
export function isDayShortcut(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'> & {
    target?: EventTarget | null;
  },
): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
  if (event.key.toLowerCase() !== 'h') return false;
  const target = event.target as HTMLElement | null;
  const tag = target?.tagName;
  return !(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable);
}

/** Atalho Alt+1..6: a sala da tecla (1 = saguão), ou nulo se não for um atalho. */
export function roomOfShortcut(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const index = Number(event.key) - 1;
  return Number.isInteger(index) ? (GUILD_ROOMS[index] ?? null) : null;
}
