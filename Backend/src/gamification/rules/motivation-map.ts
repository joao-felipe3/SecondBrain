// Mapa de motivação (Octalysis, itens 21 e 22): cada mecânica do jogo, o Core Drive que ela usa, se é White Hat
// (significado, progresso, criatividade: faz bem a longo prazo) ou Black Hat (escassez, imprevisibilidade, perda:
// funciona, mas cansa), a intensidade e como desligar. É dado versionado; a tela "Como o jogo funciona" o mostra.

export const MOTIVATION_MAP_VERSION = 2;

/** Os 8 Core Drives do Octalysis, na ordem do modelo. */
export const CORE_DRIVES = {
  1: 'Significado épico e chamado',
  2: 'Desenvolvimento e realização',
  3: 'Criatividade e feedback',
  4: 'Posse e propriedade',
  5: 'Influência social e pertencimento',
  6: 'Escassez e impaciência',
  7: 'Imprevisibilidade e curiosidade',
  8: 'Perda e evitação',
} as const;

export type CoreDrive = keyof typeof CORE_DRIVES;
export type Hat = 'white' | 'black';

/**
 * Lado do cérebro no Octalysis: Left Brain (2, 4, 6) é a motivação extrínseca (lógica, posse, cálculo); Right Brain
 * (3, 5, 7) é a intrínseca (criatividade, social, curiosidade). Os drives 1 e 8 ficam no eixo (topo e base), sem lado.
 */
export type BrainSide = 'left' | 'right' | 'both' | 'none';

const LEFT_DRIVES: readonly number[] = [2, 4, 6];
const RIGHT_DRIVES: readonly number[] = [3, 5, 7];

export function brainSide(drives: readonly CoreDrive[]): BrainSide {
  const left = drives.some((d) => LEFT_DRIVES.includes(d));
  const right = drives.some((d) => RIGHT_DRIVES.includes(d));
  if (left && right) return 'both';
  if (left) return 'left';
  if (right) return 'right';
  return 'none';
}

export interface MotivationMechanic {
  id: string;
  name: string;
  /** O que a mecânica faz, em uma frase. */
  description: string;
  drives: CoreDrive[];
  hat: Hat;
  intensity: 'low' | 'medium' | 'high';
  /** Como desligar ou reduzir (vazio se não precisa). */
  howToTurnOff: string;
  /** Onda da Fase 6 em que entrou, ou a fase que a trouxe depois. */
  wave: '0' | 'A' | 'B' | 'C' | 'D' | '6+' | '9' | '10' | '13' | '14';
}

