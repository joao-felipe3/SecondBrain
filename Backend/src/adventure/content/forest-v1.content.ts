import type { DialogueLine, RegionContent, Speaker } from '../adventure.types';

// A Floresta da versão 1 do roteiro, com 8 focos. Só serve a quem já tinha começado: não ganha cena nova.

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });

const decisions: RegionContent['decisions'] = {
  scout: {
    id: 'scout',
    options: [
      {
        id: 'help',
        label: 'Ajudar',
        herbs: -2,
        mark: 'atalho',
        text: 'O rapaz se apoia em você e volta a andar.',
      },
      {
        id: 'keep',
        label: 'Guardar as ervas',
        mark: 'pressa',
        text: 'Você segue em frente. Ele não chama de novo.',
      },
    ],
    skip: { text: 'Você avisa a vila e segue caminho.' },
  },
  trap: {
    id: 'trap',
    options: [
      {
        id: 'free',
        label: 'Soltar',
        mark: 'clemencia',
        check: { target: 8, onFail: { herbs: -1, text: 'Ele foge levando parte do seu saque.' } },
        text: 'O goblin encara você por um instante e some no mato.',
      },
      {
        id: 'leave',
        label: 'Deixar preso',
        herbs: 1,
        mark: 'frieza',
        text: 'Você recolhe o que estava no chão.',
      },
    ],
    skip: { text: 'A corda arrebenta sozinha.' },
  },
  voice: {
    id: 'voice',
    weighty: true,
    options: [
      {
        id: 'light',
        label: 'Procurar com luz',
        herbs: -3,
        mark: 'nara',
        text: 'A lamparina abre um túnel na névoa. Ela está lá.',
      },
      {
        id: 'dark',
        label: 'Procurar no escuro',
        mark: 'nara',
        markNeedsSuccess: true,
        check: { target: 11, onFail: { text: 'A voz some antes que vocês a alcancem.' } },
        text: 'Você a encontra pelo som.',
      },
      {
        id: 'bell',
        label: 'Ir direto ao sino',
        mark: 'sino',
        text: 'Vocês chegam antes de os tambores começarem.',
      },
    ],
    skip: { text: 'Bram procura sozinho.', check: { target: 11 }, mark: 'nara', markNeedsSuccess: true },
  },
};

