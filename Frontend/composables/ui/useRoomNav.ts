// Salas da guilda e a navegação entre elas: a barra global (GuildRoomNav) e os atalhos de teclado usam esta lista.
export interface GuildRoomLink {
  id: 'hall' | 'tasks' | 'projects' | 'calendar' | 'shop';
  path: string;
  label: string;
  icon: string;
}

export const GUILD_ROOMS: readonly GuildRoomLink[] = [
  { id: 'hall', path: '/', label: 'Saguão', icon: '🏛️' },
  { id: 'tasks', path: '/tasks', label: 'Mural de Contratos', icon: '📜' },
  { id: 'projects', path: '/projects', label: 'Biblioteca', icon: '📚' },
  { id: 'calendar', path: '/calendar', label: 'Sala de Campanhas', icon: '🗺️' },
  { id: 'shop', path: '/shop', label: 'Taverna', icon: '🪙' },
];

/** Sala de um endereço (aceita o apelido antigo `/task`, maiúsculas e barra no fim); nulo para telas fora das salas. */
export function roomOf(path: string): GuildRoomLink | null {
  const clean = path.toLowerCase().replace(/\/+$/, '') || '/';
  const normalized = clean === '/task' ? '/tasks' : clean;
  return GUILD_ROOMS.find((room) => room.path === normalized) ?? null;
}

/** Atalho Alt+1..5: a sala da tecla (1 = saguão), ou nulo se não for um atalho. */
export function roomOfShortcut(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const index = Number(event.key) - 1;
  return Number.isInteger(index) ? (GUILD_ROOMS[index] ?? null) : null;
}