export const MOTIVATION_MAP: readonly MotivationMechanic[] = [
  {
    id: 'xp-by-impact',
    name: 'XP por impacto',
    description: 'Tarefas difíceis, prioritárias e com foco real rendem mais que muitas triviais.',
    drives: [2],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: 'Pausar ou desligar a gamificação nas configurações.',
    wave: '0',
  },
  {
    id: 'level',
    name: 'Nível do aventureiro',
    description: 'O XP acumulado sobe o nível; cada nível pede um pouco mais que o anterior.',
    drives: [2, 4],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Pausar ou desligar a gamificação.',
    wave: 'A',
  },
  {
    id: 'coins',
    name: 'Moedas e recompensas reais',
    description:
      'Moedas ganhas no trabalho compram o que você gosta de fazer: você define a recompensa e o preço.',
    drives: [4, 3],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: 'Não cadastrar recompensas; as moedas só se acumulam.',
    wave: 'B',
  },
  {
    id: 'check-in',
    name: 'Check-in do dia',
    description:
      'Você marca se o dia está produtivo, neutro ou com distração, e o personagem reflete isso.',
    drives: [3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Basta não marcar; nada é perdido.',
    wave: 'A',
  },
  {
    id: 'hp',
    name: 'Vida (HP) com período de graça',
    description:
      'Prazos vencidos ou dias sem ação tiram um pouco de vida, só depois da graça. Nunca chega a zero. Tarefa guardada, pausada ou de projeto encerrado não cobra.',
    drives: [8],
    hat: 'black',
    intensity: 'low',
    howToTurnOff: 'Desligar “Penalidades leves” ou ligar o Modo Gentil.',
    wave: 'A',
  },
  {
    id: 'deep-focus',
    name: 'Multiplicador de foco profundo',
    description:
      'Tarefa com 3 ou mais pomodoros, ou um foco completo de 45 minutos, rende mais XP e moedas.',
    drives: [2],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: '“Bônus do foco profundo” em 0%.',
    wave: 'B',
  },
  {
    id: 'anti-noise',
    name: 'Aviso de ruído',
    description:
      'Muitas tarefas triviais seguidas rendem cada vez menos, com uma sugestão de tarefa profunda.',
    drives: [2],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'O retorno menor é parte da regra; o aviso some ao pausar o jogo.',
    wave: 'B',
  },
  {
    id: 'variable-reward',
    name: 'Bônus surpresa',
    description: 'De vez em quando uma conclusão rende um bônus, em faixas leve, média ou alta.',
    drives: [7],
    hat: 'black',
    intensity: 'medium',
    howToTurnOff: 'Nasce desligado: “Recompensas aleatórias” em “Desligado”.',
    wave: 'B',
  },
  {
    id: 'missions',
    name: 'Missões do dia e da semana',
    description: 'Sugestões tiradas do seu plano, nunca obrigatórias, com recompensa ao completar.',
    drives: [1, 2],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: 'Ignorar as missões; nada é perdido.',
    wave: 'C',
  },
  {
    id: 'streak',
    name: 'Sequência de dias (streak)',
    description:
      'Dias seguidos com alguma ação: tarefa, manutenção, foco ou trabalho sem cronômetro confirmado. Pode congelar em dias ruins.',
    drives: [2, 8],
    hat: 'black',
    intensity: 'low',
    howToTurnOff: 'Os congelamentos protegem a sequência; pausar o jogo a congela.',
    wave: 'C',
  },
  {
    id: 'small-wins',
    name: 'Modo vitórias pequenas',
    description: 'Depois de dias difíceis, oferece por um tempo missões fáceis com reforço maior.',
    drives: [2, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'É opt-in: só liga se você aceitar.',
    wave: 'C',
  },
  {
    id: 'achievements',
    name: 'Conquistas por evidência',
    description:
      'Medalhas por hábitos comprovados no seu histórico (focos, tarefas difíceis, constância).',
    drives: [2, 4],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Pausar ou desligar a gamificação.',
    wave: 'C',
  },
  {
    id: 'cycles',
    name: 'Ciclos e legado',
    description:
      'Encerrar com dignidade um projeto que não deu certo, guardando o que foi aprendido e o XP.',
    drives: [1, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'É uma escolha sua; nunca acontece sozinho.',
    wave: 'D',
  },
  {
    id: 'loot',
    name: 'Butim da missão',
    description:
      'Tarefa difícil, de marco ou de prevenção sempre rende um prêmio sorteado: item do herói, moedas ou XP.',
    drives: [4, 7],
    hat: 'black',
    intensity: 'medium',
    howToTurnOff: 'Não tem opção própria: só pausar ou desligar a gamificação.',
    wave: 'D',
  },
  {
    id: 'class',
    name: 'Classe',
    description:
      'Aventureiro, Mago, Ladino ou Guardião: cada classe rende um pouco mais num jeito de trabalhar. Dá para trocar uma vez por dia.',
    drives: [3, 4],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Ficar no Aventureiro, que não tem penalidade.',
    wave: '10',
  },
  {
    id: 'skills',
    name: 'Habilidades',
    description:
      'Cada nível dá um ponto, e a habilidade só abre com prova no seu histórico (missões profundas, Blocos Maker, dias com ação).',
    drives: [2, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Não gastar os pontos; nada é perdido.',
    wave: '10',
  },
  {
    id: 'boss-combat',
    name: 'Chefes',
    description:
      'O foco tira vida do chefe da missão. Parado por mais de 10 minutos depois de uma interrupção, ele se recupera aos poucos.',
    drives: [2, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff:
      'Modo Gentil: interromper deixa de tirar Sanidade. O chefe nunca mexe na tarefa nem no prazo.',
    wave: '10',
  },
  {
    id: 'adventure',
    name: 'Aventura',
    description:
      'Antes do foco você pode escolher uma quest; na pausa, o acampamento conta o que houve e pede uma ou duas decisões.',
    drives: [1, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Começar o foco sem quest. Pular a decisão segue o caminho seguro, sem punição.',
    wave: '10',
  },
  {
    id: 'anchor-combo',
    name: 'Combo de âncora',
    description:
      'A tarefa presa a uma âncora da rotina, feita logo depois dela, rende XP e moedas em dobro.',
    drives: [2],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: 'Não prender tarefas a âncoras.',
    wave: '9',
  },
  {
    id: 'rested-xp',
    name: 'XP de descanso',
    description: 'Dormir bem rende +50% de XP no dia. Dormir mal não tira nada.',
    drives: [2],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Desligar “XP de descanso”.',
    wave: '14',
  },
  {
    id: 'day-modes',
    name: 'Modos do dia',
    description:
      'Com a Energia abaixo da sua média, o Survival reduz o plano do dia para 60%; bem acima dela, o Berserk oferece 120%.',
    drives: [3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Desligar “Modos do dia (Berserk e Survival)”.',
    wave: '14',
  },
  {
    id: 'recovery',
    name: 'Quests de Recuperação',
    description:
      'Respirar ou caminhar devolve Sanidade e Energia, com um prêmio pequeno até 3 vezes por dia.',
    drives: [2, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Basta não fazer; nada é perdido.',
    wave: '14',
  },
  {
    id: 'durability',
    name: 'Durabilidade',
    description:
      'Sono, alimentação e ordem viram uma barra. Abaixo de 40, missões profundas rendem a metade do XP até você cuidar da base.',
    drives: [2, 8],
    hat: 'black',
    intensity: 'low',
    howToTurnOff: 'Nasce desligada: “Ativar Durabilidade”.',
    wave: '9',
  },
  {
    id: 'roguelite',
    name: 'Recuo ao Acampamento',
    description:
      'Com a Vida ou a Sanidade no fim, o herói volta com 70% e o chefe recupera 25%. Nível, XP, moedas e itens ficam.',
    drives: [8],
    hat: 'black',
    intensity: 'low',
    howToTurnOff: 'Nasce desligado: “Modo Roguelite”.',
    wave: '10',
  },
  {
    id: 'focus-contract',
    name: 'Contrato de foco',
    description:
      'Você combina um período de foco. Cumprir rende até 20 XP; sair antes tira 15% do XP ganho nas 2 horas seguintes.',
    drives: [2, 8],
    hat: 'black',
    intensity: 'medium',
    howToTurnOff:
      'Só existe se você assinar um. A emergência encerra na hora, e o Modo Gentil tira a perda.',
    wave: '13',
  },
  {
    id: 'source-lock',
    name: 'Trava das fontes',
    description:
      'Os sites e apps das suas recompensas ficam fechados durante o dia, e o passe comprado com moedas os abre por um tempo.',
    drives: [4, 6],
    hat: 'black',
    intensity: 'medium',
    howToTurnOff:
      'Nasce desligada e vence em 30 dias. A emergência abre tudo na hora; desligar vale a partir do dia seguinte.',
    wave: '6+',
  },
];

/** O mapa com o lado do cérebro calculado a partir dos drives (o que a API devolve). */
export function mechanicsWithBrain(map: readonly MotivationMechanic[] = MOTIVATION_MAP) {
  return map.map((m) => ({ ...m, brain: brainSide(m.drives) }));
}

/** Resumo do equilíbrio: quantas mecânicas são White Hat e quantas Black Hat. */
export function hatBalance(map: readonly MotivationMechanic[] = MOTIVATION_MAP) {
  return {
    white: map.filter((m) => m.hat === 'white').length,
    black: map.filter((m) => m.hat === 'black').length,
  };
}
