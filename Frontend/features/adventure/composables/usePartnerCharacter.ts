// Alguém querido como personagem da campanha (ADR-053). Nome, falas e imagens vêm do servidor da pessoa: nada disso está
// no site nem no repositório. Só faz companhia: não corre risco, não some por escolha nenhuma e não muda os finais.
import { computed, ref } from 'vue';
import { apiRequest } from '~/composables/api/http';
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
}

export interface PartnerArt {
  avatar: string;
  face: string;
  portrait: string;
  idle: PartnerSheet;
  gesture: PartnerSheet;
  anchor: { x: number; y: number; width: number; height: number };
  accessory?: PartnerAccessory;
}

export interface PartnerCharacter {
  name: string;
  lines: string[];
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

/** A mesma pausa mostra sempre a mesma fala, mesmo depois de recarregar. */
export function partnerLineFor(own: string[], camp: number): string {
  const lines = own.length ? own : PARTNER_LINES;
  return lines[Math.abs(camp) % lines.length]!;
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

/** As camadas de uma imagem, de baixo para cima: a pessoa e, se estiver posto, o acessório. */
export function partnerLayers(
  who: Pick<PartnerCharacter, 'art' | 'wearing'>,
  part: 'avatar' | 'face' | 'portrait',
): string[] {
  const { art, wearing } = who;
  return wearing && art.accessory ? [art[part], art.accessory[part]] : [art[part]];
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
    save: (body: { name: string; lines?: string[]; wearing?: boolean; art?: PartnerArt }) =>
      call({ method: 'PUT', body }),
    remove: () => call({ method: 'DELETE' }),
  };
}

export function resetPartnerCharacter() {
  partner.value = null;
  loaded = false;
}
