import { GUILD_ROOMS, type GuildRoomId, type GuildRoomLink } from '~/composables/ui/useRoomNav';

export interface CityMapPlacement {
  id: GuildRoomId;
  x: number;
  y: number;
  shortLabel: string;
  hint: string;
  featured?: boolean;
}

export interface CityMapLandmark extends CityMapPlacement {
  room: GuildRoomLink;
}

/**
 * Posições percentuais sobre `athenodora-map.webp` (1376x768).
 * Rotas, estados e títulos continuam vindo exclusivamente de `GUILD_ROOMS`.
 */
export const CITY_MAP_PLACEMENTS: readonly CityMapPlacement[] = [
  {
    id: 'gate',
    x: 51,
    y: 27,
    shortLabel: 'Portão',
    hint: 'Leva ao Salão de Crônicas e às regiões da Aventura',
    featured: true,
  },
  {
    id: 'projects',
    x: 22,
    y: 38,
    shortLabel: 'Biblioteca',
    hint: 'Projetos, grimórios e anotações livres',
  },
  {
    id: 'calendar',
    x: 35,
    y: 32,
    shortLabel: 'Campanhas',
    hint: 'Agenda, prazos e revisão da semana',
  },
  {
    id: 'tasks',
    x: 10.5,
    y: 57,
    shortLabel: 'Mural',
    hint: 'Mural de Contratos e missões ativas',
  },
  {
    id: 'hall',
    x: 41,
    y: 57,
    shortLabel: 'Saguão',
    hint: 'Sede da Guilda e entrada do foco',
    featured: true,
  },
  {
    id: 'day',
    x: 56.5,
    y: 45,
    shortLabel: 'Gabinete',
    hint: 'Plano do dia e encerramento',
  },
  {
    id: 'evolution',
    x: 67.5,
    y: 38,
    shortLabel: 'Evolução',
    hint: 'Atributos, níveis e histórico do herói',
  },
  {
    id: 'shop',
    x: 24.5,
    y: 73,
    shortLabel: 'Taverna',
    hint: 'Recompensas, itens e descanso da Guilda',
  },
  {
    id: 'plaza',
    x: 56.5,
    y: 73,
    shortLabel: 'Praça Central',
    hint: 'Fonte central e marcas conquistadas na campanha',
    featured: true,
  },
  {
    id: 'academy',
    x: 81.5,
    y: 44,
    shortLabel: 'Academia',
    hint: 'Academia dos Sábios — estudos e tutores (em construção)',
  },
  {
    id: 'training',
    x: 87.5,
    y: 69,
    shortLabel: 'Treino',
    hint: 'Campo de Treino — ciclos e sessões (em construção)',
  },
  {
    id: 'market',
    x: 40.5,
    y: 86,
    shortLabel: 'Mercado',
    hint: 'Mercado — compras e despensa (em construção)',
  },
  {
    id: 'home',
    x: 68.5,
    y: 86,
    shortLabel: 'Casa do Herói',
    hint: 'Casa do Herói — cozinha e refúgio (em construção)',
  },
];

const ROOM_BY_ID = new Map<GuildRoomId, GuildRoomLink>(GUILD_ROOMS.map((room) => [room.id, room]));

/** Junta as coordenadas visuais ao catálogo único de lugares, respeitando o modo sem jogo. */
export function cityMapLandmarksFor(gameOn: boolean): CityMapLandmark[] {
  const result: CityMapLandmark[] = [];
  for (const placement of CITY_MAP_PLACEMENTS) {
    if (!gameOn && placement.id === 'shop') continue;
    const room = ROOM_BY_ID.get(placement.id);
    if (!room) continue;
    result.push({ ...placement, room });
  }
  return result;
}
