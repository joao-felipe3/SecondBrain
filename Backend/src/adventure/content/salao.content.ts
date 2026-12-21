import type { DialogueLine, MarkRule, RegionContent, Speaker, Storylet } from '../adventure.types';

// Região 5, o Salão Vazio. O roteiro está em Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-SALAO.md.
// Os limites do Eco (6 e 12) e o laço Leal (degrau 3) vêm do roteiro.

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });
const tell = (text: string) => say('narrador', text);

const nara: MarkRule = { any: ['nara', 'nara-resgatada'] };
const noNara: MarkRule = { none: ['nara', 'nara-resgatada'] };
const disarmed: MarkRule = { echo: 12, bond: { any: ['nara', 'gloin'], atLeast: 3 } };
const cracked: MarkRule = { echo: 6 };
/** quem tem laço Próximo pode falar primeiro */
const close = (who: 'bram' | 'gloin' | 'korga' | 'pip' | 'arquivista' | 'ivo'): MarkRule => ({
  bond: { any: [who], atLeast: 2 },
});
const spoke = (id: string): MarkRule => ({ answered: { decision: 'speaker', options: [id] } });

const scene = (
  id: string,
  lines: DialogueLine[],
  extra: Pick<Storylet, 'when' | 'bonds'> = {},
): Storylet => ({ id, lines, ...extra });

/** as vinhetas do espelho: uma para quem tomou aquele caminho, outra para quem não tomou */
const glimpse = (id: string, label: string, taken: MarkRule, other: string, next: string) => ({
  id,
  label,
  text: other,
  variants: [{ when: taken, change: { text: next } }],
});

