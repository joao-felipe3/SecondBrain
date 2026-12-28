import type {
  DialogueLine,
  MarkRule,
  RegionContent,
  RibbonId,
  RibbonState,
  Speaker,
} from '../adventure.types';

// Região 3, o Pântano das Promessas. O roteiro está em Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-PANTANO.md (rascunho v1).
// Os números (junco, dados, custos) são de partida; o ganho do recurso saiu de simulação (20/12/2026).

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });
const tell = (text: string) => say('narrador', text);

/** Nara acompanha quem a trouxe da Floresta ou a buscou na margem. */
const nara: MarkRule = { any: ['nara', 'nara-resgatada'] };
const worn = (id: RibbonId, state: RibbonState = 'active') => ({ id, state });

const loosenSapo = {
  id: 'loose',
  label: 'Soltar a fita',
  loosens: 'sapo' as const,
  text: 'Gloin desata o nó. O sapo suspira: "Eu sabia."',
};
const forgotten = { loosens: 'sapo' as const, text: 'A fita afrouxa sozinha. Ninguém cobra nada.' };

const decisions: RegionContent['decisions'] = {
  toll: {
    id: 'toll',
    options: [
      {
        id: 'big',
        label: 'Prometer grande: "Volto com tudo o que o pântano precisa"',
        stock: 3,
        ribbon: 'sapo',
        mark: 'fita-sapo',
        remembers: 'O sapo vai se lembrar disso.',
        text: 'Ele fica encantado. Uma fita grande aparece no seu pulso.',
      },
      {
        id: 'small',
        label: 'Prometer pouco: "Devolvo o bilhete que você me der"',
        stock: 1,
        ribbon: 'sapo',
        mark: 'fita-sapo',
        remembers: 'O sapo vai se lembrar disso.',
        text: 'Ele anota, desconfiado. Uma fita pequena aparece no seu pulso.',
      },
      {
        id: 'pay',
        label: 'Pagar o pedágio',
        mark: 'pedagio-pago',
        stock: -2,
        text: 'Ele conta duas vezes e rasga o bilhete.',
      },
    ],
    skip: {
      decider: 'gloin',
      stock: -2,
      text: 'Gloin paga o pedágio sem uma palavra e olha para o outro lado.',
    },
  },
  'collect-big': {
    id: 'collect-big',
    options: [
      {
        id: 'keep',
        label: 'Cumprir',
        starts: 'bog',
        text: 'Há um contrato longo no brejo. Você arregaça as mangas.',
      },
      loosenSapo,
    ],
    skip: forgotten,
  },
  'collect-small': {
    id: 'collect-small',
    options: [
      { id: 'keep', label: 'Cumprir', starts: 'errand', text: 'É só um bilhete até uma cabana.' },
      loosenSapo,
    ],
    skip: forgotten,
  },
  wisp: {
    id: 'wisp',
    options: [
      {
        id: 'follow',
        label: 'Seguir, prometendo ir até o fim',
        stock: 2,
        ribbon: 'chama',
        mark: 'chama-seguida',
        text: 'A chama acende os juncos e abre uma passagem.',
      },
      {
        id: 'prove',
        label: 'Pedir que prove o atalho',
        mark: 'atalho-provado',
        check: {
          target: 9,
          onFail: { text: 'A chama se atrapalha. Vocês seguem pela passarela, mais devagar.' },
        },
        text: 'Ela mostra o caminho sem pedir nada em troca.',
      },
      {
        id: 'ignore',
        label: 'Seguir pela passarela',
        text: 'A chama some, e Bram diz: "Ela estava sozinha."',
      },
    ],
    skip: {
      decider: 'brasa',
      mark: 'chama-seguida',
      text: 'Brasa segue a chama para dentro dos juncos. Vocês vão atrás.',
    },
  },
  ambush: {
    id: 'ambush',
    options: [
      {
        id: 'talk',
        label: 'Negociar',
        mark: 'emboscada-negociada',
        markNeedsSuccess: true,
        check: { target: 9, onFail: { text: 'Eles não ouvem. A luta é curta, e ninguém se machuca.' } },
        remembers: 'Os sapos vão se lembrar disso.',
        text: 'Eles baixam as lanças, e um deles conta onde Morga guarda as fitas.',
      },
      {
        id: 'surprise',
        label: 'Surpreender os sapos',
        mark: 'sapos-surpreendidos',
        stock: 2,
        remembers: 'Os sapos vão se lembrar disso.',
        text: 'Você chega primeiro. A luta é curta, e o saque vem maior.',
      },
      {
        id: 'detour',
        label: 'Desviar com Tomé',
        mark: 'desvio-tome',
        when: 'tome',
        text: 'Tomé guia por um caminho lateral e volta a Orvalho com um recado seu.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'emboscada-negociada',
      text: 'Bram abaixa a lança de um sapo com a mão e fala devagar. Eles o ouvem.',
    },
  },
  guilt: {
    id: 'guilt',
    options: [
      {
        id: 'everyone',
        label: '"Todo mundo corre"',
        bonds: { korga: 1 },
        text: 'Korga fecha os olhos. "Eu devia ter ficado."',
      },
      {
        id: 'heard',
        label: '"Você ouviu e não parou"',
        bonds: { korga: 2, pip: 1 },
        remembers: 'Korga vai se lembrar disso.',
        text: 'Ele assente. Pip levanta a cabeça pela primeira vez.',
      },
    ],
    skip: {
      decider: 'brasa',
      bonds: { korga: 1, pip: 1 },
      text: 'Brasa pula no colo de Pip e se aninha. Korga vê, e fala sozinho.',
    },
  },
  shore: {
    id: 'shore',
    options: [
      {
        id: 'promise',
        label: 'Prometer que volta por ela',
        mark: 'nara-resgatada',
        ribbon: 'nara',
        remembers: 'Nara vai se lembrar disso.',
        text: 'Nara aceita sair da lama, e fica esperando a sua fita.',
      },
      {
        id: 'stay',
        label: 'Ficar ao lado dela, sem prometer nada',
        mark: 'nara-resgatada',
        text: 'Vocês passam um tempo em silêncio. Ela se levanta sozinha.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'nara-resgatada',
      bonds: { bram: 1 },
      text: 'Bram lava o lenço cinza dela na água. Ela olha para ele, e ri.',
    },
  },
  ferry: {
    id: 'ferry',
    options: [
      {
        id: 'wait',
        label: 'Deixar Pip esperar na balsa',
        bonds: { pip: 1 },
        remembers: 'Pip vai se lembrar disso.',
        text: 'Ele agradece e fica de sentinela.',
      },
      {
        id: 'pay',
        label: 'Pedir que venha, pagando a balsa',
        stock: -3,
        bonds: { pip: 2 },
        remembers: 'Pip vai se lembrar disso.',
        text: 'Pip hesita, segura a mão de Korga e entra.',
      },
      {
        id: 'row',
        herbs: -1,
        label: 'Pedir que venha, e remar',
        bonds: { pip: 2 },
        remembers: 'Pip vai se lembrar disso.',
        text: 'Pip hesita, segura a mão de Korga e entra. Os braços vão doer.',
      },
    ],
    skip: {
      decider: 'pip',
      bonds: { pip: 1 },
      text: 'Pip chega pelo caminho escondido, atrás da cabana, e espera lá.',
    },
  },
  'ferry-rumor': {
    id: 'ferry-rumor',
    options: [
      {
        id: 'follow',
        label: 'Procurar o barqueiro',
        mark: 'rumor-barqueiro',
        text: 'Pip marca o remanso no caderno.',
      },
      { id: 'pass', label: 'Ficar no seco', text: 'O barqueiro fica para outro dia.' },
    ],
    skip: { decider: 'brasa', text: 'Brasa boceja e não se mexe. Ninguém sai na chuva.' },
  },
  letter: {
    id: 'letter',
    options: [
      {
        id: 'now',
        label: 'Entregar a carta a Bram agora',
        mark: 'carta-entregue',
        bonds: { bram: 1 },
        text: 'Bram lê, dobra o papel e o guarda no peito.',
      },
      {
        id: 'keep',
        label: 'Guardar para entregar com Nara',
        mark: 'carta-guardada',
        text: 'Você guarda a caixinha no fundo da mochila.',
      },
    ],
    skip: {
      decider: 'brasa',
      mark: 'carta-entregue',
      bonds: { bram: 1 },
      text: 'Brasa abre a caixinha com os dentes e leva a carta direto a Bram.',
    },
  },
  lio: {
    id: 'lio',
    options: [
      {
        id: 'take',
        memory: 1,
        label: 'Levar a fita',
        mark: 'fita-de-lio',
        text: 'Você a guarda no bolso, sem contar a ninguém.',
      },
      {
        id: 'show',
        label: 'Mostrar a Korga',
        mark: 'fita-de-lio',
        bonds: { korga: 1 },
        text: '"Ele prometeu. Eu prometi. Nós dois quebramos."',
      },
    ],
    skip: {
      decider: 'pip',
      mark: 'fita-de-lio',
      text: 'Pip copia a fita no caderno, letra por letra, e a deixa no galho.',
    },
  },
  'korga-ribbon': {
    id: 'korga-ribbon',
    omen: {
      lit: 'A fita que sai de Pip passa para o pulso de Korga, e um dia alguém vai cobrar a mesma palavra.',
    },
    options: [
      {
        id: 'again',
        label: 'Deixar Korga prometer de novo',
        mark: 'promessa',
        remembers: 'Korga vai se lembrar disso.',
        text: 'Korga repete a promessa, com a voz grossa. A fita de Pip se desfaz.',
      },
      {
        id: 'break',
        label: 'Quebrar o trato e pagar o preço',
        mark: 'trato-quebrado',
        text: 'Korga recusa. Morga fecha os olhos: "Eu sabia."',
      },
    ],
    skip: {
      decider: 'korga',
      mark: 'promessa',
      text: 'Korga estende o pulso antes de você falar. "Eu prometo."',
    },
  },
  ribbons: {
    id: 'ribbons',
    weighty: true,
    omen: {
      lit: 'Soltas, a água clareia e Pip escreve uma página em branco. Guardadas, cada promessa continua à espera de quem a deu.',
      dark: 'Pip aperta o caderno contra o peito e olha para a árvore de fitas, sem saber qual pesa menos.',
    },
    options: [
      {
        id: 'release',
        label: 'Soltar todas as fitas',
        mark: 'fitas-soltas',
        text: 'Os nós se desatam de uma vez, e as fitas voam. Você reconhece alguns nomes.',
      },
      {
        id: 'keep',
        label: 'Deixar Morga guardando',
        mark: 'fitas-com-morga',
        text: 'Ela abaixa a cabeça. "Obrigada."',
      },
    ],
    skip: {
      decider: 'pip',
      mark: 'fitas-soltas',
      text: 'Pip copia todas as fitas, nome por nome. Depois pede a Morga que as solte.',
    },
  },
};

export const SWAMP: RegionContent = {
  tuning: {
    length: 28,
    startingHerbs: 0,
    startingBonds: { bram: 2, nara: 2, gloin: 2, korga: 1, pip: 1 },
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
      title: 'O bilhete molhado',
      variants: [
        {
          when: 'tome',
          lines: [
            tell('No mapa há uma passarela torta sobre água escura, com uma fita na ponta.'),
            tell('Gloin empurra um bilhete molhado: "Entreguei. Prometo. — Kor".'),
            say('tome', 'Os sapos do Pântano estão com a passarela. Eu levo vocês até a entrada.'),
          ],
        },
        {
          lines: [
            tell('No mapa há uma passarela torta sobre água escura, com uma fita na ponta.'),
            tell('Um bilhete chega pela janela, boiando numa poça: "Entreguei. Prometo. — Kor".'),
          ],
        },
      ],
      also: [
        {
          when: { none: ['nara'] },
          lines: [
            tell('No verso, outra mão: "Uma batedora de lenço vermelho passou aqui, com um cavaleiro."'),
          ],
        },
        {
          when: 'badalo-devolvido',
          lines: [
            say('agda', 'O sino toca inteiro. Mas toca de longe, como se alguém não quisesse ouvir.'),
          ],
        },
      ],
    },
    {
      focus: 2,
      act: 'call',
      title: 'O portão dos bilhetes',
      variants: [
        {
          when: 'fiapo',
          lines: [
            say('sapo', 'Ninguém passa sem prometer.'),
            tell('De longe, Fiapo assobia. O sapo dá de ombros.'),
            say('sapo', 'Amigo de goblin passa.'),
          ],
        },
        {
          when: 'tome',
          lines: [
            say('sapo', 'Ninguém passa sem prometer.'),
            say('tome', 'É o Bartô. Ele só gosta de ser ouvido.'),
          ],
        },
        {
          lines: [
            tell('Um sapo gordo barra a passarela, com um colar de bilhetes molhados.'),
            say('sapo', 'Ninguém passa sem prometer.'),
            say('gloin', 'Junco bom nessa lança. Quem faz isso tem tempo.'),
          ],
        },
      ],
    },
    {
      focus: 3,
      act: 'call',
      title: 'O pedágio',
      variants: [
        {
          when: 'fiapo',
          lines: [tell('O sapo finge que não vê vocês. Brasa finge que não vê o sapo.')],
        },
        {
          decision: 'toll',
          lines: [
            say('sapo', 'Uma promessa ou dois juncos.'),
            say('sapo', 'Eu anoto. Eu sempre anoto.'),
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
            tell('Brasa dorme no colo de Gloin, e a lamparina de Bram brilha na água.'),
            say('bram', 'Aqui até o silêncio tem dono.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P1',
          bonds: { bram: 1 },
          lines: [
            tell('Bram conta as gotas na lamparina e desiste na quarta. Brasa a derruba de propósito.'),
            say('bram', 'Em anão, é pecado contar o que não se pode terminar.'),
          ],
        },
        {
          id: 'P2',
          when: nara,
          bonds: { nara: 1, bram: 1 },
          lines: [
            say('nara', 'Eu gosto de achar que quem sumiu volta se a gente deixar um sinal.'),
            say('bram', 'Eu deixei três anos.'),
          ],
        },
        {
          id: 'P3',
          when: { ribbons: [worn('sapo')] },
          lines: [say('gloin', 'Nó bonito. Nó honesto não se faz com pressa.')],
        },
      ],
    },
    {
      focus: 5,
      act: 'crisis',
      title: 'O fogo-fátuo',
      decision: 'wisp',
      variants: [
        {
          lines: [
            tell('Uma chama azul flutua à beira da passarela, e tem rosto.'),
            say('fogo', 'Sei um atalho, mas alguém tem de me seguir até o fim.'),
          ],
        },
      ],
    },
    {
      focus: 6,
      act: 'crisis',
      title: 'A passarela',
      variants: [
        {
          lines: [
            tell('As tábuas têm nomes pintados, cada uma de uma cor.'),
            say('gloin', 'Cada tábua é uma promessa que alguém cumpriu. As que sumiram, não.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P4',
          lines: [say('gloin', 'Esta está em branco. Ninguém prometeu aqui, ou prometeu e esqueceu.')],
        },
        {
          id: 'P5',
          when: { maxActive: 0 },
          lines: [
            tell('Na água escura, o seu reflexo não tem fitas.'),
            say('bram', 'Você é bom de largar mão.'),
          ],
        },
      ],
    },
    {
      focus: 7,
      act: 'crisis',
      title: 'O sapo cobra',
      variants: [
        {
          when: { ribbons: [worn('sapo')], answered: { decision: 'toll', options: ['big'] } },
          fixed: true,
          decision: 'collect-big',
          lines: [say('sapo', 'Prometeu voltar com tudo. Cadê?')],
        },
        {
          when: { ribbons: [worn('sapo')] },
          fixed: true,
          decision: 'collect-small',
          lines: [say('sapo', 'Prometeu devolver o bilhete. Aqui está ele.')],
        },
        {
          lines: [
            say('sapo', 'Foi você que prometeu isso.'),
            tell('Você nunca escreveu esse bilhete, e o sapo ri.'),
            say('sapo', 'Eu só queria ver a sua cara.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P7',
          when: { none: ['fita-sapo'] },
          lines: [
            say('sapo', 'Promessa de ladrão, promessa de rei, promessa de criança.'),
            say('sapo', 'Esta última eu não consigo ler.'),
          ],
        },
      ],
    },
    {
      focus: 8,
      act: 'crisis',
      title: 'A emboscada',
      decision: 'ambush',
      variants: [
        {
          when: 'tome',
          lines: [
            say('tome', 'Eu vi eles armarem. Atrás da terceira lanterna.'),
            tell('São sapos de Morga, e só querem recolher quem passa sem fita.'),
          ],
        },
        {
          lines: [
            tell('Uma lança passa rente à orelha de Brasa. Sapos de Morga, atrás dos juncos.'),
            tell('Eles não querem lutar: só recolher quem passa sem fita.'),
          ],
        },
      ],
    },
    {
      focus: 9,
      act: 'crisis',
      title: 'Pausa',
      variants: [
        {
          lines: [
            say('bram', 'Anão não gosta de pé molhado.'),
            say('bram', 'Anão não gosta de promessa sem terra firme.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P8',
          bonds: { gloin: 1 },
          lines: [
            tell('Gloin ferve junco numa panela. Ninguém gosta, e todos comem.'),
            say('gloin', 'Eu cozinharia melhor se me deixassem refazer.'),
          ],
        },
        {
          id: 'P9',
          when: 'chama-seguida',
          lines: [tell('Uma luz azul volta sempre ao mesmo galho, e Brasa a acompanha.')],
        },
      ],
    },
    {
      focus: 10,
      act: 'transformation',
      title: 'A cabana de Korga',
      variants: [
        {
          lines: [
            tell('Um orc enorme, de ombros caídos, afia uma lança que ninguém usa.'),
            say('korga', 'Eu tinha uma coisa para dizer a alguém. Esqueci a quem.'),
            tell('Brasa pula no colo dele, e ele não reclama.'),
          ],
        },
      ],
      also: [{ when: nara, lines: [tell('Nara senta no chão ao lado dele sem dizer nada.')] }],
    },
    {
      focus: 11,
      act: 'transformation',
      title: 'O pequeno encapuzado',
      bonds: { korga: 1, pip: 1 },
      variants: [
        {
          lines: [
            tell('Num canto, um pequeno encapuzado escreve num caderno, e a pena para no ar.'),
            say('pip', 'Eu não sou aquele que você procura. Eu só anoto.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P10',
          bonds: { pip: 1, korga: 1 },
          lines: [
            tell('Um pequeno encapuzado anota o seu nome, risca, e escreve de novo, mais firme.'),
            say('pip', 'Desculpe. Hábito.'),
          ],
        },
        {
          id: 'P11',
          bonds: { korga: 1, pip: 1 },
          lines: [
            tell('Um pequeno encapuzado mostra a Korga a coluna do "cumpriu".'),
            tell('Korga conta três com os dedos, e fica olhando as mãos.'),
          ],
        },
      ],
    },
    {
      focus: 12,
      act: 'transformation',
      title: 'O caderno de Pip',
      variants: [
        {
          lines: [
            tell('Em quase toda linha, uma palavra: "prometo". A coluna do "cumpriu" é bem curta.'),
            say('pip', 'Eu anoto tudo, mas não decido nada. Fiz um trato, e o trato decide por mim.'),
          ],
        },
      ],
      also: [
        {
          when: { active: 1 },
          lines: [tell('Pip lê em voz alta as fitas do seu pulso, sem julgar.')],
        },
        {
          when: { ribbons: [{ state: 'loose' }] },
          lines: [tell('Ele anota as soltas, e muda de assunto.')],
        },
      ],
    },
    {
      focus: 13,
      act: 'transformation',
      title: 'Chuva na cabana',
      decision: 'ferry-rumor',
      variants: [
        {
          lines: [
            tell('A chuva faz da cabana o único lugar seco por quilômetros.'),
            say('pip', 'Dizem que um barqueiro leva promessas para o outro lado da água.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P12',
          lines: [
            tell('Korga bate a lança no compasso de uma goteira.'),
            say('pip', 'Dizem que um barqueiro leva promessas assim, uma de cada vez.'),
          ],
        },
        {
          id: 'P13',
          bonds: { korga: 1, pip: 1 },
          lines: [
            say('korga', 'Guardo esta pedra desde o dia em que perdi Pip. Para lembrar de não correr.'),
            say('pip', 'Dizem que um barqueiro guarda coisas assim.'),
          ],
        },
      ],
    },
    {
      focus: 14,
      act: 'transformation',
      title: 'O que Korga quebrou',
      decision: 'guilt',
      variants: [
        {
          lines: [
            say(
              'korga',
              'A guilda prometia que ninguém fica para trás. Na Fenda, eu ouvi Pip chamar e corri.',
            ),
            say(
              'pip',
              'Morga esperava. Prometi guardar os bilhetes dela para que deixasse Korga em paz.',
            ),
          ],
        },
      ],
    },
    {
      focus: 15,
      act: 'transformation',
      title: 'O jantar na cabana',
      bonds: { pip: 1 },
      variants: [
        {
          lines: [
            tell('Korga divide uma sopa de junco. Pip fala sem ser perguntado.'),
            say('pip', 'Eu tinha medo de você, Korga. Hoje eu tenho medo por você.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P14',
          bonds: { korga: 1, pip: 1 },
          lines: [
            say('pip', 'Quero que alguém leia o meu caderno quando eu não estiver aqui.'),
            say('korga', 'Eu aprendo a ler.'),
          ],
        },
        {
          id: 'P15',
          bonds: { korga: 1, pip: 1 },
          lines: [
            say('korga', 'Segure a lança. Eu ainda não consigo largá-la.'),
            tell('Pip quase cai para trás, e os dois riem pela primeira vez.'),
          ],
        },
      ],
    },
    {
      focus: 16,
      act: 'transformation',
      title: 'Korga e Pip vêm junto',
      variants: [
        {
          lines: [
            tell('Korga pendura a lança nas costas, e Pip prende o caderno no cinto.'),
            say('pip', 'Eu só vou como cronista. Se precisar de coragem, procure outro.'),
          ],
        },
      ],
    },
    {
      focus: 17,
      act: 'results',
      title: 'O cavaleiro na margem',
      lit: [tell('A lama já sobe pelas botas de quem espera ali.')],
      variants: [
        {
          when: 'nara',
          lines: [
            tell('Do outro lado da água, um cavaleiro de armadura, parado como estátua.'),
            say('nara', 'Eu o vi em outro lugar. Ele perguntava se alguém ainda procurava por nós.'),
          ],
        },
        {
          decision: 'shore',
          lines: [
            tell('Na outra margem, um cavaleiro imóvel. Ao lado, na lama, a batedora de lenço cinza.'),
            say('nara', 'Ele pediu que eu esperasse. Prometi.'),
          ],
        },
      ],
    },
    {
      focus: 18,
      act: 'results',
      title: 'Um toco para três',
      variants: [
        {
          lines: [
            tell('Nara, Korga e Bram dividem o mesmo toco.'),
            tell('Ninguém fala de Aldren, e todos pensam nele.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P16',
          when: nara,
          bonds: { nara: 1, bram: 1 },
          lines: [
            say('nara', 'Eu prometi esperar. Mas ninguém me disse até quando.'),
            say('bram', 'Eu esperei você. Três anos.'),
          ],
        },
      ],
    },
    {
      focus: 19,
      act: 'results',
      title: 'As fitas penduradas',
      variants: [
        {
          lines: [
            tell('Na beira da ilha, centenas de fitas penduradas em galhos, em nós frouxos.'),
            tell('Cada uma é uma promessa. Algumas têm nomes.'),
          ],
        },
      ],
      also: [
        {
          when: { ribbons: [{ state: 'loose' }] },
          lines: [tell('Uma delas tem o seu nome. Pip a desvia com o pé, sem dizer nada.')],
        },
        {
          when: { ribbons: [{ state: 'kept' }] },
          lines: [tell('Há um galho vazio onde estaria a que você cumpriu.')],
        },
      ],
    },
    {
      focus: 20,
      act: 'results',
      title: 'O que você prometeu',
      variants: [
        {
          when: { ribbons: [worn('chama'), worn('nara')] },
          deed: { keeps: ['chama', 'nara'], bonds: { nara: 1 } },
          lines: [
            say('fogo', 'Só queria ver o céu.'),
            tell('Ele se apaga, sorrindo. Depois você volta por Nara, a tempo.'),
          ],
        },
        {
          when: { ribbons: [worn('chama')] },
          deed: { keeps: ['chama'] },
          lines: [
            tell('Você leva o fogo-fátuo até uma clareira cercada de juncos.'),
            say('fogo', 'Só queria ver o céu.'),
            tell('Ele se apaga, sorrindo.'),
          ],
        },
        {
          when: { ribbons: [worn('nara')] },
          deed: { keeps: ['nara'], bonds: { nara: 1 } },
          lines: [
            tell('Você volta por Nara no tempo certo, e a leva em segurança.'),
            say('nara', 'Você voltou.'),
          ],
        },
        {
          deed: { bonds: { gloin: 1 } },
          lines: [tell('Uma pausa curta. Gloin mostra uma ferramenta que fez em segredo.')],
        },
      ],
    },
    {
      focus: 21,
      act: 'results',
      title: 'Antes da ilha',
      variants: [
        {
          lines: [
            tell('A ponte de cordas balança, e ninguém quer ser o primeiro.'),
            tell('Brasa entra na ponte, e a escolha está feita.'),
          ],
        },
      ],
      pool: [
        {
          id: 'P18',
          bonds: { gloin: 1 },
          lines: [say('gloin', 'Corda boa. Quem a fez sabia terminar.'), say('pip', 'Foi Morga.')],
        },
        {
          id: 'P19',
          when: { active: 3 },
          bonds: { pip: 1 },
          lines: [
            say('pip', 'Você leva três.'),
            tell('Quando você dorme, ele acende a lamparina do seu lado.'),
          ],
        },
      ],
    },
    {
      focus: 22,
      act: 'results',
      title: 'A balsa de Morga',
      decision: 'ferry',
      variants: [{ lines: [say('pip', 'Ela me conhece. Se eu entrar, vai se lembrar do trato.')] }],
    },
    {
      focus: 23,
      act: 'results',
      title: 'A beira da ilha',
      lit: [
        tell('Uma fita só, pendurada num cajado. Duas mãos em volta dela, uma grande e uma pequena.'),
      ],
      variants: [
        { lines: [tell('Uma cabana torta, um caldeirão sem fogo e uma árvore cheia de fitas.')] },
      ],
      pool: [
        {
          id: 'P20',
          lines: [
            tell('Há um pote de mel na janela e uma poltrona gasta, onde Brasa se deita.'),
            say('korga', 'Ela mora aqui.'),
          ],
        },
        {
          id: 'P21',
          when: { ribbons: [{ state: 'kept' }] },
          bonds: { pip: 1 },
          lines: [
            say('pip', 'Aqui estaria a que você cumpriu.'),
            tell('Ele abre o caderno e escreve: "cumpriu".'),
          ],
        },
      ],
    },
    {
      focus: 24,
      act: 'results',
      title: 'Morga e a fita de Korga',
      decision: 'korga-ribbon',
      variants: [
        {
          lines: [
            say('morga', 'Eu guardo o que ninguém cumpre. Alguém tem de guardar.'),
            say('morga', 'Esta é a sua, orc: prometa outra vez, eu a desfaço, e o pequeno é livre.'),
          ],
        },
      ],
    },
    {
      focus: 25,
      act: 'results',
      title: 'A fita de Pip',
      variants: [
        {
          when: { any: ['promessa'] },
          fixed: true,
          lines: [say('pip', 'Três anos. Eu tinha esquecido como o ar é de outra cor.')],
        },
        {
          lines: [
            tell('Pip dobra a ponta da fita e a prende debaixo da bota.'),
            say('pip', 'Não pesa. Só lembra.'),
          ],
        },
      ],
      also: [
        {
          when: 'carta-guardada',
          lines: [tell('Você entrega a caixinha com Nara ao lado. Bram lê, e guarda o papel no peito.')],
        },
      ],
      pool: [
        {
          id: 'P22',
          when: { none: ['promessa'] },
          bonds: { pip: 1 },
          lines: [
            say('korga', 'Eu devia ter prometido.'),
            say('pip', 'Ninguém devia nada. Você só teve medo de segurar o que prometeu.'),
          ],
        },
      ],
    },
    {
      focus: 26,
      act: 'results',
      title: 'A porta da cabana',
      variants: [
        {
          lines: [
            say('morga', 'Eu não quero lutar. Mas o pântano não aceita fita solta.'),
            say('morga', 'Um dia alguém vai querer essa fita de volta.'),
          ],
        },
      ],
      also: [
        { when: 'emboscada-negociada', lines: [tell('Os sapos formam fila ao seu lado, desarmados.')] },
      ],
    },
    {
      focus: 27,
      act: 'results',
      title: 'Morga, a Bruxa do Lodo',
      boss: true,
      variants: [
        {
          when: { any: ['promessa'], word: 3 },
          boss: { outcome: 'yielded', decision: 'ribbons' },
          lines: [
            say('morga', 'Alguém cumpriu.'),
            tell('Ela abaixa o cajado. A luta é curta, e acaba numa conversa.'),
            say(
              'morga',
              'Se soltar as fitas, ninguém lembra. Se não soltar, alguém tem de guardar, e eu cansei.',
            ),
          ],
        },
        {
          when: 'emboscada-negociada',
          boss: { outcome: 'accepted', decision: 'ribbons' },
          lines: [
            tell('Morga vê os sapos parados entre vocês e apoia o cajado no chão. Não há luta.'),
            say('morga', 'Se eles confiam em você, eu escuto.'),
            say(
              'morga',
              'Se soltar as fitas, ninguém lembra. Se não soltar, alguém tem de guardar, e eu cansei.',
            ),
          ],
        },
        {
          boss: { outcome: 'defeated', decision: 'ribbons' },
          lines: [
            tell('Morga cai sem rancor, e as fitas se agitam ao vento.'),
            say(
              'morga',
              'Se soltar as fitas, ninguém lembra. Se não soltar, alguém tem de guardar, e eu cansei.',
            ),
          ],
        },
      ],
      also: [
        {
          when: { ribbons: [worn('sapo', 'kept')] },
          lines: [tell('Bartô entra na ilha com o bilhete na mão e o entrega a Morga.')],
        },
        { when: 'emboscada-negociada', lines: [tell('Os sapos pedem a Morga que pare.')] },
        {
          when: { ribbons: [worn('chama', 'kept')] },
          lines: [tell('O fogo-fátuo aparece e pousa no cajado dela.')],
        },
        { when: 'nara-resgatada', lines: [say('nara', 'Esta é minha. Pode soltar.')] },
      ],
    },
    {
      focus: 28,
      act: 'results',
      title: 'O que o pântano prometeu',
      variants: [
        {
          lines: [
            tell('Korga assume o mural ao lado de Agda.'),
            tell('Pip fica com a pena da crônica.'),
          ],
        },
      ],
    },
  ],
  sides: [
    {
      id: 'bog',
      after: 0,
      steps: [
        {
          title: 'O contrato do brejo',
          lines: [tell('Vocês colhem junco no brejo até os braços doerem.')],
        },
        {
          title: 'O contrato do brejo',
          deed: { keeps: ['sapo'] },
          lines: [say('sapo', 'Voltou com tudo.'), tell('Ele guarda o bilhete e sorri.')],
        },
      ],
    },
    {
      id: 'errand',
      after: 0,
      steps: [
        {
          title: 'O bilhete do sapo',
          deed: { keeps: ['sapo'] },
          lines: [tell('O bilhete chega à cabana certa, e a fita cai do seu pulso.')],
        },
      ],
    },
    {
      id: 'barqueiro',
      after: 18,
      when: 'rumor-barqueiro',
      steps: [
        {
          title: 'O Barqueiro',
          decision: 'letter',
          lines: [
            tell('Um barqueiro de capuz abre uma caixinha de madeira.'),
            say('barqueiro', 'Para Bram, de Nara. Três anos atrás, e ele nunca veio buscar.'),
          ],
          also: [{ when: nara, lines: [say('nara', 'Eu escrevi, e não mandei.')] }],
        },
        { title: 'O Barqueiro', lines: [tell('O barco some na névoa, com uma caixinha a menos.')] },
      ],
    },
    {
      id: 'fita-de-lio',
      after: 19,
      needsLamp: true,
      steps: [
        {
          title: 'A Fita de Lio',
          decision: 'lio',
          lines: [
            tell('Uma fita azul, mais velha que as outras: "Volto para buscar você. — Aldren".'),
            tell('Embaixo, um nome que alguém tentou arrancar e não conseguiu: LIO.'),
          ],
        },
        { title: 'A Fita de Lio', lines: [say('korga', 'Eu conhecia essa criança.')] },
        { title: 'A Fita de Lio', lines: [tell('Vocês voltam à passarela em silêncio.')] },
      ],
    },
  ],
  endings: {
    ribbon: {
      id: 'ribbon',
      companions: ['korga', 'pip'],
      title: 'A fita de Pip',
      relic: 'A Fita de Pip',
      hook: 'Nas Ruínas do Coro Mudo, falta uma página na crônica da missão da Fenda.',
      lines: [tell('Uma fita simples, sem nó. Quem a segura sabe quanto prometeu e quanto cumpriu.')],
      also: [
        { when: 'promessa', lines: [tell('Korga amarra a fita dele na mesa do mapa.')] },
        { when: 'fitas-soltas', lines: [tell('O pântano clareia, a água fica rasa e o céu aparece.')] },
        {
          when: 'badalo-devolvido',
          lines: [tell('De longe, no meio dos juncos, dá para ouvir o sino de Orvalho.')],
        },
        {
          when: 'forja-apagada',
          lines: [tell('Gloin pendura o rebite na cabana de Korga, com um prego novo.')],
        },
      ],
    },
  },
  endingOrder: [{ id: 'ribbon', needs: [] }],
};