const scenes: RegionContent['scenes'] = [
  {
    focus: 1,
    act: 'call',
    title: 'A porta do Saguão',
    variants: [
      {
        lines: [
          say('narrador', 'Agda empurra uma carta pelo balcão.'),
          say('agda', 'Três anos guardada. Nara e Bram foram para a floresta e não voltaram.'),
          say('agda', 'Traga os dois de volta, ou traga notícia.'),
          say('brasa', 'Mrrau.'),
          say('narrador', 'O gato se espreguiça e sai na sua frente.'),
        ],
      },
    ],
  },
  {
    focus: 2,
    act: 'crisis',
    title: 'O batedor ferido',
    decision: 'scout',
    variants: [
      {
        lines: [
          say('narrador', 'Um rapaz da vila está caído junto à trilha, a perna presa sob um galho.'),
          say('rapaz', 'Duas ervas e eu ando. Sem elas, só amanhã.'),
        ],
      },
    ],
  },
  {
    focus: 3,
    act: 'crisis',
    title: 'A trilha',
    variants: [
      {
        when: 'atalho',
        lines: [
          say('narrador', 'O rapaz manca ao seu lado e aponta uma vala seca.'),
          say('rapaz', 'Por ali ninguém vigia.'),
        ],
      },
      {
        when: 'pressa',
        lines: [
          say('narrador', 'Os goblins conhecem a trilha melhor que você.'),
          say('goblin', 'Ali! Ali!'),
          say('narrador', 'A primeira flecha passa rente.'),
        ],
        herbs: -1,
      },
      {
        lines: [
          say('narrador', 'A trilha segue quieta.'),
          say('brasa', 'Fsss...'),
          say('narrador', 'Quieta demais.'),
        ],
      },
    ],
  },
  {
    focus: 4,
    act: 'crisis',
    title: 'O goblin na armadilha',
    decision: 'trap',
    variants: [
      {
        lines: [
          say('narrador', 'Um goblin magro está pendurado pelo pé numa armadilha da própria tribo.'),
          say('goblin', '...'),
          say('narrador', 'Ele não pede nada. Só olha.'),
        ],
      },
    ],
  },
  {
    focus: 5,
    act: 'crisis',
    title: 'Bram',
    variants: [
      {
        lines: [
          say(
            'narrador',
            'Um homem enorme segura meia ponte nos ombros, para a névoa não levar o resto.',
          ),
          say('bram', 'Nara foi na frente. Disse que voltava.'),
          say('narrador', 'Ele não pergunta há quanto tempo. Você também não conta.'),
        ],
      },
    ],
  },
  {
    focus: 6,
    act: 'transformation',
    title: 'A luz ou o caminho',
    decision: 'voice',
    variants: [
      {
        lines: [
          say('nara', 'Bram...? Por aqui...'),
          say('bram', 'É ela. Para aquele lado.'),
          say('narrador', 'O acampamento goblin, e o sino, ficam para o outro.'),
        ],
      },
    ],
  },
  {
    focus: 7,
    act: 'transformation',
    title: 'Grolm, o líder goblin',
    boss: true,
    // o sino, já procurado antes, rende mais no chefe
    also: [{ when: 'sino', lines: [], herbs: 2 }],
    variants: [
      {
        when: 'clemencia',
        lines: [
          say('narrador', 'O goblin que você soltou abre o portão.'),
          say('goblin', 'Ele não dorme há dias. Desde que o homem de armadura veio.'),
          say('grolm', 'Quem abriu meu portão?'),
        ],
      },
      {
        when: 'atalho',
        lines: [
          say('narrador', 'Você chega pela vala, e Grolm está de costas.'),
          say('grolm', 'Toquem o tambor! Toquem!'),
        ],
      },
      {
        when: 'sino',
        lines: [
          say('narrador', 'O acampamento ainda está desarmado, e o saque de Grolm, à vista.'),
          say('grolm', 'Quem deixou essa gente entrar?'),
        ],
      },
      {
        lines: [
          say('narrador', 'Os tambores já estão tocando quando você aparece.'),
          say('grolm', 'O sino é meu. Venha buscar.'),
        ],
      },
    ],
  },
  {
    focus: 8,
    act: 'results',
    title: 'O sino',
    variants: [{ lines: [say('narrador', 'O sino toca, e a névoa recua até os pinheiros.')] }],
  },
];

const endings: RegionContent['endings'] = {
  'two-chairs': {
    id: 'two-chairs',
    companions: ['nara', 'bram'],
    title: 'Duas cadeiras',
    relic: 'O Mapa Inteiro',
    lines: [
      say('narrador', 'Nara junta as duas metades do mapa sobre um toco.'),
      say('nara', 'Ele esteve aqui. Perguntou se alguém ainda procurava por nós.'),
      say('bram', 'Alguém procurava.'),
    ],
  },
  'empty-chair': {
    id: 'empty-chair',
    companions: ['bram'],
    title: 'Uma cadeira vazia',
    hook: 'No Pântano, alguém viu uma batedora andando ao lado de um cavaleiro.',
    relic: 'A Meia Carta',
    lines: [
      say('narrador', 'Bram olha a névoa que sobrou entre as árvores até escurecer.'),
      say('narrador', 'Depois dobra a metade do mapa e a guarda no seu bolso, não no dele.'),
      say('bram', 'Vamos para casa.'),
    ],
  },
};

export const FOREST_V1: RegionContent = {
  tuning: {
    length: 8,
    startingHerbs: 2,
    startingBonds: { nara: 0, bram: 0 },
    herbCap: null,
    potionCost: 3,
    lampCost: 3,
    potionSanity: 20,
  },
  decisions,
  scenes,
  endings,
  endingOrder: [
    { id: 'two-chairs', needs: ['nara', { any: ['clemencia', 'atalho'] }] },
    { id: 'empty-chair', needs: [] },
  ],
};
