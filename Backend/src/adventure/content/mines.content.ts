import type { DialogueLine, RegionContent, Speaker, Storylet } from '../adventure.types';

// Região 2, as Minas da Veia Partida. O roteiro está em Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-MINAS.md (rascunho v1).
// Os números (minério, dados, custos) são de partida; o ganho do recurso saiu de simulação (20/12/2026).
// A numeração dos focos aqui é corrida: os dois achados ficam fora dela, como focos a mais.

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });
const tell = (text: string) => say('narrador', text);

const nara = { any: ['nara' as const] };
const noNara = { none: ['nara' as const] };
const goblinFriend = { any: ['fiapo' as const, 'grolm-livre' as const] };

const decisions: RegionContent['decisions'] = {
  support: {
    id: 'support',
    options: [
      {
        id: 'redo',
        label: 'Ajudar a refazer',
        mark: 'suporte-refeito',
        stock: -2,
        text: 'O suporte fica mais bonito, e Dorn devolve do mesmo jeito. A mineira agradece e volta a lixar.',
      },
      {
        id: 'ready',
        label: 'Dizer que está bom e levar você mesmo',
        mark: 'mineira-livre',
        enough: 1,
        remembers: 'A mineira vai se lembrar disso.',
        text: 'Você leva o suporte até o tubo. Dorn resmunga e aceita, de má vontade.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'mineira-livre',
      text: 'Bram pesa o suporte na mão, diz "serve" e leva ele mesmo.',
    },
  },
  paths: {
    id: 'paths',
    options: [
      {
        id: 'foreman',
        label: 'O caminho do Capataz',
        mark: 'caminho-capataz',
        text: 'Trilhos limpos, lamparinas acesas. Vocês seguem as setas pintadas.',
      },
      {
        id: 'goblin',
        label: 'O caminho do goblin',
        mark: 'caminho-goblin',
        check: {
          target: 9,
          onFail: { text: 'Vocês saem pelo outro lado, sujos e inteiros. Nada se perde.' },
        },
        text: 'O buraco baixo dá numa galeria que ninguém usa mais.',
        variants: [
          {
            when: 'fiapo',
            change: {
              check: undefined,
              stock: 2,
              text: 'Fiapo guia o caminho e aponta uma veia escondida. Vocês enchem os bolsos.',
            },
          },
        ],
      },
    ],
    skip: {
      decider: 'brasa',
      text: 'Brasa escolhe o buraco de gato. Vocês vão atrás.',
    },
    skipWhen: [
      { when: 'nara', change: { decider: 'nara', text: 'Nara escolhe o atalho e já vai na frente.' } },
    ],
  },
  clapper: {
    id: 'clapper',
    options: [
      {
        id: 'truth',
        label: 'Pedir com a verdade',
        mark: 'badalo-devolvido',
        removes: ['badalo-levado'],
        text: '"O sino toca por uma vila." Grolm olha para o badalo por um tempo e o entrega.',
      },
      {
        id: 'force',
        stock: 2,
        label: 'Tomar à força',
        mark: 'badalo-devolvido',
        markNeedsSuccess: true,
        removes: ['badalo-levado'],
        check: {
          target: 10,
          onFail: { mark: 'badalo-pendente', text: 'Grolm escapa com o badalo pela galeria.' },
        },
        text: 'Você toma o badalo. Grolm some no escuro sem olhar para trás.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'badalo-devolvido',
      removes: ['badalo-levado'],
      bonds: { bram: 1 },
      text: 'Bram senta no chão ao lado dele e espera. Depois de um tempo, Grolm entrega o badalo.',
    },
  },
  'clapper-again': {
    id: 'clapper-again',
    options: [
      {
        id: 'truth',
        label: 'Pedir com a verdade',
        mark: 'badalo-devolvido',
        removes: ['badalo-levado', 'badalo-pendente'],
        text: '"O sino toca por uma vila." Cansado, Grolm estende o badalo com as duas mãos.',
      },
    ],
    skip: { decider: 'bram', text: 'Bram deixa um pedaço de pão no chão e vocês seguem.' },
  },
  inspection: {
    id: 'inspection',
    options: [
      {
        id: 'help',
        label: 'Ajudar a refazer',
        stock: -3,
        bonds: { gloin: 1 },
        text: 'Vocês batem a couraça juntos. Ela sai boa, e Gloin sorri.',
      },
      {
        id: 'stop',
        label: 'Dizer "chega, Gloin"',
        enough: 1,
        text: 'Ele vira para você, furioso. Depois larga o martelo e se senta.',
      },
    ],
    skip: {
      decider: 'brasa',
      bonds: { gloin: 1 },
      text: 'Brasa salta no ombro dele e arranca o martelo com a pata. Gloin ri, e para.',
    },
  },
  commission: {
    id: 'commission',
    options: [
      {
        id: 'not-yours',
        label: '"A culpa não foi sua"',
        bonds: { gloin: 1 },
        text: 'Gloin respira fundo. Uma parte dele acredita.',
      },
      {
        id: 'you-knew',
        label: '"Você sabia"',
        bonds: { gloin: 2 },
        remembers: 'Gloin vai se lembrar disso.',
        text: 'Ele fica em silêncio. Depois assente: "Sabia."',
      },
    ],
    skip: {
      decider: 'bram',
      bonds: { gloin: 1 },
      text: 'Bram leva o pão de volta. Gloin vem, calado.',
    },
    skipWhen: [
      {
        when: 'nara',
        change: {
          decider: 'nara',
          text: 'Nara põe a mão no ombro dele sem dizer nada. Gloin vem, calado.',
        },
      },
    ],
  },
  rumor: {
    id: 'rumor',
    options: [
      {
        id: 'follow',
        label: 'Seguir o rumor da Pedra Sem Fim',
        mark: 'rumor-pedra',
        text: 'Gloin aponta uma galeria sem lamparinas. Vocês marcam o caminho.',
      },
      { id: 'pass', label: 'Seguir em frente', text: 'O rumor fica para outro dia.' },
    ],
    skip: { decider: 'gloin', text: '"Rumor não enche carrinho", diz Gloin, e segue.' },
  },
  ledger: {
    id: 'ledger',
    omen: {
      lit: 'A pena hesita sobre a última linha. A primeira página tem dono, e o fogo também.',
    },
    options: [
      {
        id: 'read',
        label: 'Ler a primeira página',
        mark: 'ordem-de-aldren',
        remembers: 'Isso será lembrado.',
        text: '"Faça até ficar perfeita. Não aceite de volta até eu mandar." Essa é a ordem que Dorn repete.',
      },
      {
        id: 'burn',
        label: 'Queimar o livro',
        mark: 'livro-queimado',
        remembers: 'Isso será lembrado.',
        text: 'A pena se quebra e, em algum lugar, Dorn grita. "Era a única prova do que eu fiz", diz Gloin.',
      },
      {
        id: 'enough',
        label: 'Escrever "Basta" na última linha',
        enough: 2,
        remembers: 'Isso será lembrado.',
        text: 'A pena para por um instante. Depois recomeça, mais devagar.',
      },
    ],
    skip: {
      decider: 'gloin',
      mark: 'ordem-de-aldren',
      text: 'Gloin lê a primeira página, arranca a folha da encomenda e a guarda no bolso.',
    },
  },
  stone: {
    id: 'stone',
    options: [
      {
        id: 'ready',
        label: 'Declarar a pedra pronta',
        mark: 'pedra-pronta',
        enough: 2,
        text: 'Você pega a pedra e diz: "Está pronta." O kobold chora um pouco, depois ri.',
      },
      {
        id: 'sand',
        label: 'Ajudar a lixar',
        mark: 'pedra-lixada',
        text: 'Vocês lixam juntos. A pedra fica mais lisa, e ele agradece.',
      },
    ],
    skip: {
      decider: 'brasa',
      text: 'Brasa derruba a pedra da mesa. O kobold sai correndo atrás dela, rindo.',
    },
  },
  mould: {
    id: 'mould',
    options: [
      {
        id: 'show',
        label: 'Mostrar a Gloin',
        mark: 'molde-gloin',
        bonds: { gloin: 1 },
        text: 'Ele lê as duas linhas e fica em silêncio por um longo tempo.',
      },
      {
        id: 'keep',
        label: 'Guardar o molde',
        mark: 'molde-guardado',
        text: 'Você põe o molde na mochila e não diz nada a ninguém.',
      },
    ],
    skip: {
      decider: 'gloin',
      mark: 'molde-gloin',
      text: 'Gloin lê as duas linhas e rasga a segunda. Depois, sem olhar para você, a cola de volta.',
    },
  },
  crucible: {
    id: 'crucible',
    options: [
      {
        id: 'break',
        label: 'Quebrar o cadinho de vez',
        mark: 'forja-apagada',
        remembers: 'Isso será lembrado.',
        text: 'Gloin quebra o cadinho com o martelo pequeno. Longe dali, a armadura para de se refazer.',
      },
      {
        id: 'forge',
        label: 'Reacender a fornalha e forjar a sua arma',
        mark: 'arma-forjada',
        stock: -5,
        remembers: 'Isso será lembrado.',
        text: 'Gloin forja a Lâmina Pronta num dia só. E a termina.',
      },
    ],
    skip: {
      decider: 'gloin',
      text: 'Gloin reacende a forja sem uma palavra e começa a bater. "Prático", diz Bram.',
    },
  },
};

const camp: Storylet[] = [
  {
    id: 'mines-nara-rails',
    when: nara,
    lines: [
      tell('Nara conta os trilhos com os dedos.'),
      say('nara', 'Eu queria que alguém me dissesse quando parar.'),
    ],
  },
  {
    id: 'mines-spared-silence',
    when: 'bram-poupado',
    lines: [tell('Bram não olha para você. Come em silêncio e sai primeiro de manhã.')],
  },
  {
    id: 'T1',
    lines: [
      say('bram', 'Anão mineiro conta em lamparinas. Uma, duas, três.'),
      say('bram', 'Pare em três. Três é um bom número para parar.'),
    ],
  },
  {
    id: 'T2',
    when: nara,
    bonds: { bram: 1, nara: 1 },
    lines: [
      tell('Nara desenha na terra o caminho até aqui, e para na metade.'),
      say('nara', 'Eu sempre desenhei de ida. Nunca de volta.'),
      say('bram', 'Então desenhe daqui para lá.'),
    ],
  },
  {
    id: 'T3',
    when: 'verdade-bram',
    bonds: { bram: 1 },
    lines: [
      tell('Bram parte o pão em quatro, por hábito, e olha para as três partes que sobram.'),
      say('bram', 'Obrigado por ter dito. Eu não saberia contar sozinho.'),
    ],
  },
  {
    id: 'T3-poupado',
    when: 'bram-poupado',
    lines: [
      tell('Bram parte o pão em quatro, por hábito, e olha para as três partes que sobram.'),
      say('bram', 'Quanto tempo, de verdade?'),
    ],
  },
];

export const MINES: RegionContent = {
  tuning: {
    length: 22,
    startingHerbs: 0,
    startingBonds: { bram: 2, nara: 2, gloin: 1 },
    herbCap: 6,
    potionCost: 3,
    lampCost: 3,
    potionSanity: 20,
    stock: { cap: 8, gather: [1, 2], hunt: [0, 1] },
    herbs: { gather: 0, hunt: 1 },
  },
  decisions,
  scenes: [
    {
      focus: 1,
      act: 'call',
      title: 'A bigorna no mapa',
      variants: [
        {
          lines: [
            tell('Na mesa do Saguão, o mapa tem um desenho novo, riscado em carvão: uma bigorna.'),
            say('bram', 'Armadura assim não se compra. Se faz.'),
            tell('Brasa já está na porta.'),
          ],
        },
      ],
      also: [
        {
          when: 'nara',
          lines: [
            say('nara', 'Eu vou na frente.'),
            say('bram', 'Não vai.'),
            tell('Ela ri, e vai ao lado dele.'),
          ],
        },
        { when: noNara, lines: [tell('Bram dobra a metade do mapa que tem e guarda no bolso.')] },
        {
          when: 'badalo-levado',
          lines: [say('agda', 'O sino toca pela metade. Dizem que o badalo foi para as minas.')],
        },
      ],
    },
    {
      focus: 2,
      act: 'call',
      title: 'A porta da inspeção',
      variants: [
        {
          when: 'fiapo',
          lines: [
            tell('A porta de ferro tem um carimbo no meio e um tubo de bronze que sobe pela rocha.'),
            say('dorn', 'NADA ENTRA SEM INSPEÇÃO. REFAÇA.'),
            tell('Uma portinha lateral abre: é Fiapo, com o pano vermelho no pescoço.'),
          ],
        },
        {
          when: 'grolm-livre',
          lines: [
            say('dorn', 'NADA ENTRA SEM INSPEÇÃO. REFAÇA.'),
            tell('Dois goblins da tribo de Grolm baixam as lanças e abrem passagem sem dizer nada.'),
          ],
        },
        {
          lines: [
            say('dorn', 'NADA ENTRA SEM INSPEÇÃO. REFAÇA.'),
            tell('Bram bate no carimbo com a palma, três vezes. A porta cede.'),
            say('bram', 'Anão sabe fechar. Anão não sabe trancar.'),
          ],
        },
      ],
    },
    {
      focus: 3,
      act: 'call',
      title: 'A mineira e o suporte',
      decision: 'support',
      variants: [
        {
          lines: [
            tell(
              'Uma mineira de barba trançada lixa um suporte de lamparina, o mesmo gesto, de novo e de novo.',
            ),
            say('mineira', 'Nove dias. Dorn devolve toda tarde, diz que falta um pouco.'),
            tell('Ao lado dela há uma pilha de suportes idênticos. Brasa cheira um: está perfeito.'),
          ],
        },
      ],
    },
    {
      focus: 4,
      act: 'call',
      title: 'Acampamento',
      pool: camp,
      variants: [
        {
          lines: [
            tell('Brasa dorme numa pedra morna.'),
            say('bram', 'Pegar o martelo é fácil. Largar é a parte difícil.'),
          ],
        },
      ],
    },
    {
      focus: 5,
      act: 'call',
      title: 'Dois caminhos',
      decision: 'paths',
      variants: [
        {
          lines: [
            tell(
              'A galeria se divide. À esquerda, trilhos limpos e setas pintadas: o caminho do Capataz.',
            ),
            tell('À direita, um buraco baixo com cheiro de goblin.'),
          ],
        },
      ],
    },
    {
      focus: 6,
      act: 'call',
      title: 'O que o caminho mostrou',
      variants: [
        {
          when: { answered: { decision: 'paths', options: ['foreman'] } },
          lines: [
            tell('No posto de inspeção há pilhas de peças refugadas, todas com o mesmo carimbo.'),
            say('bram', 'Ninguém aqui é preguiçoso.'),
          ],
        },
        {
          lines: [
            tell('Nas paredes da galeria velha, nomes de mineiros gravados e riscados.'),
            tell('Brasa para no mais fundo deles: uma letra G.'),
          ],
        },
      ],
    },
    {
      focus: 7,
      act: 'crisis',
      title: 'A veia partida',
      variants: [
        {
          lines: [
            tell(
              'A galeria termina num paredão com uma fenda no meio, e a mesma veia reluz dos dois lados.',
            ),
            say(
              'voz',
              'Quando a montanha tremeu, a veia se partiu. A mina inteira cava para juntar as metades.',
            ),
          ],
        },
      ],
      also: [{ when: 'nara', lines: [say('nara', 'Parece uma coisa que ninguém quer terminar.')] }],
      pool: [
        {
          id: 'T4',
          lines: [
            tell(
              'Ao pé da fenda, qualquer palavra volta mais devagar. "Está bom", você diz, só para testar.',
            ),
            say('voz', '…está bom… está… bom?'),
          ],
        },
        {
          id: 'T5',
          when: noNara,
          lines: [
            tell('Um carrinho nos trilhos, cheio de minério lascado sempre do mesmo jeito.'),
            say(
              'bram',
              'Quebraram para ver se estava inteiro por dentro. Estava, e quebraram o próximo também.',
            ),
          ],
        },
      ],
    },
    {
      focus: 8,
      act: 'crisis',
      title: 'Os goblins na galeria',
      variants: [
        {
          when: 'badalo-levado',
          fixed: true,
          decision: 'clapper',
          lines: [
            tell('Grolm está encurralado numa gruta, abraçado ao badalo.'),
            say('grolm', 'O homem mandou: leve o sino para a mina e deixe calado.'),
            say('grolm', 'O sino fazia ele sentir, e ele não queria sentir.'),
          ],
        },
        {
          when: 'grolm-livre',
          lines: [
            tell('A tribo de Grolm acampou numa galeria seca, e Grolm entrega a você um mapa.'),
            say('grolm', 'O homem de armadura saiu sem olhar para trás.'),
          ],
        },
        {
          lines: [
            tell('Um goblin mineiro mostra o caminho em troca de um pedaço de pão.'),
            say('goblin', 'Grolm? Sumiu, ou foi preso.'),
          ],
        },
      ],
      pool: [
        {
          id: 'T6',
          when: { none: ['fiapo', 'grolm-livre'] },
          lines: [
            tell('O goblin dobra o pão ao meio e dá a você metade.'),
            say(
              'goblin',
              'Meu amigo ficou do outro lado do paredão. Diz que o paredão ainda não fechou.',
            ),
          ],
        },
        {
          id: 'T7',
          when: goblinFriend,
          bonds: { bram: 1 },
          lines: [
            tell(
              'Goblins e mineiros dividem a galeria, com um risco de giz no chão. Um mineiro passa por cima.',
            ),
            say('goblin', 'Ele sempre passa. Hoje a gente deixou.'),
          ],
        },
      ],
    },
    {
      focus: 9,
      act: 'crisis',
      title: 'O martelo no escuro',
      variants: [
        {
          lines: [
            tell('Numa forja pequena, um anão grisalho martela uma couraça que nunca fica pronta.'),
            say('gloin', 'A inspeção é às nove. Preciso terminar.'),
            tell('Brasa se esfrega na bota dele. Ele quase sorri, e volta ao martelo.'),
          ],
        },
      ],
    },
    {
      focus: 10,
      act: 'crisis',
      title: 'A inspeção',
      decision: 'inspection',
      variants: [
        {
          lines: [
            tell('O sino de Dorn bate nove vezes, e Gloin ergue a couraça.'),
            say('dorn', 'AINDA NÃO. REFAÇA.'),
            tell('Gloin joga a peça na forja, sem uma palavra, e pega o martelo de novo.'),
          ],
        },
      ],
    },
    {
      focus: 11,
      act: 'crisis',
      title: 'O jantar nas galerias',
      variants: [
        {
          lines: [
            tell('Gloin divide pão com a guilda e gira um rebite de ferro entre os dedos.'),
            say('gloin', 'Fiz mil destes. Todos refeitos.'),
          ],
        },
      ],
      also: [
        {
          when: 'nara',
          lines: [say('gloin', 'Tem coisa que a gente carrega para não ter que decidir.')],
        },
      ],
      bonds: { gloin: 1 },
      pool: [
        {
          id: 'T8',
          bonds: { gloin: 1 },
          lines: [
            say('gloin', 'Este eu guardei porque achei bom, e não consegui refazer.'),
            say('gloin', 'Eu estava com fome, e a fome decidiu por mim.'),
          ],
        },
        {
          id: 'T9',
          when: { answered: { decision: 'inspection', options: ['help', 'stop'] } },
          bonds: { gloin: 1 },
          lines: [say('gloin', 'Eu consertaria a chaleira de vocês. Mas ela funciona.')],
          also: [
            {
              when: { answered: { decision: 'inspection', options: ['stop'] } },
              lines: [say('gloin', 'Ontem você me interrompeu. Hoje eu quase agradeço.')],
            },
          ],
        },
      ],
    },
    {
      focus: 12,
      act: 'crisis',
      title: 'A encomenda',
      decision: 'commission',
      variants: [
        {
          lines: [
            say(
              'gloin',
              'Fui eu que forjei a armadura do Cavaleiro. "Uma que não deixe sentir nada", ele pediu.',
            ),
            say(
              'gloin',
              'Fiz a armadura mais perfeita da minha vida. Depois disso, não consegui terminar mais nada.',
            ),
          ],
        },
      ],
    },
    {
      focus: 13,
      act: 'transformation',
      title: 'Gloin vem junto',
      variants: [
        {
          lines: [
            tell('Gloin deixa o martelo grande na forja e leva um menor no cinto.'),
            say('gloin', 'Para ter o que fazer com as mãos.'),
          ],
        },
      ],
      pool: [
        {
          id: 'T10',
          bonds: { bram: 1, gloin: 1 },
          lines: [
            say('gloin', 'Se eu começar a martelar sem motivo, me chamem.'),
            say('bram', 'Você vai ouvir de mim antes de ouvir de você.'),
          ],
        },
        {
          id: 'T11',
          bonds: { gloin: 1 },
          lines: [
            tell('Brasa pula no ombro de Gloin e arranca o capuz dele.'),
            say('gloin', 'Meu neto tinha um que fazia isso. Não o vejo desde que comecei a refazer.'),
          ],
        },
      ],
    },
    {
      focus: 14,
      act: 'transformation',
      title: 'A pilha dos refeitos',
      decision: 'rumor',
      lit: [
        tell(
          'Um livro aberto, a pena se movendo sozinha. A última linha diz "Refaça", e embaixo, "Basta".',
        ),
      ],
      variants: [
        {
          lines: [
            tell(
              'Uma câmara inteira de armaduras iguais, empilhadas até o teto. Todas perfeitas, todas rejeitadas.',
            ),
            say(
              'gloin',
              'Dizem que um kobold lixa a mesma pedra há três anos, numa galeria sem lamparinas.',
            ),
          ],
        },
      ],
      pool: [
        {
          id: 'T12',
          bonds: { gloin: 1 },
          lines: [
            tell('No topo da pilha, uma armadura do tamanho de uma criança.'),
            say(
              'gloin',
              'A primeira do aprendiz da guilda. Refiz tantas vezes que ele cresceu, e ela não serviu mais.',
            ),
            say('gloin', 'Aquele kobold da pedra sem fim me entenderia.'),
          ],
        },
        {
          id: 'T13',
          when: 'mineira-livre',
          lines: [
            say('mineira', 'Eu cheguei a pensar que era a última dessa fileira.'),
            say('mineira', 'Este suporte eu fiz primeiro. Estava bom desde o começo.'),
            say('gloin', 'E há quem lixe uma pedra há três anos, lá embaixo.'),
          ],
        },
      ],
    },
    {
      focus: 15,
      act: 'transformation',
      title: 'O Livro de Inspeção',
      decision: 'ledger',
      variants: [
        {
          lines: [
            tell(
              'Na mesa há um livro enorme. A cada nove horas a pena escreve o nome de uma peça, e REFAÇA.',
            ),
            tell('A primeira página está numa letra que você já viu na carta de Agda: a de Aldren.'),
          ],
        },
      ],
    },
    {
      focus: 16,
      act: 'transformation',
      title: 'A greve',
      variants: [
        {
          when: 'mineira-livre',
          fixed: true,
          lines: [
            tell(
              'Os mineiros largaram as ferramentas. A mineira do suporte está na frente, de braços cruzados.',
            ),
            say('mineira', 'Salvaram o meu dia, e o suporte era bom.'),
          ],
        },
        { lines: [tell('Os mineiros largaram as ferramentas na galeria, cansados.')] },
      ],
      pool: [
        {
          id: 'T14',
          lines: [
            tell('Os mineiros se sentam em fila. Brasa senta no meio deles.'),
            say('mineiro', 'Quando Dorn chamar nove horas, ninguém levanta. Vamos ver o que acontece.'),
          ],
        },
        {
          id: 'T15',
          bonds: { gloin: 1 },
          lines: [
            say('mineiro', 'Você faz a armadura mais perfeita da mina. Pode me ensinar a parar?'),
            say('gloin', 'Peça a eles. Eu ainda estou aprendendo.'),
          ],
        },
      ],
    },
    {
      focus: 17,
      act: 'results',
      title: 'Os portões da forja funda',
      variants: [
        {
          lines: [
            tell('Dois portões de ferro, com um único carimbo: um martelo apontado para baixo.'),
            say('gloin', 'É aqui que eu fiz.'),
            tell('Brasa não entra. Fica sentado do lado de fora, observando.'),
          ],
        },
      ],
      also: [
        {
          when: 'fiapo',
          lines: [tell('Fiapo aparece com três goblins de pá na mão e abre um segundo portão.')],
        },
      ],
    },
    {
      focus: 18,
      act: 'results',
      title: 'O que sobrou para trás',
      variants: [
        {
          when: 'badalo-pendente',
          fixed: true,
          decision: 'clapper-again',
          lines: [tell('Grolm reaparece, cansado, o badalo debaixo do braço.')],
        },
        { lines: [tell('Uma pausa curta. Gloin gira o rebite e o guarda.')] },
      ],
      also: [
        { when: 'nara', lines: [say('nara', 'Dezessete passos. Não vou na frente.')] },
        { when: 'bram-poupado', lines: [tell('Bram está calado há três galerias.')] },
      ],
      pool: [
        {
          id: 'T16',
          bonds: { gloin: 1, bram: 1 },
          lines: [
            say('gloin', 'Quem estiver mais perto da forja, quando acabar, leva o rebite.'),
            say('bram', 'Eu levo.'),
          ],
        },
        {
          id: 'T17',
          when: { enough: 2 },
          lines: [
            tell('A galeria cheira a metal quente, mas não há fogo.'),
            say('gloin', 'Ela não precisa de lenha. Precisa de alguém que diga que acabou.'),
          ],
        },
        {
          id: 'T18',
          when: nara,
          bonds: { nara: 1, bram: 1 },
          lines: [
            say('nara', 'Eu não vou na frente. Fico atrás de você, onde devia ter ficado.'),
            tell('Bram ri.'),
          ],
        },
      ],
    },
    {
      focus: 19,
      act: 'results',
      title: 'O que Dorn guarda',
      lit: [tell('Uma bigorna fria. Uma mão pequena ainda aperta um martelo sobre ela.')],
      variants: [
        {
          lines: [
            tell('Do alto de uma passarela se vê a forja de Dorn, apagada há anos.'),
            tell('No cadinho, sem fogo nenhum, a armadura do Cavaleiro derrete e se refaz.'),
          ],
        },
      ],
      pool: [
        {
          id: 'T19',
          bonds: { gloin: 1 },
          lines: [
            say('dorn', 'Quase, quase, quase.'),
            say('gloin', 'É a voz que eu uso quando estou sozinho.'),
          ],
        },
        {
          id: 'T20',
          when: { none: ['fiapo', 'grolm-livre'] },
          lines: [
            say('bram', 'Dá para contar as emendas dos trilhos. Seis, sete.'),
            say('bram', 'Não são anos. São ordens.'),
          ],
        },
        {
          id: 'T21',
          when: goblinFriend,
          lines: [
            tell('Um goblin desenha no chão um mapa de giz que termina numa porta lateral da forja.'),
            say('goblin', 'Dorn nunca fecha essa porta. Ninguém disse a ele que ela existe.'),
          ],
        },
      ],
    },
    {
      focus: 20,
      act: 'results',
      title: 'Dorn, o Capataz de Ferro',
      boss: true,
      variants: [
        {
          when: 'livro-queimado',
          boss: { outcome: 'forgot' },
          lines: [
            say('dorn', 'O que eu estava fazendo?'),
            tell('A luta é curta. Gloin o leva para sentar ao lado da bigorna.'),
          ],
        },
        {
          when: { any: ['ordem-de-aldren'], enough: 3 },
          boss: { outcome: 'accepted' },
          lines: [
            say('gloin', 'Está bom.'),
            say('dorn', '…quase. Está bom.'),
            tell('A marreta desce até o chão.'),
          ],
        },
        {
          boss: { outcome: 'defeated' },
          lines: [
            tell('Um anão largo, de armadura enferrujada, ergue a marreta.'),
            say('dorn', 'Quase.'),
            tell('Ele cai sem ressentimento, ainda repetindo a ordem. O cadinho continua brilhando.'),
          ],
        },
      ],
      also: [
        {
          when: 'mineira-livre',
          lines: [tell('Os mineiros ficam na porta da forja, de braços cruzados.')],
        },
        {
          when: 'pedra-pronta',
          lines: [
            tell('O kobold atravessa a forja correndo e mostra a pedra a Dorn.'),
            say('dorn', 'Pronta.'),
          ],
        },
        { when: 'grolm-livre', lines: [tell('A tribo de Grolm derruba a coluna que prendia Gloin.')] },
        {
          when: 'fiapo',
          lines: [tell('Fiapo mostra o caminho de volta quando a forja começa a tremer.')],
        },
      ],
    },
    {
      focus: 21,
      act: 'results',
      title: 'A bigorna',
      decision: 'crucible',
      variants: [
        {
          lines: [
            tell('A fornalha continua fria, mas no cadinho a armadura ainda se refaz, aos poucos.'),
            say('gloin', 'Posso quebrar o cadinho. Ou posso acender a fornalha e fazer outra coisa.'),
          ],
        },
      ],
      also: [
        {
          when: { answered: { decision: 'commission', options: ['you-knew'] } },
          lines: [say('gloin', 'Você me disse a verdade. Eu também vou dizer a ela.')],
        },
        {
          when: { answered: { decision: 'commission', options: ['not-yours'] } },
          lines: [say('gloin', 'Se não foi culpa minha, por que eu ainda estou aqui?')],
        },
      ],
    },
    {
      focus: 22,
      act: 'results',
      title: 'A chaleira',
      variants: [
        {
          lines: [
            tell('Gloin volta ao Saguão. A forja do canto é dele.'),
            tell('O primeiro objeto que ele termina de uma vez é uma chaleira.'),
          ],
        },
      ],
    },
  ],
  sides: [
    {
      id: 'pedra-sem-fim',
      after: 15,
      when: 'rumor-pedra',
      steps: [
        {
          title: 'A Pedra Sem Fim',
          decision: 'stone',
          lines: [
            tell('Num canto sem lamparinas, um kobold minúsculo lixa uma pedra lisa como um ovo.'),
            say('kobold', 'Três anos. Quase.'),
          ],
        },
        {
          title: 'A Pedra Sem Fim',
          lines: [tell('Na volta, o som da lixa já não se ouve de longe como antes.')],
        },
      ],
    },
    {
      id: 'molde-partido',
      after: 17,
      needsLamp: true,
      steps: [
        {
          title: 'O Molde Partido',
          decision: 'mould',
          lines: [
            tell(
              'Atrás de uma bancada, meio enterrado em cinza, um molde de ferro da armadura do Cavaleiro.',
            ),
            tell('Dentro, gravado à faca: "Que não deixe sentir nada. — A."'),
            tell('E mais abaixo, miúdo: "E que alguém volte para tirá-la."'),
          ],
        },
        {
          title: 'O Molde Partido',
          lines: [tell('Gloin passa o polegar pelo molde, sobre a linha menor.')],
        },
        {
          title: 'O Molde Partido',
          lines: [say('gloin', 'Alguém vai ter que voltar por ele.')],
        },
      ],
    },
  ],
  endings: {
    anvil: {
      id: 'anvil',
      companions: ['bram', 'gloin'],
      title: 'A bigorna',
      relic: 'O Rebite',
      hook: 'No Pântano, alguém prometeu entregar uma carta e nunca entregou.',
      lines: [tell('Gloin põe o rebite na mesa do Saguão.')],
      also: [
        { when: 'forja-apagada', lines: [tell('O rebite está frio.')] },
        { when: { none: ['forja-apagada'] }, lines: [tell('O rebite está morno.')] },
        {
          when: { any: ['ordem-de-aldren', 'molde-gloin'] },
          lines: [tell('Ao lado da forja, ele guarda a folha da encomenda, sem emoldurar.')],
        },
        {
          when: 'badalo-devolvido',
          lines: [tell('Em Orvalho, o sino toca inteiro pela primeira vez em três anos.')],
        },
        { when: 'livro-queimado', lines: [tell('Dorn, ao lado de Gloin, aprende a rir de piadas.')] },
      ],
    },
  },
  endingOrder: [{ id: 'anvil', needs: [] }],
};
