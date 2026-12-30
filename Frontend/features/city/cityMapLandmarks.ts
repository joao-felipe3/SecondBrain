import { GUILD_ROOMS, type GuildRoomId, type GuildRoomLink } from '~/composables/ui/useRoomNav';

export interface CityMapPlacement {
  id: GuildRoomId;
  /** Centro da zona interativa do prédio em % sobre `athenodora-map.webp` (1376x768). */
  x: number;
  y: number;
  /** Largura e altura da área de hover da silhueta do prédio em %. */
  width: number;
  height: number;
  /** Posição vertical da plaquinha dentro da caixa do prédio (% do topo até a base). */
  badgeTop: number;
  shortLabel: string;
  hint: string;
  cta: string;
  /** Direção preferida do card flutuante no hover para nunca sair da borda. */
  cardSide: 'top' | 'bottom' | 'left' | 'right';
  featured?: boolean;
}

export interface CityMapLandmark extends CityMapPlacement {
  room: GuildRoomLink;
}

/**
 * Zonas e posições percentuais dos 7 marcos da Cidade sobre `athenodora-map.webp` (1376x768).
 * Todas as 8 salas atuais ficam dentro da Guilda; rotas e estados vêm exclusivamente de `GUILD_ROOMS`.
 */
export const CITY_MAP_PLACEMENTS: readonly CityMapPlacement[] = [
  {
    id: 'hall',
    x: 40,
    y: 48,
    width: 18,
    height: 24,
    badgeTop: 86,
    shortLabel: 'Guilda',
    hint: 'Sede do trabalho: Saguão, Mural, Biblioteca, Campanhas, Taverna, Gabinete, Crônicas e Evolução.',
    cta: 'Entrar na Guilda',
    cardSide: 'left',
    featured: true,
  },
  {
    id: 'plaza',
    x: 56.5,
    y: 66,
    width: 19,
    height: 20,
    badgeTop: 84,
    shortLabel: 'Praça Central',
    hint: 'Coração de Athenodora, luz em tempo real e marcas conquistadas na campanha.',
    cta: 'Visitar a praça',
    cardSide: 'top',
    featured: true,
  },
  {
    id: 'gate',
    x: 51,
    y: 22,
    width: 17,
    height: 20,
    badgeTop: 112,
    shortLabel: 'Portão',
    hint: 'Saída para fora dos muros: mapa da Campanha, regiões da Aventura e Mapa de Destinos.',
    cta: 'Cruzar o portão',
    cardSide: 'right',
    featured: true,
  },
  {
    id: 'academy',
    x: 82,
    y: 35.5,
    width: 19,
    height: 30,
    badgeTop: 100,
    shortLabel: 'Academia dos Sábios',
    hint: 'Agentes tutores, pré-requisitos com aquecimento e roadmaps personalizados de estudo.',
    cta: 'Entrar na Academia',
    cardSide: 'left',
    featured: true,
  },
  {
    id: 'training',
    x: 88,
    y: 63.5,
    width: 19,
    height: 22,
    badgeTop: 76,
    shortLabel: 'Campo de Treino',
    hint: 'Arena para ciclos, sessões físicas e acompanhamento da evolução do treino.',
    cta: 'Em construção',
    cardSide: 'left',
  },
  {
    id: 'market',
    x: 40,
    y: 78,
    width: 19,
    height: 18,
    badgeTop: 58,
    shortLabel: 'Mercado',
    hint: 'Barracas de compras, planejamento de ingredientes e controle de despensa.',
    cta: 'Em construção',
    cardSide: 'top',
  },
  {
    id: 'home',
    x: 68.5,
    y: 77.5,
    width: 15,
    height: 17,
    badgeTop: 56,
    shortLabel: 'Casa do Herói',
    hint: 'Cozinha com cardápio semanal na rotina, receitas e Plano B (quarto privado em breve).',
    cta: 'Entrar em casa',
    cardSide: 'top',
    featured: true,
  },
];

const ROOM_BY_ID = new Map<GuildRoomId, GuildRoomLink>(GUILD_ROOMS.map((room) => [room.id, room]));

/** Junta as coordenadas dos marcos da Cidade ao catálogo único de lugares. */
export function cityMapLandmarks(): CityMapLandmark[] {
  const result: CityMapLandmark[] = [];
  for (const placement of CITY_MAP_PLACEMENTS) {
    const room = ROOM_BY_ID.get(placement.id);
    if (!room) continue;
    result.push({ ...placement, room });
  }
  return result;
}
