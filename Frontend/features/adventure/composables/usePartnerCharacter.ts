// Alguém querido como personagem da campanha (ADR-053). Nome, falas e imagens vêm do servidor da pessoa: nada disso está
// no site nem no repositório. Só faz companhia: não corre risco, não some por escolha nenhuma e não muda os finais.
import { computed, ref } from 'vue';
import { apiRequest } from '~/composables/api/http';
import type { RegionId } from '~/features/adventure/composables/useAdventure';
import { REGIONS } from '~/features/adventure/composables/regions';
import type { SpriteManifest } from '~/features/hero/components/ActionSpritePlayer.vue';

interface PartnerSheet {
  sheet: string;
  frames: number;
  fps: number;
}

/** Um acessório que se põe e tira: só a peça, em fundo transparente, no mesmo quadro de cada imagem. */
export interface PartnerAccessory {
  name: string;
  avatar: string;
  face: string;
  portrait: string;
  idle: string;
  gesture: string;
  draw?: string;
  gather?: string;
  sit?: string;
  walk?: string;
  ending?: string;
}

export interface PartnerArt {
  avatar: string;
  face: string;
  portrait: string;
  idle: PartnerSheet;
  gesture: PartnerSheet;
  /** da cartógrafa, todos opcionais: no caderno, colhendo, sentada perto do fogo, andando e a volta para casa */
  draw?: PartnerSheet;
  gather?: PartnerSheet;
  sit?: PartnerSheet;
  walk?: PartnerSheet;
  ending?: string;
  anchor: { x: number; y: number; width: number; height: number };
  accessory?: PartnerAccessory;
}

export interface PartnerCharacter {
  name: string;
  lines: string[];
  /** as conversas da campanha reescritas pela pessoa; em branco, vale a do app */
  story?: string[];
  /** o acessório está posto */
  wearing?: boolean;
  art: PartnerArt;
}

/** O que vem no arquivo do personagem. O nome e as falas são opcionais: dá para escrever na tela. */
export interface PartnerFile {
  name?: string;
  lines?: string[];
  art: PartnerArt;
}

const FILE_TYPE = 'secondbrain-partner-character';
const FRAME = 128;

/** Falas de quem só está junto: nenhuma cobra, apressa ou compara. */
export const PARTNER_LINES = [
  'Guardei um lugar perto do fogo para você.',
  'Respira um pouco. A trilha continua aí depois.',
  'Achei uma folha bonita no caminho. Foi para o caderno.',
  'Gosto quando a gente para assim, sem pressa.',
  'Fiz chá. Está quente, toma devagar.',
  'Você fez a sua parte. Agora é a hora de descansar.',
  'Olha quanta estrela hoje.',
  'Anotei este lugar no mapa. Quero voltar aqui com você.',
  'Bebe água também, viu?',
  'Se ficar difícil, a gente vai mais devagar.',
  'O foguinho gostou de você. Eu entendo.',
  'Estica as costas um pouquinho. Eu fico de olho no caminho.',
  'Não precisa contar nada. Fica aqui comigo um instante.',
  'Estava pensando em você agora há pouco.',
];

/** O que a cartógrafa repara em cada lugar. Vale para qualquer rumo da história: nada aqui depende de uma escolha. */
export const PARTNER_REGION_LINES: Record<RegionId, string[]> = {
  forest: [
    'Desenhei a clareira enquanto você andava. Ficou torta, mas dá para reconhecer.',
    'As ervas brilham mais perto das raízes. Marquei os lugares no mapa.',
    'Dá para ouvir o rio daqui. Você ouviu?',
    'Contei sete tipos de folha só nesta curva.',
  ],
  mines: [
    'Estes cristais parecem um céu do avesso.',
    'Sigo os trilhos no papel para a gente não se perder na volta.',
    'Aqui embaixo o eco repete tudo. Falei boa noite para a pedra.',
    'Desenhar no escuro é difícil. Ainda bem que tem lanterna.',
  ],
  swamp: [
    'Anotei as tábuas firmes. Pisa onde eu desenhei.',
    'Os sapos cantam em duas vozes. Fiquei um tempão ouvindo.',
    'Tem flor aberta no meio da água. Foi direto para o caderno.',
    'Minhas botas não concordam, mas eu achei este lugar bonito.',
  ],
  ruins: [
    'Alguém desenhou um mapa destas ruínas antes de mim. O meu tem mais flores.',
    'Estas pedras já foram a casa de alguém. Andei devagar.',
    'Copiei uma inscrição da parede. Depois a gente descobre o que diz.',
    'O sol entra pelo telhado quebrado e desenha no chão sozinho.',
  ],
  salao: [
    'Um salão deste tamanho merece uma mesa cheia.',
    'Falta pouca coisa em branco no mapa.',
    'Medi o salão em passos. Perdi a conta e comecei de novo.',
    'Guardei a última página do caderno para quando a gente voltar.',
  ],
};

