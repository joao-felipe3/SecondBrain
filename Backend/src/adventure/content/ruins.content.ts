import type { DialogueLine, MarkRule, RegionContent, Speaker, Storylet } from '../adventure.types';

// Região 4, as Ruínas do Coro Mudo. O roteiro está em Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-RUINAS.md (rascunho v1).
// O ganho de páginas saiu de simulação (20/12/2026); dados e custos são os de partida.

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });
const tell = (text: string) => say('narrador', text);

const nara: MarkRule = { any: ['nara', 'nara-resgatada'] };
const lio: MarkRule = 'fita-de-lio';
const noLio: MarkRule = { none: ['fita-de-lio'] };

/** uma cena sorteada de uma fala só, com o que ela mexe nos laços */
const stray = (
  id: string,
  lines: DialogueLine[],
  extra: Pick<Storylet, 'when' | 'bonds'> = {},
): Storylet => ({ id, lines, ...extra });

const passage = (id: string, label: string, text: string) => ({
  id,
  label,
  stock: -3,
  memory: 1,
  text,
});

const decisions: RegionContent['decisions'] = {
  portico: {
    id: 'portico',
    options: [
      {
        id: 'aldren',
        label: 'Dizer "Aldren"',
        mark: 'portico-aldren',
        text: 'O pórtico se abre devagar. "Esse eu guardei. Ninguém o chamou de volta."',
      },
      {
        id: 'lio',
        label: 'Dizer "Lio"',
        when: lio,
        memory: 1,
        bonds: { pip: 1 },
        text: 'O pórtico treme e abre de uma vez. Uma luz atravessa o pátio até a estátua pequena.',
      },
      {
        id: 'bram',
        label: 'Dizer "Bram"',
        bonds: { bram: 1 },
        text: 'Ele se abre. Bram olha para você, sem saber o que dizer.',
      },
      {
        id: 'korga',
        label: 'Dizer "Korga"',
        bonds: { korga: 1 },
        text: 'Ele se abre. Korga olha para você, sem saber o que dizer.',
      },
    ],
    skip: {
      decider: 'pip',
      text: 'Pip escreve um nome no ar e o pórtico se abre. Ele não diz qual.',
    },
  },
  armor: {
    id: 'armor',
    options: [
      {
        id: 'page',
        label: 'Dar uma página para o elmo',
        stock: -1,
        mark: 'armadura-lembrada',
        remembers: 'A armadura vai se lembrar disso.',
        text: 'A armadura se ajoelha e o visor acende, quente.',
      },
      {
        id: 'fell',
        label: 'Derrubá-la',
        mark: 'armadura-derrubada',
        stock: 2,
        text: 'A luta é curta, e o papel se desfaz em cinza.',
      },
    ],
    skip: {
      decider: 'gloin',
      mark: 'armadura-lembrada',
      text: 'Gloin lê o papel com cuidado e o devolve ao peito dela. Ela não se mexe mais.',
    },
  },
  book: {
    id: 'book',
    options: [
      {
        id: 'feed',
        label: 'Alimentá-lo',
        stock: -2,
        memory: 1,
        text: 'Ele mastiga devagar e vomita uma página limpa, com um desenho.',
      },
      {
        id: 'take',
        label: 'Tirar o livro dele',
        mark: 'livro-tomado',
        stock: 2,
        text: 'O livro cede, rasgado.',
      },
    ],
    skip: {
      decider: 'pip',
      bonds: { pip: 1 },
      text: 'Pip lê para ele em voz alta, baixinho. O livro fecha os olhos e adormece.',
    },
  },
  restore: {
    id: 'restore',
    options: [
      {
        ...passage(
          'forest',
          'Restaurar a Floresta',
          'Volta a ponte de Orvalho, e o que Bram disse depois de atravessar.',
        ),
        variants: [
          {
            when: 'bram-poupado',
            change: { text: 'Volta a ponte de Orvalho, e o que você calou para poupar Bram.' },
          },
          {
            when: 'verdade-bram',
            change: { text: 'Volta a hora em que você disse a verdade a Bram. Ele agradeceu.' },
          },
        ],
      },
      passage(
        'mines',
        'Restaurar as Minas',
        'Volta a hora em que alguém disse "está bom" em vez de "refaça".',
      ),
      passage(
        'swamp',
        'Restaurar o Pântano',
        'Volta a primeira fita que saiu do seu pulso, sem culpa nenhuma.',
      ),
      passage(
        'ruins',
        'Restaurar as Ruínas',
        'Volta a estátua do pátio, com tudo o que você já fez diante dela.',
      ),
    ],
    skip: { decider: 'brasa', text: 'Brasa se deita sobre a mesa. Fica para outra hora.' },
  },
  page: {
    id: 'page',
    options: [
      {
        id: 'true',
        label: 'Restaurar a crônica verdadeira',
        mark: 'pagina',
        bonds: { arquivista: 2 },
        remembers: 'O arquivista vai se lembrar disso.',
        text: 'Ele cola a página de volta. Dói, e o Coro inteiro ressoa por um instante.',
      },
      {
        id: 'heroic',
        label: 'Deixar a versão heroica',
        mark: 'cronica-heroica',
        text: 'Ele guarda a página de novo. O Saguão ganha uma crônica gloriosa, sem a Fenda.',
      },
    ],
    skip: {
      decider: 'pip',
      mark: 'pagina',
      text: 'Pip copia a página no caderno, letra por letra, e a devolve sem dizer nada.',
    },
  },
  wall: {
    id: 'wall',
    options: [
      {
        id: 'ivo',
        label: 'Gravar o nome de Ivo',
        stock: -1,
        memory: 1,
        bonds: { ivo: 1 },
        text: 'Ivo fica olhando a parede, e depois você.',
      },
      {
        id: 'gloin',
        label: 'Gravar o nome de Gloin',
        stock: -1,
        memory: 1,
        bonds: { gloin: 1 },
        text: 'Gloin fica olhando a parede, e depois você.',
      },
      {
        id: 'lio',
        label: 'Gravar "Lio"',
        when: lio,
        memory: 1,
        text: 'A parede treme. Alguém, ao longe, tropeça no escuro.',
      },
      {
        id: 'own',
        label: 'Gravar o seu próprio nome',
        memory: 1,
        text: 'Pip: "Ninguém escreve o próprio nome." Brasa se deita embaixo dele.',
      },
    ],
    skip: {
      decider: 'bram',
      memory: 1,
      bonds: { bram: 1 },
      text: 'Bram pega a faca e grava um nome só, o de Nara. A mão dele treme.',
    },
  },
  bell: {
    id: 'bell',
    options: [
      {
        id: 'now',
        label: 'Usar o sino agora, para passar sem luta',
        mark: 'sino-usado',
        text: 'Os copistas ficam parados, e você atravessa a sala.',
      },
      {
        id: 'keep',
        label: 'Guardar o toque para o Escriba',
        mark: 'sino-guardado',
        remembers: 'O sino vai se lembrar disso.',
        text: 'Pip escreve o ritmo no caderno. Vocês seguem em silêncio.',
      },
    ],
    skip: {
      decider: 'ivo',
      text: 'Ivo toca a nota que lhe sobrou. Os copistas se viram, atentos, e ele sorri.',
    },
  },
  song: {
    id: 'song',
    options: [
      {
        id: 'truth',
        label: 'Cantar o que aconteceu',
        mark: 'cancao-verdade',
        remembers: 'Ivo vai se lembrar disso.',
        text: 'Ivo canta a Fenda como foi. A sala fica em silêncio por um longo tempo.',
      },
      {
        id: 'hope',
        label: 'Cantar o que ainda pode acontecer',
        mark: 'cancao-esperanca',
        remembers: 'Ivo vai se lembrar disso.',
        text: 'Ivo inventa um final aberto. Ninguém sabe se ele acredita.',
      },
    ],
    skip: {
      decider: 'korga',
      mark: 'cancao-verdade',
      text: '"Cumpra a palavra dada", diz Korga. "Cante como foi."',
    },
  },
  scribe: {
    id: 'scribe',
    options: [
      {
        id: 'refuse',
        label: 'Recusar: "Eu prefiro lembrar"',
        memory: 1,
        remembers: 'O Escriba vai se lembrar disso.',
        text: 'O Escriba hesita, e a pena treme.',
      },
      {
        id: 'accept',
        label: 'Aceitar esquecer uma escolha pesada',
        mark: 'esquecer-aceito',
        remembers: 'O Escriba vai se lembrar disso.',
        text: 'Uma folha cai da sua crônica, como poeira. Uma linha fica em branco.',
      },
    ],
    skip: {
      decider: 'arquivista',
      memory: 1,
      text: 'O arquivista se põe na frente e diz um não longo e cheio de números.',
    },
  },
  statue: {
    id: 'statue',
    options: [
      {
        id: 'clean',
        label: 'Limpar o rosto',
        mark: 'rosto-de-lio',
        text: 'Vocês limpam a pedra com calma. O rosto fica nítido.',
      },
      {
        id: 'leave',
        label: 'Deixar como está, um marco',
        mark: 'estatua-deixada',
        text: 'Você pousa a mão no ombro da estátua e segue.',
      },
    ],
    skip: {
      decider: 'arquivista',
      mark: 'rosto-de-lio',
      text: 'O arquivista tira um desenho do rosto e o guarda na crônica.',
    },
  },
  score: {
    id: 'score',
    options: [
      {
        id: 'ivo',
        label: 'Dar a partitura a Ivo',
        mark: 'partitura-achada',
        bonds: { ivo: 1 },
        text: 'Ele a lê, chora sem som, e toca sem parar até o fim.',
      },
      {
        id: 'read',
        label: 'Ler a partitura em voz alta',
        stock: 1,
        mark: 'partitura-achada',
        text: 'Você lê a pauta vazia como se cantasse, e os Livros Famintos se aquietam.',
      },
    ],
    skip: { decider: 'ivo', text: '"Ainda não", diz Ivo, e guarda o caderno dentro do alaúde.' },
  },
};

