// Os capítulos do passeio: cada um se oferece na primeira visita à sua área e pode ser revisto nos Ajustes.
// As falas descrevem o que o app faz; ao mudar uma função, mude a fala junto.

export interface ChapterStep {
  text: string;
  /** A fala no computador, quando o caminho é outro. */
  desktop?: string;
  /** A sala de que a fala trata: fora dela, o balão oferece ir. */
  route?: string;
  /** Onde pôr o aro, em ordem de preferência. */
  targets?: string[];
}

export interface Chapter {
  id: string;
  title: string;
  mood: 'wave' | 'read' | 'tea' | 'party';
  /** Onde o Foguinho se oferece: nestas salas, com o relógio andando ou com a ficha do herói aberta. */
  rooms?: string[];
  when?: 'focus' | 'hero';
  steps: ChapterStep[];
}

const MORE = '[aria-controls="phone-more"]';

export const CHAPTERS: Chapter[] = [
  {
    id: 'missoes',
    title: 'Missões a fundo',
    mood: 'read',
    rooms: ['/tasks'],
    steps: [
      {
        route: '/tasks',
        targets: ['[data-tour="novo-contrato"]', '[data-tour="criar"]'],
        text: 'Há três tipos de contrato. Missão é o trabalho que acaba. Manutenção é o que só precisa se manter em ordem. Hábito é o que se repete.',
      },
      {
        route: '/tasks',
        text: 'No formulário dá para pôr prazo, uma checklist de passos e um lembrete com dia e hora, que avisa mesmo com o app fechado.',
      },
      {
        route: '/tasks',
        text: 'São três colunas: contratos, em combate (no máximo três) e vitórias. Deslize o contrato ou use os três pontinhos para mudar de coluna.',
        desktop:
          'São três colunas: Abertos, Em Andamento (no máximo três) e Cumpridas. Arraste o cartão de uma para outra.',
      },
      {
        route: '/tasks',
        targets: ['[aria-label="Buscar e filtrar os contratos"]'],
        text: 'Aqui você busca e filtra os contratos, por projeto, tipo e prioridade.',
      },
      {
        route: '/tasks',
        targets: ['[aria-label="Um dia e lixeira"]'],
        text: 'Apagou sem querer? A lixeira guarda por 30 dias. Aqui também fica o “Um dia”, para o que não é para agora.',
      },
    ],
  },
  {
    id: 'foco',
    title: 'Foco',
    mood: 'tea',
    when: 'focus',
    steps: [
      {
        text: 'Na tela de foco ficam só o relógio e a tarefa. Embaixo dá para pausar, parar, sair ou dizer que terminou.',
      },
      {
        targets: ['[data-tour="criar"]'],
        text: 'Também dá para focar sem missão: com o relógio parado, toque no + e em Relógio de Foco.',
        desktop: 'Também dá para focar sem missão, pelo botão Foco no canto da tela.',
      },
      {
        text: 'Veio uma ideia no meio? Anote pela Anotação rápida, no +, e ela espera na Caixa de Descarga sem você sair do foco.',
        desktop:
          'Veio uma ideia no meio? O botão Descarga (ou Ctrl+Shift+B) guarda sem você sair do foco.',
      },
      {
        text: 'O tempo do foco e das pausas se ajusta em Ajustes, na parte Prazos e foco.',
      },
    ],
  },
  {
    id: 'planejar',
    title: 'Planejar o dia',
    mood: 'read',
    rooms: ['/day', '/calendar'],
    steps: [
      {
        route: '/day',
        text: 'O Gabinete mostra a linha do tempo de hoje. “Distribuir dia” encaixa as missões nas horas livres.',
      },
      {
        route: '/day',
        text: 'No fim, “Encerrar o dia” fecha a conta do que andou.',
      },
      {
        route: '/calendar',
        targets: ['a[href="/calendar"]'],
        text: 'A Agenda junta os prazos, os vencimentos e os compromissos, por mês ou por semana.',
      },
      {
        targets: [MORE],
        text: 'Uma vez por semana, a Revisão (em Mais) passa pelo que foi feito, pelos atrasados e pelas ideias soltas, e você escolhe as prioridades.',
        desktop:
          'Uma vez por semana, aperte R para a Revisão: o que foi feito, os atrasados, as ideias soltas e as prioridades.',
      },
    ],
  },
  {
    id: 'organizar',
    title: 'Organizar',
    mood: 'read',
    rooms: ['/projects'],
    steps: [
      {
        route: '/projects',
        text: 'Aqui é a Biblioteca: cada projeto é um livro, com etapas e prazo.',
      },
      {
        route: '/projects',
        text: 'Ao criar um projeto, a IA pode conversar para clarear o objetivo e sugerir as tarefas. Você decide o que fica.',
      },
      {
        route: '/projects',
        targets: ['.library-notes'],
        text: 'As notas ficam na Biblioteca e também em Mais, em Nova nota.',
        desktop: 'As notas abrem pela Biblioteca ou pela tecla N, de qualquer sala.',
      },
      {
        targets: [MORE],
        text: 'Para achar qualquer coisa, use Buscar, em Mais: tarefas, projetos e notas.',
        desktop: 'Para achar qualquer coisa, aperte / ou Ctrl+K: tarefas, projetos e notas.',
      },
    ],
  },
  {
    id: 'acompanhar',
    title: 'Acompanhar você',
    mood: 'wave',
    when: 'hero',
    steps: [
      {
        text: 'Aqui é a sua ficha: o que há para hoje, como o corpo está e os alertas. Ela existe mesmo com o jogo desligado.',
      },
      {
        targets: [MORE],
        text: 'A Vigília, em Mais, mostra o que merece atenção. Ela observa, não dá nota.',
        desktop: 'A Torre de Vigília mostra o que merece atenção. Ela observa, não dá nota.',
      },
      {
        targets: [MORE],
        text: 'Em Ajustes ficam os avisos, o Guardião, que cobre distrações enquanto o relógio roda, e o sono e os passos vindos do celular.',
        desktop:
          'Nos Ajustes ficam os avisos e o Guardião, que cobre distrações enquanto o relógio roda.',
      },
      {
        text: 'Vai viajar ou adoeceu? Marque a Ausência nos Ajustes: nesses dias nada vence nem cobra.',
      },
    ],
  },
  {
    id: 'jogo',
    title: 'O jogo',
    mood: 'party',
    rooms: ['/shop', '/chronicles', '/evolution', '/city'],
    steps: [
      {
        text: 'O jogo só acompanha: XP e moedas vêm do que você faz de verdade. Dá para desligar em Ajustes, na parte Jogo.',
      },
      {
        route: '/shop',
        text: 'Na Taverna as moedas viram recompensas que você mesmo cadastra, e há um canto para descansar.',
      },
      {
        route: '/chronicles',
        text: 'Nas Crônicas fica o que aconteceu, dia a dia, e o Bardo conta a história.',
      },
      {
        route: '/evolution',
        text: 'Na Evolução você vê como foco, tarefas e distrações mudaram com o tempo.',
      },
      {
        route: '/city',
        text: 'O mapa de Athenodora leva à Academia, ao Mercado e à Casa do Herói.',
      },
    ],
  },
];
