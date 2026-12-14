// Tipos da Aventura (Fase 10, fatia 1). As regras são puras: o dado entra como função para os testes o fixarem.

export type QuestKind = 'gather' | 'hunt';
export type Mark = 'atalho' | 'pressa' | 'clemencia' | 'frieza' | 'nara' | 'sino';
export type DecisionId = 'scout' | 'trap' | 'voice';
export type Companion = 'nara' | 'bram';
export type EndingId = 'two-chairs' | 'empty-chair';

/** Devolve um número em [0, 1), como `Math.random`. */
export type Random = () => number;

export interface CampaignState {
  focusDone: number;
  herbs: number;
  potions: number;
  marks: Mark[];
  pendingDecision: DecisionId | null;
  lampLit: boolean;
}

export interface Check {
  /** resultado mínimo no d20 */
  target: number;
  onFail?: { herbs?: number; text: string };
}

export interface DecisionOption {
  id: string;
  label: string;
  /** ervas que a opção gasta (negativo) ou rende (positivo) */
  herbs?: number;
  mark?: Mark;
  check?: Check;
  /** com `check`, a marca só vale se o dado passar */
  markNeedsSuccess?: boolean;
  text: string;
}

export interface Decision {
  id: DecisionId;
  options: DecisionOption[];
  /** o que acontece se a pausa for pulada: nunca tira nada nem conta como escolha */
  skip: { text: string; check?: Check; mark?: Mark };
}

/** quem fala no acampamento; a tela escolhe o retrato */
export type Speaker = 'narrador' | 'agda' | 'brasa' | 'rapaz' | 'goblin' | 'bram' | 'nara' | 'grolm';

export interface DialogueLine {
  who: Speaker;
  text: string;
}

export interface SceneVariant {
  /** primeira variante cuja marca o jogador tem; sem marca, é o padrão */
  when?: Mark;
  lines: DialogueLine[];
  herbs?: number;
}

export interface FocusScene {
  focus: number;
  act: 'call' | 'crisis' | 'transformation' | 'results';
  title: string;
  variants: SceneVariant[];
  decision?: DecisionId;
  boss?: boolean;
}

export interface Ending {
  id: EndingId;
  companions: Companion[];
  title: string;
  relic: string;
  /** o que a crônica conta a mais, como o gancho da próxima região */
  hook?: string;
  lines: DialogueLine[];
}
