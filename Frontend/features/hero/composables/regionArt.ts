/**
 * Arte das Minas, do Pântano e das Ruínas à espera de aprovação, só na bancada do /hero-lab
 * (Project/adr/020-phase-10-pixel-art-direction.md, seção 10). Os arquivos saem do `region_art.py`.
 */
export interface RegionArt {
  id: 'minas' | 'pantano' | 'ruinas';
  name: string;
  /** arquivo em `public/sprites/regions/<região>/` e o nome na tela */
  pieces: Record<string, string>;
  /** um selo do Mapa de Destinos por marca, em `public/sprites/regions/selos/` */
  seals: string[];
}

export const REGION_ART: RegionArt[] = [
  {
    id: 'minas',
    name: 'Minas',
    pieces: {
      livro: 'Livro de Inspeção',
      portao: 'Portão',
      cadinho: 'Cadinho',
      pilha: 'Pilha de peitorais',
      'armadura-pequena': 'Armadura pequena',
      suporte: 'Suporte de lamparina',
      carrinho: 'Carrinho de minério',
      chaleira: 'Chaleira',
      rebite: 'Rebite',
      lamina: 'Lâmina Pronta',
      minerio: 'Minério',
    },
    seals: [
      'mineira-livre',
      'badalo-devolvido',
      'ordem-de-aldren',
      'livro-queimado',
      'pedra-pronta',
      'molde-gloin',
      'molde-guardado',
      'forja-apagada',
    ],
  },
  {
    id: 'pantano',
    name: 'Pântano',
    pieces: {
      'arvore-das-fitas': 'Árvore das fitas',
      galho: 'Galho com fitas',
      balsa: 'Balsa',
      ponte: 'Ponte',
      'passarela-nomes': 'Passarela dos nomes',
      caixinha: 'Caixinha selada',
      junco: 'Junco',
      'fita-ativa': 'Fita ativa',
      'fita-cumprida': 'Fita cumprida',
      'fita-solta': 'Fita solta',
      'pip-sem-capuz': 'Pip sem capuz',
    },
    seals: [
      'fita-sapo',
      'chama-seguida',
      'emboscada-negociada',
      'nara-resgatada',
      'promessa',
      'fitas-soltas',
      'carta-entregue',
      'fita-de-lio',
    ],
  },
  {
    id: 'ruinas',
    name: 'Ruínas',
    pieces: {
      'elmo-ajoelhado': 'Elmo Vazio ajoelhado',
      'escriba-rosto': 'Escriba com rosto',
      'ivo-cantando': 'Ivo cantando',
      mesa: 'Mesa de restauro',
      pagina: 'Página Rasgada',
      arco: 'Pórtico dos nomes',
      muro: 'Corredor dos nomes',
    },
    seals: [
      'armadura-lembrada',
      'pagina',
      'sino-guardado',
      'cancao-verdade',
      'cancao-esperanca',
      'esquecer-aceito',
      'rosto-de-lio',
      'partitura-achada',
    ],
  },
];