const decisions: RegionContent['decisions'] = {
  banner: {
    id: 'banner',
    options: [
      {
        id: 'take',
        label: 'Levá-lo, rasgado',
        mark: 'estandarte-levado',
        remembers: 'O estandarte vai ser lembrado.',
        text: 'Você enrola o pano e o carrega nas costas, sem remendar.',
      },
      {
        id: 'mend',
        label: 'Remendá-lo com Gloin (1 foco)',
        mark: 'estandarte-levado',
        bonds: { gloin: 1 },
        starts: 'mend',
        remembers: 'O estandarte vai ser lembrado.',
        text: 'Gloin puxa a linha de forja e se senta na estrada. Isso vai levar um tempo.',
      },
      { id: 'leave', label: 'Deixá-lo onde caiu', text: 'Você o apoia numa pedra e segue.' },
    ],
    skip: {
      decider: 'gloin',
      mark: 'estandarte-levado',
      bonds: { gloin: 1 },
      text: 'Gloin pega a haste, a mede com os dedos e a encaixa. "Prático", diz Bram.',
    },
  },
  chair: {
    id: 'chair',
    weighty: true,
    omen: {
      lit: 'Ela olha para a frente. Uma palavra pode alcançá-la, o silêncio também. Ir embora é outra forma de respeito.',
    },
    options: [
      {
        id: 'talk',
        label: 'Pedir que Bram fale com ela',
        mark: 'nara-resgatada',
        remembers: 'Nara vai se lembrar disso.',
        check: {
          target: 12,
          onPass: { bonds: { nara: 1 } },
          onFail: {
            text: 'As palavras não saem, e Bram se senta ao lado dela. Depois de muito tempo, ela se levanta.',
          },
        },
        text: 'Bram se ajoelha e fala baixo. Ela se levanta.',
        variants: [
          {
            when: 'carta-entregue',
            change: {
              check: undefined,
              bonds: { nara: 1 },
              text: 'Bram diz a ela o que a carta dele dizia. Ela se levanta.',
            },
          },
        ],
      },
      {
        id: 'wait',
        label: 'Esperar com ela, sem dizer nada',
        mark: 'nara-resgatada',
        remembers: 'Nara vai se lembrar disso.',
        text: 'Vocês ficam em silêncio por muito tempo. Ela se levanta sozinha.',
      },
      {
        id: 'leave',
        label: 'Deixá-la, com respeito',
        mark: 'nara-fica',
        text: 'Você apoia a mão no ombro dela e segue. Ela não se mexe.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'nara-resgatada',
      text: 'Bram vai até ela e não diz nada. Ele só se senta ao lado, e espera.',
    },
  },
  answer: {
    id: 'answer',
    options: [
      {
        id: 'lio',
        label: '"Eu vim buscar Lio"',
        mark: 'resposta-lio',
        remembers: 'Aldren vai se lembrar disso.',
        text: 'Aldren fica quieto. "E eu?", ele diz, quase sem voz.',
      },
      {
        id: 'aldren',
        label: '"Eu vim buscar você"',
        mark: 'resposta-aldren',
        remembers: 'Aldren vai se lembrar disso.',
        text: 'Ele se vira meio passo. "Eu não pedi." "Eu sei."',
      },
      {
        id: 'guild',
        label: '"A guilda decide"',
        bonds: { bram: 1 },
        text: 'Bram dá um passo à frente. "A gente decide junto." Ninguém fala mais.',
      },
    ],
    skip: {
      decider: 'bram',
      bonds: { bram: 1 },
      text: 'Bram se coloca ao lado de Aldren, de frente para a lareira: "Você continua um de nós."',
    },
  },
  mirror: {
    id: 'mirror',
    options: [
      glimpse(
        'forest',
        'Olhar o caminho na Floresta',
        'verdade-bram',
        'Você vê a ponte de Bram com a verdade dita no meio dela. Ele chora, e depois respira.',
        'Você vê a ponte outra vez, um passo adiante. Bram, sozinho, olha para trás uma última vez.',
      ),
      glimpse(
        'mines',
        'Olhar o caminho nas Minas',
        'forja-apagada',
        'Gloin quebra o cadinho no espelho. Longe, uma armadura para de se refazer.',
        'Na forja apagada, Gloin varre a cinza e guarda o martelo pequeno.',
      ),
      glimpse(
        'swamp',
        'Olhar o caminho no Pântano',
        'fitas-soltas',
        'As fitas de Morga voam todas de uma vez. Pip olha o próprio pulso, vazio.',
        'Depois das fitas, Morga senta na porta da cabana e não lembra o que esperava.',
      ),
      glimpse(
        'ruins',
        'Olhar o caminho nas Ruínas',
        'pagina',
        'O arquivista cola a página de volta, e o Coro inteiro ressoa.',
        'Na crônica aberta, alguém já começou a escrever na margem.',
      ),
      {
        id: 'none',
        label: 'Não olhar',
        text: 'Brasa se senta na frente do espelho, de costas, e o cobre com o próprio corpo.',
      },
    ],
    skip: {
      decider: 'pip',
      text: 'Pip descreve, baixo, um caminho que ficou para trás, sem olhar para o espelho.',
    },
  },
  speaker: {
    id: 'speaker',
    options: [
      {
        id: 'bram',
        label: 'Bram fala',
        when: close('bram'),
        bonds: { bram: 1 },
        text: '"Eu segurei meia ponte por três anos. Você pode largar a sua."',
      },
      {
        id: 'nara',
        label: 'Nara fala',
        when: { any: ['nara', 'nara-resgatada'], bond: { any: ['nara'], atLeast: 2 } },
        text: '"Você me perguntou se alguém ainda procurava por nós. Eu estou aqui."',
      },
      {
        id: 'gloin',
        label: 'Gloin fala',
        when: close('gloin'),
        text: '"Fui eu que forjei isso. Eu sabia o que você pediu."',
      },
      {
        id: 'korga',
        label: 'Korga fala',
        when: close('korga'),
        bonds: { korga: 1 },
        text: '"Ninguém fica para trás. Eu quebrei. Eu volto."',
      },
      {
        id: 'pip',
        label: 'Pip fala',
        when: close('pip'),
        bonds: { pip: 1 },
        text: '"Eu anotei tudo. Posso ler uma coisa?"',
      },
      {
        id: 'arquivista',
        label: 'O arquivista fala',
        when: close('arquivista'),
        bonds: { arquivista: 1 },
        text: '"A página está de volta. Eu a arranquei, e a devolvo."',
      },
      {
        id: 'ivo',
        label: 'Ivo fala',
        when: close('ivo'),
        bonds: { ivo: 1 },
        text: '"Eu sei como a canção termina. Posso cantá-la?"',
      },
    ],
    skip: {
      decider: 'korga',
      text: 'Korga dá um passo à frente antes de você falar. "Eu volto."',
    },
  },
  mantle: {
    id: 'mantle',
    options: [
      {
        id: 'take',
        label: 'Levar o manto',
        mark: 'manto-de-lio',
        text: 'Você o pega, dobra de novo e o carrega, sem dizer nada.',
      },
      {
        id: 'leave',
        label: 'Deixar o manto na cadeira',
        text: 'Você o ajeita e segue.',
      },
    ],
    skip: {
      decider: 'gloin',
      mark: 'manto-de-lio',
      text: 'Gloin dobra o manto sobre o braço e o leva. "Alguém tem que levar."',
    },
  },
  helm: {
    id: 'helm',
    options: [
      {
        id: 'offer',
        label: 'Estender a mão',
        mark: 'mao-estendida',
        text: 'Ele olha a sua mão por muito tempo, e não a pega. Mas se levanta.',
      },
      {
        id: 'finish',
        label: 'Terminar a luta',
        text: 'Você dá o último golpe, e a névoa cai com ele.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'mao-estendida',
      text: 'Bram se ajoelha à frente de Aldren e estende a mão aberta por você.',
    },
  },
};

/** o que cada prova põe sobre a mesa do espelho */
const PROOFS: [MarkRule, string][] = [
  ['fita-de-lio', 'A fita azul, com a letra: "Volto para buscar você".'],
  ['rosto-de-lio', 'O desenho do rosto de pedra de Lio.'],
  ['molde-guardado', 'O molde de ferro, com as duas linhas da encomenda.'],
  ['molde-gloin', 'O molde, na mão de Gloin, que o segura sem olhar.'],
  ['pagina', 'A crônica verdadeira, com a página da Fenda no meio.'],
  ['carta-entregue', 'A carta de Nara, dobrada no peito de Bram.'],
  ['partitura-achada', 'A última canção do Coro, nas mãos de Ivo.'],
  ['estandarte-levado', 'O estandarte, esticado sobre a mesa como um mapa.'],
  ['promessa', 'A fita escura de Korga, apertada no pulso.'],
  ['nara-resgatada', 'O lenço de Nara, dobrado ao lado do mapa.'],
  ['nara-fica', 'Uma cadeira vazia, e o lenço pendurado no encosto.'],
];

/** quem volta em qualquer final; a Nara o Saguão resolve pelas marcas */
const EVERYONE = ['bram', 'gloin', 'korga', 'pip', 'arquivista', 'ivo'] as const;

export const SALAO: RegionContent = {
  tuning: {
    length: 20,
    startingHerbs: 0,
    startingBonds: { bram: 2, nara: 2, gloin: 2, korga: 2, pip: 2, arquivista: 1, ivo: 1 },
    herbCap: 6,
    potionCost: 3,
    lampCost: 3,
    potionSanity: 20,
  },
  decisions,
  scenes: [
    {
      focus: 1,
      act: 'call',
      title: 'A estrada de pedra',
      variants: [
        {
          lines: [
            tell('Uma estrada cinza atravessa a névoa, entre estandartes rasgados. Brasa vai devagar.'),
            say('bram', 'Foi aqui que ele passou. Eu também teria passado por aqui.'),
          ],
        },
      ],
      also: [
        { when: noNara, lines: [tell('Bram deixa um espaço na fila, do lado dele.')] },
        { when: 'nara-resgatada', lines: [tell('Nara anda ao lado de Bram, e nenhum dos dois fala.')] },
        {
          when: 'fitas-soltas',
          lines: [tell('Pip abre o caderno, e a página de hoje começa em branco, de propósito.')],
        },
      ],
    },
    {
      focus: 2,
      act: 'call',
      title: 'Os que voltaram',
      variants: [{ lines: [tell('Quem você ajudou no caminho aparece na estrada, de longe.')] }],
      also: [
        { when: 'grolm-livre', lines: [tell('Grolm e a tribo esperam em fila, de clavas.')] },
        { when: 'fiapo', lines: [tell('Fiapo, de pano vermelho no pescoço, fecha a fila.')] },
        { when: 'tome', lines: [tell('Tomé e a irmã trazem o sino numa carroça, e o tocam uma vez.')] },
        {
          when: 'badalo-devolvido',
          lines: [tell('O sino de Orvalho toca inteiro, e a estrada fica menos cinza.')],
        },
        {
          when: 'mineira-livre',
          lines: [tell('A mineira traz um suporte de lamparina, para quem precisar de luz.')],
        },
        { when: 'fita-sapo', lines: [tell('Bartô acena da beira da água, sem sorrir.')] },
      ],
    },
    {
      focus: 3,
      act: 'call',
      title: 'Acampamento na estrada',
      variants: [
        {
          lines: [
            tell('A fogueira é pequena, para a névoa não ter o que olhar.'),
            tell('Ninguém pergunta o que vai acontecer amanhã.'),
          ],
        },
      ],
      pool: [
        scene('V1', [say('gloin', 'Menor que isso, só vela.')], { bonds: { gloin: 1 } }),
        scene('V2', [tell('Nara conta os nomes da guilda e para no sétimo. Bram termina por ela.')], {
          when: nara,
          bonds: { nara: 1, bram: 1 },
        }),
      ],
    },
    {
      focus: 4,
      act: 'call',
      title: 'O estandarte',
      decision: 'banner',
      variants: [
        {
          lines: [
            tell('Um estandarte caiu na estrada, rasgado ao meio e de haste partida.'),
            tell('O símbolo da guilda ainda se lê, pela metade.'),
          ],
        },
      ],
    },
    {
      focus: 5,
      act: 'call',
      title: 'Os estandartes que sobram',
      variants: [{ lines: [say('pip', 'Vinte e três. Faltam sete.')] }],
      pool: [
        scene('V3', [say('pip', 'Este era o de Lio. Ele que costurou.')], {
          bonds: { pip: 1, korga: 1 },
        }),
        scene('V4', [say('arquivista', 'Posso ver como você anotou a Fenda?')], {
          when: 'pagina',
          bonds: { arquivista: 1, pip: 1 },
        }),
      ],
    },
    {
      focus: 6,
      act: 'call',
      title: 'Os Ecos da Névoa',
      variants: [
        {
          lines: [
            tell('Figuras cinza, parecidas com monstros que você já venceu, repetem o último gesto.'),
            say('pip', 'Eles não atacam. Eu vou anotar.'),
          ],
        },
      ],
      also: [
        { when: 'armadura-lembrada', lines: [tell('O Eco da Armadura Oca se ajoelha à guilda.')] },
        { when: 'grolm-livre', lines: [tell('Grolm e o próprio Eco se olham por um tempo.')] },
        {
          when: 'fitas-soltas',
          lines: [tell('Pip fala com o Eco de um sapo, e ele se desfaz em névoa branca.')],
        },
      ],
    },
    {
      focus: 7,
      act: 'crisis',
      title: 'A cadeira do espelho',
      variants: [
        {
          when: nara,
          deed: { bonds: { nara: 1 } },
          lines: [
            say('nara', 'Eu o vi aqui. Ele perguntava se alguém ainda procurava por nós.'),
            say('nara', 'Eu disse que sim, mas ele não ouviu.'),
          ],
        },
        {
          decision: 'chair',
          lines: [
            tell('Numa cadeira de pedra, uma batedora de lenço cinza olha para a frente.'),
            say('nara', 'Eu ainda estou esperando.'),
          ],
        },
      ],
    },
    {
      focus: 8,
      act: 'crisis',
      title: 'A ponte sobre nada',
      variants: [{ lines: [tell('Uma porta sem parede. Brasa a atravessa e volta, satisfeito.')] }],
      pool: [
        scene('V5', [say('ivo', 'A nota voltou igual, e sabe o que é isso? O fim da canção.')], {
          bonds: { ivo: 1 },
        }),
        scene('V6', [tell('Ivo cantarola, Korga desafina, e os dois chegam ao mesmo verso.')], {
          when: { any: ['cancao-verdade', 'cancao-esperanca'] },
          bonds: { ivo: 1, korga: 1 },
        }),
      ],
    },
    {
      focus: 9,
      act: 'crisis',
      title: 'O fecho do escudo',
      variants: [
        {
          lines: [
            say('korga', 'Quando eu era criança, nunca conseguia terminar um brinquedo.'),
            say('gloin', 'Eu também não.'),
          ],
        },
      ],
      pool: [
        scene('V7', [say('gloin', 'Pode usar. Não vai prender de novo.')], {
          bonds: { gloin: 1, bram: 1 },
        }),
        scene(
          'V8',
          [tell('Korga mostra um bichinho de madeira sem uma pata.'), say('gloin', 'Gosto dele assim.')],
          {
            bonds: { korga: 1, gloin: 1 },
          },
        ),
      ],
    },
    {
      focus: 10,
      act: 'crisis',
      title: 'Aldren conta',
      decision: 'answer',
      variants: [
        {
          lines: [
            tell(
              'Uma armadura gasta, de costas, diante de uma lareira apagada. Névoa sai pelas frestas.',
            ),
            say('aldren', 'Eu sabia que alguém ia voltar.'),
            say('aldren', 'Lio não morreu. Eu o deixei na Fenda, esperando, e a névoa o segurou lá.'),
            say('aldren', 'É ela que o mantém. É ela que me mantém também.'),
            say('aldren', 'Se eu a tirar, ele volta. E eu sinto tudo, de uma vez.'),
          ],
        },
      ],
    },
    {
      focus: 11,
      act: 'crisis',
      title: 'Diante da porta',
      variants: [{ lines: [tell('A guilda se afasta para decidir. Ninguém se afasta demais.')] }],
      pool: [
        scene('V9', [tell('Pip tira um graveto novo da bolsa.'), say('pip', 'Posso?')], {
          bonds: { pip: 1 },
        }),
        scene('V10', [tell('Bram dobra e desdobra o lenço de Nara, até Korga tocar no ombro dele.')], {
          when: 'nara-fica',
          bonds: { bram: 1 },
        }),
      ],
    },
    {
      focus: 12,
      act: 'transformation',
      title: 'O espelho',
      decision: 'mirror',
      variants: [
        {
          lines: [
            tell('Um espelho escuro mostra a estrada que você fez, acesa, e em silhueta o resto.'),
            say('aldren', 'Só um. O espelho só mostra um.'),
          ],
        },
      ],
    },
    {
      focus: 13,
      act: 'transformation',
      title: 'A lamparina de Bram',
      variants: [{ lines: [tell('A lamparina está quase no fim. Bram a deixa acesa, por teimosia.')] }],
      pool: [
        scene(
          'V11',
          [say('gloin', 'Anão não larga o que começou.'), say('gloin', 'Tem hora que deve.')],
          {
            bonds: { bram: 1 },
          },
        ),
      ],
    },
    {
      focus: 14,
      act: 'transformation',
      title: 'A mesa das provas',
      variants: [
        {
          lines: [
            tell('A mesa é igual à do Saguão, com as cadeiras viradas para a porta.'),
            tell('As provas que você carregou se arrumam sozinhas sobre ela.'),
          ],
        },
      ],
      also: PROOFS.map(([when, text]) => ({ when, lines: [tell(text)] })),
    },
    {
      focus: 15,
      act: 'transformation',
      title: 'As cadeiras',
      variants: [
        {
          lines: [
            tell('Ninguém escolhe a cadeira de Aldren, nem a de Lio.'),
            tell('Brasa pula na do meio, e todo mundo finge que foi de propósito.'),
          ],
        },
      ],
      pool: [
        scene('V12', [tell('De manhã, o cobertor sobre Brasa é o de Gloin, que não assume.')], {
          bonds: { gloin: 1 },
        }),
      ],
    },
    {
      focus: 16,
      act: 'transformation',
      title: 'Quem fala primeiro',
      decision: 'speaker',
      variants: [{ lines: [say('aldren', 'Eu escuto um de vocês, um por vez. Quem fala?')] }],
    },
    {
      focus: 17,
      act: 'transformation',
      title: 'A porta do espelho',
      variants: [
        {
          lines: [
            tell('Atrás da lareira, uma porta de madeira velha.'),
            say('aldren', 'Ela dá para a Fenda. É por ali que se sai da névoa.'),
          ],
        },
      ],
      lit: [tell('Na mesa do espelho, há uma cadeira a mais.')],
    },
    {
      focus: 18,
      act: 'results',
      title: 'Aldren, o Cavaleiro Vazio',
      boss: true,
      variants: [
        {
          when: disarmed,
          boss: { outcome: 'disarmed' },
          lines: [tell('A luta tem um golpe só. Depois, Aldren abaixa a espada.')],
        },
        {
          when: cracked,
          boss: { outcome: 'cracked' },
          lines: [tell('No meio da luta, a armadura racha. Ele para, a mão no peito.')],
        },
        {
          boss: { outcome: 'whole' },
          lines: [tell('A armadura aguenta até o fim. A luta não tem pausa.')],
        },
      ],
      also: [
        {
          when: 'forja-apagada',
          lines: [tell('A armadura já não se refaz. Cada golpe deixa uma marca, e ele repara.')],
        },
        {
          when: { none: ['forja-apagada'] },
          lines: [tell('O último golpe é de Gloin.'), say('gloin', 'Está bom.')],
        },
        { when: 'grolm-livre', lines: [tell('A tribo de Grolm entra pelo lado, e Aldren hesita.')] },
        {
          when: 'armadura-lembrada',
          lines: [tell('A Armadura Oca ajoelha ao lado do espelho e fica até o fim.')],
        },
        {
          when: 'estandarte-levado',
          lines: [tell('Você ergue o estandarte. Aldren o olha, e abaixa a espada meio dedo.')],
        },
        {
          when: { answered: { decision: 'banner', options: ['mend'] } },
          lines: [tell('Ele olha demais para a costura.')],
        },
        { when: 'promessa', lines: [say('korga', 'Ninguém fica para trás!')] },
        {
          when: 'badalo-devolvido',
          lines: [tell('O sino de Orvalho toca de longe, e a névoa fica mais fina.')],
        },
        {
          when: { all: ['verdade-bram'], answered: { decision: 'speaker', options: ['bram'] } },
          lines: [tell('Bram segura a porta, sem peso na voz.')],
        },
        {
          when: { all: ['bram-poupado'], answered: { decision: 'speaker', options: ['bram'] } },
          lines: [tell('Bram não consegue olhar para Aldren.')],
        },
        { when: spoke('nara'), lines: [tell('Nara estende o lenço a Aldren, sem dizer nada.')] },
        { when: spoke('gloin'), lines: [tell('Gloin põe a mão no fecho do elmo.')] },
        { when: spoke('pip'), lines: [tell('Pip lê em voz alta, e a lareira acende uma brasa.')] },
        { when: spoke('arquivista'), lines: [tell('O arquivista abaixa a cabeça.')] },
        { when: spoke('ivo'), lines: [tell('Ivo canta.')] },
      ],
    },
    {
      focus: 19,
      act: 'results',
      title: 'O elmo',
      variants: [
        {
          when: disarmed,
          lines: [
            tell('Aldren põe a espada no chão e tira o elmo com as duas mãos.'),
            say('aldren', 'Eu não queria sentir, mas senti. Está tudo bem.'),
          ],
        },
        {
          when: cracked,
          decision: 'helm',
          lines: [
            tell('Aldren cai de joelhos, as rachaduras brilhando de azul.'),
            say('aldren', 'Eu poderia continuar. Mas não sei mais por quê.'),
          ],
        },
        {
          lines: [say('aldren', 'Obrigado por voltar.'), tell('A névoa cai com ele. Lio é encontrado.')],
        },
      ],
    },
    {
      focus: 20,
      act: 'results',
      title: 'A mesa completa',
      variants: [{ lines: [tell('A névoa começa a sair do salão, como fumaça de uma sala.')] }],
    },
  ],
  sides: [
    {
      // o remendo do estandarte: só começa pela escolha
      id: 'mend',
      after: 0,
      when: { answered: { decision: 'banner', options: ['mend'] } },
      steps: [
        {
          title: 'O remendo',
          lines: [tell('Gloin costura em silêncio, com linha de forja. O símbolo fica inteiro.')],
        },
      ],
    },
    {
      id: 'mantle',
      after: 17,
      needsLamp: true,
      steps: [
        {
          title: 'A Cadeira de Lio',
          decision: 'mantle',
          lines: [
            tell('Uma cadeira pequena, de madeira clara, com um manto azul dobrado sobre o assento.'),
            tell('Alguém o dobrou com cuidado, mas nunca o vestiu.'),
          ],
        },
        {
          title: 'A Cadeira de Lio',
          lines: [tell('Vocês voltam à porta, e Brasa vai na frente.')],
        },
      ],
    },
  ],
  endings: {
    whole: {
      id: 'whole',
      mark: 'final-inteiro',
      companions: [...EVERYONE],
      title: 'O Cavaleiro Inteiro',
      relic: 'A Armadura Vazia',
      hook: 'No Saguão fica uma cadeira que ninguém ocupa.',
      lines: [
        tell('No fim da estrada, uma figura magra de manto azul risca uma marca numa pedra.'),
        say('lio', 'Vocês demoraram. Eu marquei a trilha toda.'),
      ],
      also: [
        { when: 'resposta-lio', lines: [say('lio', 'Sinto falta dele. E estou aliviado.')] },
        { when: 'resposta-aldren', lines: [say('lio', 'Como ele estava?')] },
        { when: 'manto-de-lio', lines: [tell('Você devolve o manto a Lio.')] },
        { when: { none: ['manto-de-lio'] }, lines: [tell('Lio encontra o manto na cadeira.')] },
        { when: 'nara-fica', lines: [tell('A cadeira de Nara fica vazia, por enquanto.')] },
      ],
    },
    cracked: {
      id: 'cracked',
      mark: 'final-rachado',
      companions: [...EVERYONE],
      title: 'O Cavaleiro Rachado',
      relic: 'O Giz de Lio',
      hook: 'No mapa há uma porta que ninguém abre.',
      lines: [
        tell('Sem névoa, Aldren parece menor. Lio, na porta, o olha sem dizer nada.'),
        say('aldren', 'Eu volto um dia. Quando souber como.'),
        tell('No dia seguinte, Lio se senta na cadeira dele sem saber por quê.'),
      ],
      also: [
        {
          when: 'mao-estendida',
          lines: [tell('A espada fica sobre a mesa, com o cabo virado para a cadeira dele.')],
        },
        { when: 'estandarte-levado', lines: [tell('Ele leva um pedaço do estandarte consigo.')] },
        { when: 'manto-de-lio', lines: [tell('Você devolve o manto a Lio.')] },
        { when: 'nara-fica', lines: [tell('A cadeira de Nara fica vazia, por enquanto.')] },
      ],
    },
    disarmed: {
      id: 'disarmed',
      mark: 'final-desarmado',
      companions: [...EVERYONE],
      title: 'Aldren Desarmado',
      relic: 'A Mesa Completa',
      hook: 'A mesa está cheia, e há nela um mapa que ninguém desenhou.',
      lines: [
        tell('Aldren põe o elmo sobre a mesa. Na porta, Lio espera com giz na mão.'),
        say('lio', 'Foi mais fácil do que eu pensava. Ele voltou na hora.'),
        tell('A última cadeira da mesa é de Aldren.'),
      ],
      also: [
        {
          when: 'nara-fica',
          lines: [tell('Aldren traz Nara pela mão e pede desculpa a ela, na frente de todos.')],
        },
        { when: 'manto-de-lio', lines: [tell('Aldren põe o manto sobre os ombros de Lio.')] },
        {
          when: { any: ['cancao-verdade', 'cancao-esperanca'] },
          lines: [tell('Ivo canta a canção inteira, uma vez, e nunca mais.')],
        },
        { when: 'fitas-soltas', lines: [tell('Pip fecha o caderno de vez e o deixa na mesa.')] },
      ],
    },
  },
  visit: {
    after: 3,
    when: { all: ['nara-fica'], none: ['final-desarmado', 'nara-voltou'] },
    mark: 'nara-voltou',
    title: 'O lenço no encosto',
    lines: [
      tell('A porta do Saguão abre tarde. Nara está do lado de fora, com lama até os joelhos.'),
      say('nara', 'Esperei até entender que ninguém ia me mandar embora daqui.'),
      tell('Ela tira o lenço do encosto da cadeira, amarra no braço e se senta.'),
    ],
  },
  endingOrder: [
    { id: 'disarmed', needs: [disarmed] },
    { id: 'cracked', needs: [cracked, 'mao-estendida'] },
    { id: 'whole', needs: [] },
  ],
};