/** O recado que fica no mapa em cada região terminada. */
export const PARTNER_MAP_NOTES: Record<RegionId, string> = {
  forest: 'Foi aqui que o caderno começou.',
  mines: 'Guardei um cristal pequeno. Está no bolso da capa.',
  swamp: 'Passamos sem molhar o mapa. Quase.',
  ruins: 'Deixei uma flor na entrada, para quem vier depois.',
  salao: 'Fim do mapa. O resto do caminho a gente já conhece.',
};

/** Na volta para casa, igual em qualquer final. */
export const PARTNER_HOME_LINE = 'O mapa acabou. Vamos para casa?';

/** A mesma pausa mostra sempre a mesma fala: uma sobre o lugar, outra da pessoa (ou das gerais), em alternância. */
export function partnerLineFor(own: string[], focus: number, region: RegionId): string {
  const turn = Math.floor(focus / 2);
  const about = PARTNER_REGION_LINES[region];
  if (focus % 2) return about[turn % about.length]!;
  const lines = own.length ? own : PARTNER_LINES;
  return lines[(turn + Object.keys(REGIONS).indexOf(region)) % lines.length]!;
}

/** Lê o arquivo escolhido; o servidor confere de novo cada imagem. */
export function readPartnerFile(text: string): PartnerFile {
  let data: (PartnerFile & { type?: string }) | null = null;
  try {
    data = JSON.parse(text);
  } catch {
    // cai no mesmo aviso do arquivo de outro tipo
  }
  if (data?.type !== FILE_TYPE || !data.art?.avatar)
    throw new Error('Este não é um arquivo de personagem.');
  const { name, lines, art } = data;
  return { name, lines, art };
}

export type PartnerPicture = 'avatar' | 'face' | 'portrait' | 'ending';

/** As camadas de uma imagem, de baixo para cima: a pessoa e, se estiver posto, o acessório. */
export function partnerLayers(
  who: Pick<PartnerCharacter, 'art' | 'wearing'>,
  part: PartnerPicture,
): string[] {
  const { art, wearing } = who;
  return [art[part], wearing && art.accessory?.[part]].filter((src) => !!src) as string[];
}

const partner = ref<PartnerCharacter | null>(null);
let loaded = false;

async function call(options?: Parameters<typeof apiRequest>[1]) {
  const answer = await apiRequest<{ partner: PartnerCharacter | null }>('/partner-character', options);
  partner.value = answer?.partner?.art ? answer.partner : null;
  loaded = true;
}

const manifest = computed((): SpriteManifest | undefined => {
  const art = partner.value?.art;
  const worn = partner.value?.wearing ? art?.accessory : undefined;
  const extra = (pose: 'draw' | 'gather' | 'sit' | 'walk', loop: boolean) =>
    art?.[pose] && { [pose]: { ...art[pose], loop, over: worn?.[pose] } };
  return (
    art && {
      version: 1,
      actorId: 'people-partner',
      frameSize: FRAME,
      pixel: true,
      anchor: art.anchor,
      actions: {
        idle: { ...art.idle, loop: true, over: worn?.idle },
        gesture: { ...art.gesture, loop: false, over: worn?.gesture },
        ...extra('draw', true),
        ...extra('gather', false),
        ...extra('sit', true),
        ...extra('walk', true),
      },
    }
  );
});

export function usePartnerCharacter() {
  return {
    partner,
    manifest,
    /** Sem resposta, o app segue sem o personagem e tenta de novo na próxima tela. */
    load: async () => {
      if (!loaded) await call().catch(() => undefined);
    },
    save: (body: {
      name: string;
      lines?: string[];
      story?: string[];
      wearing?: boolean;
      art?: PartnerArt;
    }) => call({ method: 'PUT', body }),
    remove: () => call({ method: 'DELETE' }),
  };
}

export function resetPartnerCharacter() {
  partner.value = null;
  loaded = false;
}
