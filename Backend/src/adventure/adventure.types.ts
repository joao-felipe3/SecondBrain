// Tipos da Aventura (Fase 10). As regras são puras: o dado entra como função para os testes o fixarem.

export type QuestKind = 'gather' | 'hunt';
/** a versão do roteiro: quem começou na 1 termina nela; campanha nova usa a 2 */
export type StoryVersion = 1 | 2;
/** `atalho`, `pressa` e `clemencia` só existem na versão 1 */
export type Mark =
  | 'atalho'
  | 'pressa'
  | 'clemencia'
  | 'tome'
  | 'luz-guardada'
  | 'fiapo'
  | 'goblin-fugiu'
  | 'segredo-grolm'
  | 'frieza'
  | 'verdade-bram'
  | 'bram-poupado'
  | 'nara'
  | 'sino'
  | 'badalo-levado'
  | 'grolm-livre'
  | 'grolm-preso';
export type DecisionId = 'scout' | 'trap' | 'bridge' | 'voice' | 'grolm';
export type Companion = 'nara' | 'bram';
export type EndingId = 'two-chairs' | 'empty-chair';
/** como Grolm termina: rendido, derrotado, em fuga com o badalo ou em fuga de mãos vazias */
export type BossOutcome = 'surrendered' | 'defeated' | 'fled-with-clapper' | 'fled';

/** degraus de 0 (Distante) a 4 (Inseparável); a tela mostra o nome, nunca o número */
export type Bonds = Record<Companion, number>;
export type BondChange = Partial<Bonds>;

/** Devolve um número em [0, 1), como `Math.random`. */
export type Random = () => number;

export interface CampaignState {
  version: StoryVersion;
  focusDone: number;
  herbs: number;
  potions: number;
  marks: Mark[];
  bonds: Bonds;
  pendingDecision: DecisionId | null;
  lampLit: boolean;
}

/** Uma marca só, ou as de que se precisa de ao menos uma (`any`) e as que não podem estar (`none`). */
export type MarkRule = Mark | { any?: Mark[]; none?: Mark[] };

export interface Check {
  /** resultado mínimo no d20 */
  target: number;
  /** um laço forte ajuda: baixa o resultado mínimo */
  help?: { bond: Companion; atLeast: number; by: number };
  onPass?: { bonds: BondChange };
  onFail?: { herbs?: number; mark?: Mark; text: string };
}

/** O que uma escolha, ou quem decidiu na pausa pulada, provoca. */
export interface Deed {
  text: string;
  mark?: Mark;
  bonds?: BondChange;
  check?: Check;
  /** com `check`, a marca só vale se o dado passar */
  markNeedsSuccess?: boolean;
}

export interface DecisionOption extends Deed {
  id: string;
  label: string;
  /** ervas que a opção gasta (negativo) ou rende (positivo) */
  herbs?: number;
  /** quem tem a marca paga outro valor */
  herbsWith?: { mark: Mark; herbs: number };
  /** "X vai se lembrar disso": só onde o roteiro garante o retorno */
  remembers?: string;
}

export interface Decision {
  id: DecisionId;
  options: DecisionOption[];
  /** o que acontece se a pausa for pulada: nunca tira nada nem conta como escolha */
  skip: Deed & { decider?: 'brasa' | 'bram' };
  /** o vislumbre: com a lamparina acesa, e o que se vê sem ela */
  omen?: { lit: string; dark?: string };
}

/** quem fala no acampamento; a tela escolhe o retrato */
export type Speaker =
  'narrador' | 'agda' | 'brasa' | 'rapaz' | 'tome' | 'irma' | 'goblin' | 'bram' | 'nara' | 'grolm';

export interface DialogueLine {
  who: Speaker;
  text: string;
}

/** Um trecho que só entra para quem tem as marcas pedidas. */
export interface SceneExtra {
  when: MarkRule;
  lines: DialogueLine[];
  herbs?: number;
}

export interface SceneVariant {
  /** vale a primeira variante que combina; sem `when`, é o padrão */
  when?: MarkRule;
  lines: DialogueLine[];
  herbs?: number;
  /** só no chefe */
  boss?: { outcome: BossOutcome; mark?: Mark; decision?: DecisionId };
}

export interface FocusScene {
  focus: number;
  act: 'call' | 'crisis' | 'transformation' | 'results';
  title: string;
  variants: SceneVariant[];
  /** depois da variante, entram todos os que combinam */
  also?: SceneExtra[];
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

/** O final como está no roteiro, antes de escolher os trechos pelas marcas. */
export interface EndingScript extends Ending {
  also?: { when: MarkRule; lines: DialogueLine[]; bonds?: BondChange }[];
  bonds?: BondChange;
}

export interface RegionContent {
  tuning: {
    /** focos que fecham a região */
    length: number;
    /** Mestra Agda entrega com a carta, para a primeira escolha ser sempre possível */
    startingHerbs: number;
    startingBonds: Bonds;
    /** o que cabe na bolsa; nulo é sem limite */
    herbCap: number | null;
    potionCost: number;
    lampCost: number;
    potionSanity: number;
  };
  decisions: Partial<Record<DecisionId, Decision>>;
  scenes: FocusScene[];
  endings: Record<EndingId, EndingScript>;
  /** tudo o que o final das duas cadeiras pede; faltando algo, vale o da cadeira vazia */
  twoChairs: MarkRule[];
}
