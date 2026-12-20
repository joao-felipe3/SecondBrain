// Tipos da Aventura (Fase 10). As regras são puras: o dado entra como função para os testes o fixarem.

export type QuestKind = 'gather' | 'hunt';
export type RegionId = 'forest' | 'mines' | 'swamp' | 'ruins' | 'salao';

/** as fitas do Pântano: promessas que o herói leva no pulso */
export type RibbonId = 'sapo' | 'chama' | 'nara';
export type RibbonState = 'active' | 'kept' | 'loose';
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
  | 'grolm-preso'
  // Minas
  | 'mineira-livre'
  | 'badalo-devolvido'
  | 'badalo-pendente'
  | 'ordem-de-aldren'
  | 'livro-queimado'
  | 'pedra-pronta'
  | 'rumor-pedra'
  | 'molde-gloin'
  | 'molde-guardado'
  | 'forja-apagada'
  | 'suporte-refeito'
  | 'caminho-capataz'
  | 'caminho-goblin'
  | 'pedra-lixada'
  | 'arma-forjada'
  // Pântano
  | 'fita-sapo'
  | 'chama-seguida'
  | 'emboscada-negociada'
  | 'nara-resgatada'
  | 'promessa'
  | 'fitas-soltas'
  | 'carta-entregue'
  | 'carta-guardada'
  | 'rumor-barqueiro'
  | 'fita-de-lio'
  | 'pedagio-pago'
  | 'atalho-provado'
  | 'sapos-surpreendidos'
  | 'desvio-tome'
  | 'trato-quebrado'
  | 'fitas-com-morga'
  // Ruínas
  | 'armadura-lembrada'
  | 'pagina'
  | 'sino-guardado'
  | 'cancao-verdade'
  | 'cancao-esperanca'
  | 'esquecer-aceito'
  | 'rosto-de-lio'
  | 'partitura-achada'
  | 'portico-aldren'
  | 'armadura-derrubada'
  | 'livro-tomado'
  | 'cronica-heroica'
  | 'sino-usado'
  | 'estatua-deixada'
  // Salão Vazio
  | 'estandarte-levado'
  | 'nara-fica'
  | 'resposta-lio'
  | 'resposta-aldren'
  | 'manto-de-lio'
  | 'mao-estendida'
  | 'final-inteiro'
  | 'final-rachado'
  | 'final-desarmado'
  | 'nara-voltou'
  // lugares que se abrem com uma relíquia
  | 'semente-plantada'
  | 'semente-guardada'
  | 'forja-acesa'
  | 'forja-em-paz'
  | 'nomes-lidos'
  | 'nomes-guardados'
  | 'coro-cantado'
  | 'coro-calado'
  | 'lareira-acesa'
  | 'lareira-apagada';
export type DecisionId =
  | 'scout'
  | 'trap'
  | 'bridge'
  | 'voice'
  | 'grolm'
  | 'support'
  | 'paths'
  | 'clapper'
  | 'inspection'
  | 'commission'
  | 'ledger'
  | 'rumor'
  | 'stone'
  | 'mould'
  | 'crucible'
  | 'clapper-again'
  | 'toll'
  | 'collect-big'
  | 'collect-small'
  | 'wisp'
  | 'ambush'
  | 'guilt'
  | 'shore'
  | 'ferry'
  | 'ferry-rumor'
  | 'korga-ribbon'
  | 'ribbons'
  | 'lio'
  | 'letter'
  | 'portico'
  | 'armor'
  | 'book'
  | 'restore'
  | 'page'
  | 'wall'
  | 'bell'
  | 'song'
  | 'scribe'
  | 'statue'
  | 'score'
  | 'banner'
  | 'chair'
  | 'answer'
  | 'mirror'
  | 'speaker'
  | 'helm'
  | 'mantle'
  | 'place-fenda'
  | 'place-forja'
  | 'place-sino'
  | 'place-coro'
  | 'place-lareira';