const statueSteps: NonNullable<RegionContent['sides']>[number]['steps'] = [
  {
    title: 'A Estátua com Rosto',
    decision: 'statue',
    lines: [
      tell('Entre as estátuas sem rosto, uma tem manto de aprendiz e hera mais grossa.'),
      tell('Sob a pedra, um rosto jovem, de olhos abertos, que parece esperar alguém.'),
    ],
    also: [{ when: lio, lines: [say('pip', 'A fita azul cabe no pescoço dela.')] }],
  },
  { title: 'A Estátua com Rosto', lines: [tell('Brasa dorme aos pés da estátua.')] },
  { title: 'A Estátua com Rosto', lines: [tell('Vocês voltam ao pátio, e o rosto fica à vista.')] },
];

export const RUINS: RegionContent = {
  tuning: {
    length: 32,
    startingHerbs: 0,
    startingBonds: { bram: 2, nara: 2, gloin: 2, korga: 2, pip: 2, arquivista: 1, ivo: 1 },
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
      title: 'O pátio sem rostos',
      variants: [
        {
          lines: [
            tell('No mapa há um pátio de colunas caídas, e em cada coluna uma estátua sem rosto.'),
            say('pip', 'Alguém raspou um nome aqui, com muito cuidado.'),
          ],
        },
      ],
      also: [
        {
          when: 'fitas-soltas',
          lines: [
            say('pip', 'Eu soltei três anos de bilhetes. Agora quero ler um que ninguém escreveu.'),
          ],
        },
        { when: 'promessa', lines: [say('korga', 'Ele vai ouvir de mim.')] },
        { when: lio, lines: [tell('Ao lado do pátio, em letra pequena, um L bem riscado.')] },
        {
          when: 'livro-queimado',
          lines: [
            say('gloin', 'Se houver um arquivista lá, peça desculpa por mim. Queimei uma página.'),
          ],
        },
      ],
    },
    {
      focus: 2,
      act: 'call',
      title: 'A entrada do Coro',
      variants: [
        {
          lines: [
            tell('Um pátio de pedra rachada, colunas caídas e hera. Nenhuma estátua tem rosto.'),
            tell('Ao fundo, um pórtico com letras quase todas apagadas.'),
          ],
        },
      ],
      lit: [tell('Uma estátua pequena, de manto de aprendiz, parece diferente das outras.')],
    },
    {
      focus: 3,
      act: 'call',
      title: 'O pórtico dos nomes',
      decision: 'portico',
      variants: [
        {
          lines: [
            say('portico', 'Diga um nome, e eu me lembro dele. Diga outro, e eu esqueço o primeiro.'),
          ],
        },
      ],
    },
    {
      focus: 4,
      act: 'call',
      title: 'Acampamento',
      variants: [
        {
          lines: [
            tell('A fogueira cabe entre duas colunas, e Brasa se enrola numa mão de pedra.'),
            say('bram', 'Dizem que este coro cantava a guilda inteira. Eu só ouço o vento.'),
          ],
        },
      ],
      pool: [
        stray('R1', [say('bram', 'Nem vento.'), tell('Brasa mia, e o eco volta três vezes.')]),
        stray('R2', [say('nara', 'Alguém raspou com raiva, ou com muito cuidado.')], {
          when: nara,
          bonds: { nara: 1 },
        }),
      ],
    },
    {
      focus: 5,
      act: 'call',
      title: 'Os copistas',
      variants: [
        {
          lines: [
            tell('Livros Famintos copiam páginas sozinhos, e cada cópia sai um pouco diferente.'),
            tell('Quando um acaba, rasga a original e a engole.'),
          ],
        },
      ],
      also: [{ when: 'livro-queimado', lines: [say('gloin', 'Eu faria igual.')] }],
      pool: [
        stray(
          'R3',
          [tell('Pip corrige às escondidas a palavra que um livro errou. O livro copia a correção.')],
          {
            bonds: { pip: 1 },
          },
        ),
        stray('R4', [tell('Um livro pequeno se arrasta atrás de Pip. Ele suspira e o deixa seguir.')], {
          when: 'fitas-soltas',
        }),
      ],
    },
    {
      focus: 6,
      act: 'crisis',
      title: 'A armadura que guarda um nome',
      decision: 'armor',
      variants: [
        {
          lines: [
            tell('Uma Armadura Oca vigia uma porta baixa, de espada na mão.'),
            tell('Ela não ataca: segura um papel contra o peito vazio, e espera.'),
          ],
        },
      ],
    },
    {
      focus: 7,
      act: 'crisis',
      title: 'Crônicas II',
      variants: [
        {
          lines: [
            tell('Uma estante sem livros, com uma única lombada: "Crônicas II".'),
            say('pip', 'Desenhos. Alguém desenhava cada missão em vez de escrevê-la.'),
          ],
        },
      ],
      pool: [
        stray('R5', [say('gloin', 'Boa costura. Só que não há nada dentro.')], { bonds: { gloin: 1 } }),
        stray('R6', [say('pip', 'A letra deles ainda tem espaço. A minha está cheia.')], {
          when: { any: ['fitas-soltas', 'promessa'] },
        }),
      ],
    },
    {
      focus: 8,
      act: 'crisis',
      title: 'O saguão de leitura',
      variants: [
        {
          lines: [
            tell('Em cada mesa tombada, um papel com uma linha riscada e outra por cima.'),
            tell('Quem corrigiu nunca terminou.'),
          ],
        },
      ],
      lit: [tell('A luz aponta o caminho até um órgão quebrado.')],
      pool: [
        stray(
          'R7',
          [tell('Um riscado atravessa dez linhas e acaba em "Basta". Gloin olha, e não diz nada.')],
          {
            bonds: { gloin: 1 },
          },
        ),
        stray('R8', [tell('Uma folha com uma torre de vigia: "Marcar a trilha antes da tempestade".')], {
          when: noLio,
        }),
      ],
    },
    {
      focus: 9,
      act: 'crisis',
      title: 'O Livro Faminto',
      decision: 'book',
      variants: [
        {
          lines: [
            tell('Um livro enorme come as próprias páginas, uma a uma.'),
            tell('Ele vê você e abaixa a capa, como um cão diante de um osso.'),
          ],
        },
      ],
    },
    {
      focus: 10,
      act: 'crisis',
      title: 'O arquivista',
      variants: [
        {
          when: 'livro-queimado',
          deed: { bonds: { arquivista: 1 } },
          lines: [
            say(
              'arquivista',
              'Foi você quem queimou o Livro de Inspeção. Era um livro mau, e a única prova.',
            ),
            say('arquivista', 'Três páginas devolvem uma passagem. Eu não prometo que alegra.'),
          ],
        },
        {
          lines: [
            say(
              'arquivista',
              'Se vieram ler, a biblioteca está fechada. Se vieram queimar, já queimaram.',
            ),
            tell('Ele oferece uma xícara de chá frio, e Brasa se senta ao lado dele.'),
            say('arquivista', 'Três páginas devolvem uma passagem. Eu não prometo que alegra.'),
          ],
        },
      ],
    },
    {
      focus: 11,
      act: 'crisis',
      title: 'Ivo, na escada',
      bonds: { ivo: 1 },
      variants: [
        {
          lines: [
            tell('Numa escadaria que não leva a lugar nenhum, um bardo repete uma nota só.'),
            say('ivo', 'Eu sei como começa. Eu nunca soube como termina.'),
          ],
        },
      ],
      pool: [
        stray(
          'R9',
          [say('ivo', 'Mais baixo.'), tell('Korga tenta de novo, com a voz grossa e desafinada.')],
          {
            bonds: { ivo: 1, korga: 1 },
          },
        ),
        stray(
          'R10',
          [say('gloin', 'Eu poderia remendar o seu alaúde. Mas não vou, porque ia refazer.')],
          { when: 'forja-apagada', bonds: { ivo: 1, gloin: 1 } },
        ),
      ],
    },
    {
      focus: 12,
      act: 'transformation',
      title: 'O machado e a nota',
      variants: [
        {
          lines: [
            tell('Bram afina o machado como um instrumento, e Ivo acompanha com a sua nota.'),
            tell('Os dois param ao mesmo tempo, e fingem que nada aconteceu.'),
          ],
        },
      ],
      pool: [
        stray('R11', [
          tell('Ivo escreve uma canção na parede e erra uma palavra. Brasa assina o canto.'),
        ]),
        stray('R12', [
          say('arquivista', 'O lado de fora é o que contam. O de dentro é o que aconteceu.'),
        ]),
      ],
    },
    {
      focus: 13,
      act: 'transformation',
      title: 'A mesa de restauro',
      bonds: { arquivista: 1 },
      decision: 'restore',
      variants: [{ lines: [say('arquivista', 'Escolha uma. A que mais lhe pesa.')] }],
      pool: [
        stray('R13', [say('arquivista', 'Chá frio. Prefiro o amargo que dura: escolha uma página.')], {
          bonds: { arquivista: 2 },
        }),
        stray('R14', [say('arquivista', 'Preciso de mais uma volta de lente. Escolha uma página.')], {
          bonds: { arquivista: 2 },
        }),
      ],
    },
    {
      focus: 14,
      act: 'transformation',
      title: 'O que o Coro cantava',
      variants: [
        {
          lines: [
            say('ivo', 'Cada missão virava uma canção aqui.'),
            say('ivo', 'A guilda inteira cantava a que mais lhe doía.'),
          ],
        },
      ],
      pool: [
        stray(
          'R15',
          [tell('Ivo canta sem palavras, e quatro vozes voltam.'), say('ivo', 'Elas estão aqui.')],
          {
            bonds: { ivo: 1 },
          },
        ),
        stray('R16', [say('ivo', 'Você também ficou por último?'), say('korga', 'Sempre. Até hoje.')], {
          when: 'promessa',
          bonds: { korga: 1, ivo: 1 },
        }),
      ],
    },
    {
      focus: 15,
      act: 'transformation',
      title: 'O jantar de Ivo',
      bonds: { ivo: 1 },
      variants: [
        {
          lines: [say('ivo', 'Parei de cantar porque não sabia como a canção terminava.')],
        },
      ],
      also: [
        {
          when: { answered: { decision: 'portico', options: ['lio'] } },
          lines: [say('pip', 'Eu também disse o nome de Lio, baixinho, no pórtico.')],
        },
      ],
      pool: [
        stray('R17', [say('ivo', 'Eu ensinava o Coro a cantar baixinho, para ninguém ouvir o erro.')], {
          bonds: { ivo: 2 },
        }),
        stray('R18', [say('ivo', 'Não faz mal. Eu nunca soube tocar com todas as cordas.')], {
          bonds: { ivo: 2 },
        }),
      ],
    },
    {
      focus: 16,
      act: 'transformation',
      title: 'A página arrancada',
      decision: 'page',
      variants: [
        {
          lines: [
            say('arquivista', 'A guilda deixou o aprendiz para trás, e Aldren votou por continuar.'),
            say('arquivista', 'Eu arranquei a página. Só queria que ninguém tivesse que carregar isso.'),
          ],
        },
      ],
    },
    {
      focus: 17,
      act: 'transformation',
      title: 'O arquivista e Ivo vêm junto',
      variants: [
        {
          lines: [
            say('arquivista', 'Alguém precisa conferir a grafia.'),
            tell('Ivo vai ao lado, com o alaúde partido nas costas e uma nota no bolso.'),
          ],
        },
      ],
    },
    {
      focus: 18,
      act: 'transformation',
      title: 'Todos juntos',
      variants: [
        {
          lines: [
            tell('Gloin conta os passos, Korga canta baixo, Ivo o corrige e Pip anota.'),
            tell('Ninguém comenta.'),
          ],
        },
      ],
      pool: [
        stray('R19', [
          tell('A guilda anda no mesmo compasso sem combinar. Gloin repara e finge que não.'),
        ]),
        stray(
          'R20',
          [
            say('bram', 'Quem escreveu a primeira linha da crônica da guilda?'),
            say('arquivista', 'Aldren, numa tarde de chuva. Ele escrevia melhor do que eu.'),
          ],
          { bonds: { bram: 1, arquivista: 1 } },
        ),
      ],
    },
    {
      focus: 19,
      act: 'transformation',
      title: 'O corredor dos nomes',
      variants: [
        {
          lines: [
            tell('Centenas de nomes gravados na parede, quase todos riscados.'),
            tell('No fim, um espaço em branco grande como uma porta.'),
          ],
        },
      ],
      also: [{ when: lio, lines: [tell('O espaço em branco tem o contorno de uma letra: L.')] }],
    },
    {
      focus: 20,
      act: 'results',
      title: 'O que escrever na parede',
      decision: 'wall',
      variants: [
        { lines: [say('arquivista', 'Reescreva um nome, só um. O Escriba passa por aqui toda noite.')] },
      ],
    },
    {
      focus: 21,
      act: 'results',
      title: 'Poeira',
      variants: [
        {
          lines: [
            tell('A guilda dorme encostada na parede dos nomes.'),
            tell('Brasa desenha com a pata um L na poeira, e ninguém o apaga.'),
          ],
        },
      ],
      pool: [
        stray('R21', [tell('De manhã o L continua lá. Pip o copia num canto do caderno.')], {
          when: lio,
          bonds: { pip: 1 },
        }),
        stray('R22', [tell('Ninguém lembra de ter sonhado. Pip fica olhando a página em branco.')], {
          when: noLio,
        }),
      ],
    },
    {
      focus: 22,
      act: 'results',
      title: 'A sala de cópia',
      variants: [
        {
          lines: [
            tell('Mil mesas, e em cada uma uma pena que escreve sozinha.'),
            tell('Todas copiam a mesma frase: "Não foi nada".'),
          ],
        },
      ],
      pool: [
        stray('R23', [tell('Uma pena para, se vira para você e escreve: "Foi alguma coisa".')]),
        stray('R24', [say('arquivista', 'Eu sentava aqui, antes de arrancar a página.')], {
          when: 'pagina',
          bonds: { arquivista: 1 },
        }),
      ],
    },
    {
      focus: 23,
      act: 'results',
      title: 'O sino de longe',
      variants: [
        {
          when: 'sino',
          decision: 'bell',
          lines: [
            tell('Muito longe, o sino de Orvalho toca, e as penas param uma a uma.'),
            say('ivo', 'Eu conheço esse som. É de uma vila inteira acordando.'),
          ],
        },
        { lines: [say('pip', 'Aqui, nem o vento passa.')] },
      ],
    },
    {
      focus: 24,
      act: 'results',
      title: 'Um canto da biblioteca',
      variants: [
        {
          lines: [
            tell('O arquivista cola páginas em silêncio ao pé da lamparina.'),
            tell('Ivo, pela primeira vez em três anos, dorme.'),
          ],
        },
      ],
      pool: [
        stray(
          'R25',
          [tell('O Livro Faminto poupado dorme ao pé da lamparina, virando uma página por vez.')],
          {
            when: { answered: { decision: 'book', options: ['feed'] } },
            bonds: { pip: 1 },
          },
        ),
        stray('R26', [say('gloin', 'Alguém deixou esta lamparina acesa, e se esqueceu de apagar.')], {
          bonds: { gloin: 1 },
        }),
      ],
    },
    {
      focus: 25,
      act: 'results',
      title: 'Os copistas atacam',
      variants: [
        {
          when: 'armadura-lembrada',
          lines: [
            tell('Os Livros Famintos avançam juntos, abrindo e fechando as capas.'),
            tell('A Armadura Oca fica de lado e ajuda a segurar a porta.'),
          ],
        },
        {
          lines: [
            tell('Os Livros Famintos avançam juntos, abrindo e fechando as capas.'),
            tell('Uma Armadura Oca ergue a espada, e baixa de novo.'),
          ],
        },
      ],
    },
    {
      focus: 26,
      act: 'results',
      title: 'A canção sem fim',
      decision: 'song',
      variants: [
        {
          lines: [
            say('ivo', 'Se eu cantar, preciso decidir: como terminou, ou como ainda pode terminar.'),
          ],
        },
      ],
    },
    {
      focus: 27,
      act: 'results',
      title: 'Depois da canção',
      variants: [
        {
          lines: [
            tell('Ninguém sabe o que dizer. Gloin prepara um chá.'),
            tell('Brasa se deita sobre o alaúde.'),
          ],
        },
      ],
      pool: [
        stray('R27', [say('ivo', 'A nota que ele faz quando respira é melhor que a minha.')], {
          bonds: { ivo: 1 },
        }),
      ],
    },
    {
      focus: 28,
      act: 'results',
      title: 'A porta da biblioteca',
      variants: [
        {
          lines: [
            tell('Um portão de madeira dá para estantes sem teto.'),
            tell('No fundo, um órgão quebrado aponta os tubos para as estrelas.'),
          ],
        },
      ],
      lit: [tell('A luz encontra o caminho até o órgão.')],
      pool: [
        stray('R28', [say('arquivista', 'Estrelas. Eu tinha esquecido a cor.')], {
          bonds: { arquivista: 1 },
        }),
      ],
    },
    {
      focus: 29,
      act: 'results',
      title: 'O Escriba oferece',
      decision: 'scribe',
      variants: [
        {
          lines: [
            tell('Um vulto de capuz vazio aparece, com uma pena do tamanho de uma lança.'),
            say('escriba', 'Eu apago o que pesa. Diga o que quer esquecer, e eu o risco por você.'),
          ],
        },
      ],
      also: [
        { when: 'armadura-lembrada', lines: [tell('Ele olha de lado para a armadura no portão.')] },
        { when: 'sino-guardado', lines: [tell('Ele toca o ouvido, como quem lembra de um som.')] },
      ],
    },
    {
      focus: 30,
      act: 'results',
      title: 'A biblioteca aberta ao céu',
      variants: [
        {
          lines: [
            tell('Cada estante tem um livro aberto, virado para baixo.'),
            tell('O Escriba caminha entre elas, e onde passa os livros fecham.'),
          ],
        },
      ],
      lit: [tell('Uma boca sem rosto pronuncia um nome, e se enche.')],
    },
    {
      focus: 31,
      act: 'results',
      title: 'O Escriba Sem Rosto',
      boss: true,
      variants: [
        {
          when: { all: ['pagina', 'fita-de-lio'] },
          boss: { outcome: 'remembered' },
          lines: [
            tell('Você diz "Lio" em voz alta, e o capuz se enche de um rosto velho e cansado.'),
            say('escriba', 'Foi Aldren quem me pediu.'),
          ],
        },
        {
          when: { memory: 3 },
          boss: { outcome: 'yielded' },
          lines: [
            say('escriba', 'Eu só apaguei o que pesava.'),
            tell('Ele deixa a pena cair, e some em tinta.'),
          ],
        },
        {
          boss: { outcome: 'defeated' },
          lines: [
            tell('O Escriba cai, rasgado, e a pena se parte.'),
            tell('O Coro fica em silêncio, mas inteiro.'),
          ],
        },
      ],
      also: [
        {
          when: 'sino-guardado',
          lines: [tell('O sino toca de longe, e o Escriba fica calado por um tempo.')],
        },
        {
          when: 'armadura-lembrada',
          lines: [tell('A Armadura Oca ajoelha ao lado dele e baixa a espada.')],
        },
        {
          when: { any: ['cancao-verdade', 'cancao-esperanca'] },
          lines: [tell('Ivo canta uma estrofe, e o Escriba para para ouvir.')],
        },
        {
          when: 'esquecer-aceito',
          lines: [tell('Ele devolve a você a linha em branco, sem dizer nada.')],
        },
      ],
    },
    {
      focus: 32,
      act: 'results',
      title: 'O Coro cala, e recomeça',
      variants: [
        {
          lines: [tell('O arquivista assume a biblioteca do Saguão.'), tell('Ivo fica com a escada.')],
        },
      ],
    },
  ],
  sides: [
    { id: 'statue', after: 2, when: lio, steps: statueSteps },
    { id: 'statue-lamp', after: 2, when: noLio, needsLamp: true, steps: statueSteps },
    {
      id: 'score',
      after: 28,
      needsLamp: true,
      steps: [
        {
          title: 'A Partitura do Coro',
          decision: 'score',
          lines: [
            tell('No órgão, um caderno amarelado, com a última pauta em branco.'),
            tell('É a última canção do Coro, sem o final.'),
          ],
        },
        {
          title: 'A Partitura do Coro',
          lines: [say('ivo', 'A tinta da penúltima ainda está molhada.')],
        },
        { title: 'A Partitura do Coro', lines: [tell('Vocês deixam o órgão em silêncio.')] },
      ],
    },
  ],
  endings: {
    quill: {
      id: 'quill',
      companions: ['arquivista', 'ivo'],
      title: 'A Pena do Coro',
      relic: 'A Pena do Coro',
      hook: 'O caminho segue para um salão de portas abertas, com uma única cadeira vazia.',
      lines: [tell('Uma pena branca, sem tinta. Quem a segura lembra do que escreveu e do que fez.')],
      also: [
        {
          when: 'pagina',
          lines: [tell('A crônica verdadeira fica numa mesa do Saguão, aberta, sem moldura.')],
        },
        {
          when: { none: ['pagina'] },
          lines: [tell('A crônica fica num armário, e o arquivista a olha de vez em quando.')],
        },
        {
          when: { any: ['cancao-verdade', 'cancao-esperanca'] },
          lines: [tell('Ivo toca a canção inteira no Saguão, uma vez, e nunca mais.')],
        },
        { when: 'esquecer-aceito', lines: [say('arquivista', 'Eu sabia que você ia pedir.')] },
        {
          when: 'fitas-soltas',
          lines: [tell('Pip acrescenta uma página com uma palavra só: "cumpriu".')],
        },
        {
          when: 'badalo-devolvido',
          lines: [tell('Entre duas frases, dá para ouvir o sino de Orvalho.')],
        },
      ],
    },
  },
  endingOrder: [{ id: 'quill', needs: [] }],
};
