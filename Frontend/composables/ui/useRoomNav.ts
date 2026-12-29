// Catálogo de lugares: a navegação existente e os atalhos mantêm a ordem dos oito primeiros itens.
export type GuildRoomId =
  | 'hall'
  | 'tasks'
  | 'projects'
  | 'calendar'
  | 'shop'
  | 'day'
  | 'chronicles'
  | 'evolution'
  | 'city'
  | 'plaza'
  | 'gate'
  | 'academy'
  | 'training'
  | 'market'
  | 'home';
type CityRoomId = 'city' | 'plaza' | 'gate' | 'academy' | 'training' | 'market' | 'home';

export interface GuildRoomLink {
  id: GuildRoomId;
  path: string | null;
  label: string;
  icon: string;
  area: 'guild' | 'city';
  state: 'open' | 'construction';
  scene: string;
}

export type NavigableGuildRoom = GuildRoomLink & { path: string; state: 'open' };

const guildRoom = (
  id: Exclude<GuildRoomId, CityRoomId>,
  path: string,
  label: string,
  icon: string,
): GuildRoomLink => ({
  id,
  path,
  label,
  icon,
  area: 'guild',
  state: 'open',
  scene: `guild-${id}`,
});

const cityPlace = (
  id: CityRoomId,
  path: string | null,
  label: string,
  icon: string,
  state: 'open' | 'construction',
  scene: string,
): GuildRoomLink => ({
  id,
  path,
  label,
  icon,
  area: 'city',
  state,
  scene,
});

export const GUILD_ROOMS: readonly GuildRoomLink[] = [
  guildRoom('hall', '/', 'Saguão', '🏛️'),
  guildRoom('tasks', '/tasks', 'Mural de Contratos', '📜'),
  guildRoom('projects', '/projects', 'Biblioteca', '📚'),
  guildRoom('calendar', '/calendar', 'Sala de Campanhas', '🗺️'),
  guildRoom('shop', '/shop', 'Taverna', '🍺'),
  guildRoom('day', '/day', 'Gabinete do Dia', '⏳'),
  guildRoom('chronicles', '/chronicles', 'Salão de Crônicas', '📖'),
  guildRoom('evolution', '/evolution', 'Evolução', '⚗️'),
  cityPlace('city', '/city', 'Athenodora', '🗺️', 'open', 'city-map'),
  cityPlace('plaza', '/city/plaza', 'Praça Central', '🏛️', 'open', 'city-plaza'),
  cityPlace('gate', '/chronicles', 'Portão', '🚪', 'open', 'city-gate'),
  cityPlace('academy', null, 'Academia dos Sábios', '📖', 'construction', 'city-academy'),
  cityPlace('training', null, 'Campo de Treino', '⚔️', 'construction', 'city-training'),
  cityPlace('market', null, 'Mercado', '🛒', 'construction', 'city-market'),
  cityPlace('home', null, 'Casa do Herói', '🏠', 'construction', 'city-home'),
];

/** Destinos ativos da navegação; lugares em construção e apelidos de outra sala ficam fora da barra. */
export function roomsFor(gameOn: boolean): readonly NavigableGuildRoom[] {
  const seen = new Set<string>();
  return GUILD_ROOMS.filter((room): room is NavigableGuildRoom => {
    if (room.state !== 'open' || room.path === null || (!gameOn && room.id === 'shop')) return false;
    if (seen.has(room.path)) return false;
    seen.add(room.path);
    return true;
  });
}

function cleanPath(path: string): string {
  const clean = path.toLowerCase().replace(/\/+$/, '') || '/';
  return clean === '/task' ? '/tasks' : clean;
}

/** Sala de um endereço (aceita o apelido antigo `/task`, maiúsculas e barra no fim); nulo para telas fora das salas. */
export function roomOf(path: string): GuildRoomLink | null {
  const clean = cleanPath(path);
  return GUILD_ROOMS.find((room) => room.state === 'open' && room.path === clean) ?? null;
}

/** O endereço limpo de uma sala; nulo para as outras telas. */
export function guildPathOf(path: string): string | null {
  return roomOf(path)?.path ?? null;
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

/** Atalho Alt+número segue a ordem do catálogo; Alt+0 alcança o décimo lugar. */
export function roomOfShortcut(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const index = event.key === '0' ? 9 : Number(event.key) - 1;
  const room = Number.isInteger(index) ? GUILD_ROOMS[index] : undefined;
  return room?.state === 'open' && room.path ? room : null;
}