export type Companion = 'nara' | 'bram' | 'gloin' | 'korga' | 'pip' | 'arquivista' | 'ivo';
export type EndingId =
  'two-chairs' | 'empty-chair' | 'anvil' | 'ribbon' | 'quill' | 'whole' | 'cracked' | 'disarmed';

/** degraus de 0 (Distante) a 4 (Inseparável); a tela mostra o nome, nunca o número */
export type Bonds = Record<'nara' | 'bram', number> &
  Partial<Record<'gloin' | 'korga' | 'pip' | 'arquivista' | 'ivo', number>>;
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
  /** o lugar antigo que está sendo visitado; a trilha da região espera */
  outing?: string | null;
  /** quantas cenas de cada lugar já foram vistas */
  places?: Record<string, number>;
  /** quantas vezes "O Retorno" já contou para o Eco (até 2) */
  returns?: number;
  /** ausente é a Floresta */
  region?: RegionId;
  /** o recurso próprio da região: minério nas Minas, junco no Pântano */
  stock?: number;
  /** "Palavra": qualidade oculta do Pântano, de 0 a 4, nunca desce */
  word?: number;
  /** "Lembrança": qualidade oculta das Ruínas, de 0 a 4, nunca desce */
  memory?: number;
  ribbons?: Partial<Record<RibbonId, RibbonState>>;
  /** "Bastante": qualidade oculta das Minas, de 0 a 4, nunca desce */
  enough?: number;
  /** o que foi respondido em cada decisão; nulo é a pausa pulada */
  answers?: Partial<Record<DecisionId, string | null>>;
  /** cenas sorteadas que já saíram, para não repetir */
  seen?: string[];
  /** achado em andamento: fica fora da contagem de focos da região */
  side?: { id: string; step: number } | null;
}

/**
 * Uma marca só, ou um conjunto de condições: ao menos uma de `any`, nenhuma de `none`, o Bastante mínimo, ou a resposta
 * dada a uma decisão.
 */
export type MarkRule =
  | Mark
  | {
      any?: Mark[];
      all?: Mark[];
      memory?: number;
      /** Eco de Aldren mínimo (Salão Vazio) */
      echo?: number;
      /** ao menos um destes com o laço no degrau pedido ou acima */
      bond?: { any: Companion[]; atLeast: number };
      none?: Mark[];
      enough?: number;
      word?: number;
      /** fitas nesse estado; sem `id`, vale qualquer uma */
      ribbons?: { id?: RibbonId; state: RibbonState }[];
      /** quantas fitas ainda estão no pulso, no mínimo */
      active?: number;
      /** quantas fitas no pulso, no máximo */
      maxActive?: number;
      answered?: { decision: DecisionId; options: string[] };
    };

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
  /** quanto o Bastante sobe */
  enough?: number;
  /** marcas que a escolha apaga */
  removes?: Mark[];
  /** recurso da região que rende (positivo) ou custa (negativo) */
  stock?: number;
  /** quanto a Lembrança sobe */
  memory?: number;
  /** promete: a fita vai para o pulso */
  ribbon?: RibbonId;
  /** cumpre: a fita sai do pulso e a Palavra sobe */
  keeps?: RibbonId[];
  /** desata sem cumprir; não custa nada */
  loosens?: RibbonId;
  /** abre o achado ou contrato de vários focos com este id */
  starts?: string;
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
  /** sem a condição, a opção nem aparece */
  when?: MarkRule;
  /** quem tem a condição recebe a opção com estas diferenças */
  variants?: { when: MarkRule; change: Partial<Omit<DecisionOption, 'id' | 'variants'>> }[];
}

export interface Decision {
  id: DecisionId;
  options: DecisionOption[];
  /** decisão importante: a tela avisa e pede confirmação antes de deixar passar (AV39) */
  weighty?: boolean;
  /** o que acontece se a pausa for pulada: nunca tira nada nem conta como escolha */
  skip: Deed & { decider?: Decider };
  /** quem decide muda conforme a condição; vale a primeira que combinar */
  skipWhen?: { when: MarkRule; change: Partial<Deed & { decider?: Decider }> }[];
  /** o vislumbre: com a lamparina acesa, e o que se vê sem ela */
  omen?: { lit: string; dark?: string };
}

