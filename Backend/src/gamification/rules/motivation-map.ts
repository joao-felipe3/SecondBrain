// Mapa de motivação (Octalysis, itens 21 e 22): cada mecânica do jogo, o Core Drive que ela usa, se é White Hat
// (significado, progresso, criatividade: faz bem a longo prazo) ou Black Hat (escassez, imprevisibilidade, perda:
// funciona, mas cansa), a intensidade e como desligar. É dado versionado; a tela "Como o jogo funciona" o mostra.

export const MOTIVATION_MAP_VERSION = 1;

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
  /** Onda do plano em que entra. */
  wave: '0' | 'A' | 'B' | 'C' | 'D';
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
    description: 'Moedas ganhas no trabalho compram recompensas que você mesmo define.',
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
      'Prazos vencidos ou dias sem ação tiram um pouco de vida, só depois da graça. Nunca chega a zero.',
    drives: [8],
    hat: 'black',
    intensity: 'low',
    howToTurnOff: 'Desligar as penalidades ou ligar o modo Gentil.',
    wave: 'A',
  },
  {
    id: 'deep-focus',
    name: 'Multiplicador de foco profundo',
    description: 'Pomodoros completos numa mesma tarefa valem mais que trocar de tarefa toda hora.',
    drives: [2],
    hat: 'white',
    intensity: 'medium',
    howToTurnOff: 'Peso do foco em 0% nas configurações.',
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
    howToTurnOff: 'Faixa "desligado" (o padrão).',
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
    description: 'Dias seguidos com pelo menos uma conclusão ou foco. Pode congelar em dias ruins.',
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
    name: 'Loot de conhecimento',
    description:
      'Ao concluir algo difícil, guardar um pacote (nota e passos) que vira modelo reutilizável.',
    drives: [4, 3],
    hat: 'white',
    intensity: 'low',
    howToTurnOff: 'Basta recusar a oferta.',
    wave: 'D',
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