export type Decider = 'brasa' | 'bram' | 'nara' | 'gloin' | 'korga' | 'pip' | 'arquivista' | 'ivo';

/** quem fala no acampamento; a tela escolhe o retrato */
export type Speaker =
  | 'narrador'
  | 'agda'
  | 'brasa'
  | 'rapaz'
  | 'tome'
  | 'irma'
  | 'goblin'
  | 'bram'
  | 'nara'
  | 'grolm'
  | 'gloin'
  | 'dorn'
  | 'mineira'
  | 'mineiro'
  | 'kobold'
  | 'voz'
  | 'fiapo'
  | 'korga'
  | 'pip'
  | 'morga'
  | 'sapo'
  | 'barqueiro'
  | 'fogo'
  | 'arquivista'
  | 'ivo'
  | 'portico'
  | 'escriba'
  | 'aldren'
  | 'lio';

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
  /** decisão que só esta variante abre */
  decision?: DecisionId;
  /** cena obrigatória: vence o sorteio */
  fixed?: boolean;
  /** o que acontece só por a cena ser contada, sem escolha */
  deed?: Pick<Deed, 'keeps' | 'bonds' | 'mark'>;
}

/** Cena de trilha: entra no sorteio do espaço quando a condição vale, e não se repete. */
export interface Storylet {
  id: string;
  when?: MarkRule;
  lines: DialogueLine[];
  also?: SceneExtra[];
  bonds?: BondChange;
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
  /** alternativas sorteadas com a cena padrão */
  pool?: Storylet[];
  /** o que só a lamparina acesa mostra */
  lit?: DialogueLine[];
  /** laços que a cena padrão mexe */
  bonds?: BondChange;
}

/** Um achado: focos a mais, opcionais, entre dois focos da região. */
export interface SideQuest {
  id: string;
  /** começa no foco seguinte a este, se a condição valer */
  after: number;
  when?: MarkRule;
  /** só com a lamparina acesa */
  needsLamp?: boolean;
  steps: {
    title: string;
    lines: DialogueLine[];
    also?: SceneExtra[];
    decision?: DecisionId;
    deed?: Pick<Deed, 'keeps' | 'bonds' | 'mark'>;
  }[];
}

export type BossOutcome =
  | 'surrendered'
  | 'defeated'
  | 'fled-with-clapper'
  | 'fled'
  | 'forgot'
  | 'accepted'
  | 'yielded'
  | 'remembered'
  | 'whole'
  | 'cracked'
  | 'disarmed';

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
  /** fica gravado na campanha: a temporada 2 lê qual foi o final */
  mark?: Mark;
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
    /** o recurso próprio da região; sem isto o saque é só erva */
    stock?: { cap: number; gather: [number, number]; hunt: [number, number] };
    /** substitui o saque de erva padrão */
    herbs?: { gather: number; hunt: number };
  };
  decisions: Partial<Record<DecisionId, Decision>>;
  scenes: FocusScene[];
  endings: Partial<Record<EndingId, EndingScript>>;
  /** vale o primeiro cujas condições todas se cumpram; o último não pede nada */
  endingOrder: { id: EndingId; needs: MarkRule[] }[];
  sides?: SideQuest[];
  /** uma visita que chega sozinha no acampamento, `after` focos depois do fim; acontece uma vez, pela marca */
  visit?: { after: number; when: MarkRule; mark: Mark; title: string; lines: DialogueLine[] };
}

/** Um canto de uma região antiga que só abre com a relíquia de outra, terminada depois. */
export interface Place {
  id: string;
  region: RegionId;
  /** a região cuja relíquia abre o lugar */
  key: RegionId;
  title: string;
  /** o que se sabe dele enquanto está fechado */
  locked: string;
  /** um foco por cena */
  steps: { lines: DialogueLine[]; decision?: DecisionId; also?: SceneExtra[] }[];
}
