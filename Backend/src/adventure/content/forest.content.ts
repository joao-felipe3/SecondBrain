import type { Check, DialogueLine, RegionContent, SceneExtra, Speaker } from '../adventure.types';

// Região 1, a Floresta do Sino Calado. O roteiro está em Project/roteiros-aventura/FASE-10-AVENTURA-ROTEIRO-FLORESTA.md (versão 2).
// Marca gravada aqui precisa mudar alguma cena: o teste `forest-rules.spec.ts` confere.

const say = (who: Speaker, text: string): DialogueLine => ({ who, text });

/** procurar Nara sem luz; com o laço de Bram alto (Leal), o dado precisa de 2 a menos */
const SEARCH_IN_THE_DARK: Check = {
  target: 11,
  help: { bond: 'bram', atLeast: 3, by: 2 },
  onPass: { bonds: { nara: 1 } },
  onFail: { text: 'A voz some antes que vocês a alcancem.' },
};

const decisions: RegionContent['decisions'] = {
  scout: {
    id: 'scout',
    options: [
      {
        id: 'help',
        label: 'Tratar a perna dele',
        herbs: -2,
        mark: 'tome',
        remembers: 'Tomé vai se lembrar disso.',
        text: 'Tomé se apoia em você e volta a andar.',
      },
      {
        id: 'keep',
        label: 'Guardar as ervas para a luz',
        mark: 'luz-guardada',
        text: 'Você o ajuda a se arrastar até a trilha. As ervas ficam com você.',
      },
    ],
    skip: {
      decider: 'brasa',
      text: 'Brasa segue em frente, rabo em pé. Você vai atrás e promete mandar ajuda.',
    },
  },
  trap: {
    id: 'trap',
    omen: { lit: 'Se ele fugir, o acampamento vai saber que você está vindo.' },
    options: [
      {
        id: 'free',
        label: 'Soltar',
        mark: 'fiapo',
        markNeedsSuccess: true,
        check: {
          target: 8,
          onFail: { herbs: -1, mark: 'goblin-fugiu', text: 'Ele foge levando uma das suas ervas.' },
        },
        text: 'Ele aponta para o leste e some no mato.',
      },
      {
        id: 'ask',
        label: 'Perguntar sobre o pano antes',
        mark: 'segredo-grolm',
        text: '"Moça do lenço vermelho foi com o homem de armadura. Grolm obedece ao homem." Depois, você o solta.',
      },
      {
        id: 'leave',
        label: 'Deixar preso',
        herbs: 2,
        mark: 'frieza',
        text: 'Você recolhe o saque que ele guardava e segue em silêncio.',
      },
    ],
    skip: {
      decider: 'brasa',
      text: 'Brasa rói a corda até ela arrebentar. O goblin cai, encara o gato e foge.',
    },
  },
  bridge: {
    id: 'bridge',
    options: [
      {
        id: 'tell',
        label: 'Contar: três anos',
        mark: 'verdade-bram',
        bonds: { bram: 2 },
        remembers: 'Bram vai se lembrar disso.',
        text: 'Bram solta a ponte, que cai. "Três anos segurando a coisa errada." Ele vem com você.',
      },
      {
        id: 'spare',
        label: 'Poupá-lo: "pouco tempo"',
        mark: 'bram-poupado',
        remembers: 'Bram vai se lembrar disso.',
        text: 'Bram respira e continua segurando. Você atravessa pela ponte inteira, mais rápido.',
      },
    ],
    skip: {
      decider: 'brasa',
      bonds: { bram: 1 },
      text: 'Brasa atravessa a ponte e senta do outro lado, olhando para Bram. Ele entende sozinho e solta.',
    },
  },
  voice: {
    id: 'voice',
    weighty: true,
    omen: {
      lit: 'Duas cadeiras acesas na mesa do mapa. Ou uma, e uma vila inteira acordando.',
      dark: 'Brasa mia para os dois lados e não escolhe.',
    },
    options: [
      {
        id: 'light',
        label: 'Procurar com luz',
        herbs: -5,
        herbsWith: { mark: 'luz-guardada', herbs: -3 },
        mark: 'nara',
        bonds: { bram: 1, nara: 1 },
        text: 'A lamparina abre um túnel na névoa. Ela está lá.',
      },
      {
        id: 'dark',
        label: 'Procurar no escuro',
        mark: 'nara',
        markNeedsSuccess: true,
        bonds: { bram: 1 },
        check: SEARCH_IN_THE_DARK,
        text: 'Vocês a encontram pelo som.',
      },
      {
        id: 'bell',
        label: 'Ir direto ao sino',
        mark: 'sino',
        bonds: { bram: -1 },
        text: 'Vocês chegam antes de a névoa entrar nas casas.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'nara',
      markNeedsSuccess: true,
      bonds: { bram: 1 },
      check: SEARCH_IN_THE_DARK,
      text: 'Bram vai atrás da voz no escuro, e volta com ela.',
    },
  },
  grolm: {
    id: 'grolm',
    omen: {
      lit: 'Um bando de clavas espera no escuro adiante; na praça de Orvalho, alguém afia a voz para cantar.',
    },
    options: [
      {
        id: 'free',
        label: 'Libertá-lo em troca do caminho para as Minas',
        mark: 'grolm-livre',
        text: 'Grolm aponta o caminho e some com a tribo.',
      },
      {
        id: 'hand-over',
        label: 'Entregá-lo à vila',
        mark: 'grolm-preso',
        text: 'Os moradores de Orvalho levam Grolm com eles.',
      },
    ],
    skip: {
      decider: 'bram',
      mark: 'grolm-preso',
      text: 'Bram o amarra e leva até a vila, sem uma palavra.',
    },
  },
};

const DRUMS = [say('narrador', 'Os tambores já estão tocando.')];
const NARA_ON_RIDGE: DialogueLine[] = [
  say(
    'narrador',
    'Do alto do barranco, entre a névoa, uma batedora de lenço vermelho acena ao ver Brasa.',
  ),
  say(
    'nara',
    'Você trouxe o gato da Agda? Siga em frente até a ponte que eu distraio os goblins por cima.',
  ),
  say('nara', 'Se encontrar o Bram, diga que eu já vou descer.'),
  say(
    'narrador',
    'A névoa fecha o barranco antes que você responda, e ficam só os passos dela correndo.',
  ),
];
const ON_HIS_KNEES = [
  say('narrador', 'Grolm larga a clava e cai de joelhos.'),
  say('grolm', 'Se me soltar, minha tribo abre as Minas e não esquece a dívida.'),
  say('narrador', 'Do lado de fora, os moradores que os goblins prenderam esperam a sua palavra.'),
];

const scenes: RegionContent['scenes'] = [
  {
    focus: 1,
    act: 'call',
    title: 'A carta',
    variants: [
      {
        lines: [
          say('narrador', 'Agda empurra a carta pelo balcão.'),
          say('agda', 'Três anos guardada. Traga-os de volta, ou traga notícia.'),
          say('narrador', 'Ela segura a sua mão um instante a mais.'),
          say('agda', 'Nara marcava as árvores com riscos que só aparecem na luz.'),
          say('agda', 'Ela sempre achou que alguém viria.'),
          say('narrador', 'Brasa acorda, se espreguiça e sai na sua frente.'),
        ],
      },
    ],
  },
  {
    focus: 2,
    act: 'call',
    title: 'Os riscos nas árvores',
    variants: [
      {
        lines: [
          say('narrador', 'Brasa para diante de um pinheiro.'),
          say('brasa', 'Mrrau.'),
          say('narrador', 'Há três riscos na casca, quase apagados. Uma seta, um círculo, uma seta.'),
          say('narrador', 'Embaixo, a lápis, alguém escreveu: "B., não me espera."'),
        ],
      },
    ],
  },
  {
    focus: 3,
    act: 'crisis',
    title: 'O batedor ferido',
    decision: 'scout',
    variants: [
      {
        lines: [
          say(
            'narrador',
            'Tomé, um rapaz de Orvalho, está caído na trilha, a perna presa sob um galho.',
          ),
          say('tome', 'Duas ervas e eu ando. Tenho uma irmã esperando lá na vila.'),
          say('narrador', 'Brasa olha para ele, depois para a sua bolsa.'),
          say('narrador', 'As mesmas ervas acenderiam a lamparina.'),
        ],
      },
    ],
  },
  {
    focus: 4,
    act: 'crisis',
    title: 'O acampamento',
    variants: [
      {
        lines: [
          say(
            'narrador',
            'Você acende a fogueira sobre as pedras frias de um acampamento antigo de Nara.',
          ),
          say(
            'narrador',
            'Sob uma raiz, um retalho de lenço vermelho guarda lenha seca e um recado: "Siga o gato e não apague a luz."',
          ),
          say('narrador', 'Brasa dorme em cima da metade do mapa, como se a protegesse.'),
        ],
      },
    ],
    also: [{ when: 'tome', lines: [say('tome', 'Minha irmã toca o sino aos domingos. Tocava.')] }],
  },
  {
    focus: 5,
    act: 'crisis',
    title: 'O goblin na armadilha',
    decision: 'trap',
    variants: [
      {
        lines: [
          say('narrador', 'Um goblin magro está pendurado pelo pé numa armadilha da própria tribo.'),
          say('narrador', 'Foram os goblins que calaram o sino.'),
          say('goblin', '...'),
          say('narrador', 'Ele não pede nada. Só olha.'),
          say('narrador', 'No pescoço, um fiapo de pano vermelho, igual ao lenço de Nara.'),
        ],
      },
    ],
  },
  {
    focus: 6,
    act: 'crisis',
    title: 'A trilha',
    variants: [
      {
        when: 'tome',
        lines: [
          say('narrador', 'Tomé manca ao seu lado e aponta uma vala seca.'),
          say('tome', 'Por ali ninguém vigia.'),
          ...NARA_ON_RIDGE,
        ],
        herbs: 1,
      },
      {
        when: 'frieza',
        lines: [
          say('narrador', 'Os goblins conhecem a trilha melhor que você.'),
          say('narrador', 'A primeira flecha passa rente.'),
          ...NARA_ON_RIDGE,
        ],
        herbs: -1,
      },
      { lines: [say('narrador', 'A trilha segue quieta. Quieta demais.'), ...NARA_ON_RIDGE] },
    ],
  },
  {
    focus: 7,
    act: 'crisis',
    title: 'Bram e a ponte',
    decision: 'bridge',
    variants: [
      {
        lines: [
          say(
            'narrador',
            'Um homem enorme e calvo segura meia ponte nos ombros, para a névoa não levar o resto.',
          ),
          say('bram', 'Nara foi na frente. Disse que voltava.'),
          say('narrador', 'Ele não tira os olhos do outro lado.'),
          say('bram', 'Faz quanto tempo?'),
        ],
      },
    ],
  },
  {
    focus: 8,
    act: 'transformation',
    title: 'O caminho com Bram',
    variants: [
      {
        lines: [
          say('narrador', 'Bram anda na frente, abrindo a névoa com os braços.'),
          say('bram', 'Ela riscava as árvores para eu achar o caminho. Eu nunca vim.'),
        ],
      },
    ],
    also: [
      {
        when: 'verdade-bram',
        lines: [say('bram', 'Obrigado por não mentir. Agda teria mentido.')],
      },
      {
        when: 'bram-poupado',
        lines: [say('bram', 'Vamos achar ela hoje. Ela deve estar perto.')],
      },
    ],
  },
  {
    focus: 9,
    act: 'transformation',
    title: 'A voz ou o sino',
    decision: 'voice',
    variants: [
      {
        lines: [
          say('nara', 'Bram...? Por aqui...'),
          say('bram', 'É ela. Para aquele lado.'),
          say('narrador', 'O acampamento goblin, e o sino, ficam para o outro.'),
          say('narrador', 'Do sino vem outro som: a névoa batendo nas janelas de Orvalho.'),
        ],
      },
    ],
  },
  {
    focus: 10,
    act: 'transformation',
    title: 'Às portas do acampamento',
    variants: [{ lines: [say('narrador', 'O acampamento goblin aparece entre os pinheiros.')] }],
    also: [
      {
        when: 'fiapo',
        lines: [say('narrador', 'O goblin que você soltou espera junto do portão.')],
      },
      {
        when: 'goblin-fugiu',
        lines: [
          say('narrador', 'Junto do portão, a erva que o goblin levou está no chão.'),
          say('narrador', 'Alguém a amarrou com um fio vermelho.'),
        ],
        herbs: 1,
      },
      {
        when: 'segredo-grolm',
        lines: [say('narrador', 'Você sabe que Grolm só obedece por medo.')],
      },
      {
        when: 'nara',
        lines: [
          say('narrador', 'Nara conta os vigias em voz baixa. Ela conhece o acampamento por dentro.'),
        ],
      },
      { when: 'frieza', lines: DRUMS },
      {
        when: { none: ['frieza', 'fiapo', 'goblin-fugiu', 'segredo-grolm', 'nara'] },
        lines: DRUMS,
      },
    ],
  },
  {
    focus: 11,
    act: 'results',
    title: 'Grolm, o líder goblin',
    boss: true,
    variants: [
      {
        when: 'fiapo',
        boss: { outcome: 'surrendered', decision: 'grolm' },
        lines: [
          say('narrador', 'O goblin que você soltou abre o portão.'),
          say('goblin', 'Ele não dorme há dias. Desde que o homem de armadura veio.'),
          ...ON_HIS_KNEES,
        ],
      },
      {
        when: 'segredo-grolm',
        boss: { outcome: 'surrendered', decision: 'grolm' },
        lines: [
          say('narrador', 'Você fala do homem de armadura e oferece a Grolm uma saída.'),
          say('grolm', 'Não durmo há dias. Desde que ele veio.'),
          ...ON_HIS_KNEES,
        ],
      },
      {
        when: 'nara',
        boss: { outcome: 'defeated' },
        lines: [
          say('narrador', 'Nara leva vocês por onde Grolm não esperava.'),
          say('grolm', 'Quem abriu meu portão?'),
          say('narrador', 'A luta termina rápido.'),
        ],
      },
      {
        when: 'tome',
        boss: { outcome: 'defeated' },
        lines: [
          say('narrador', 'Você chega pela vala de Tomé, e Grolm está de costas.'),
          say('grolm', 'Toquem o tambor! Toquem!'),
          say('narrador', 'A luta termina rápido.'),
        ],
      },
      {
        when: 'sino',
        boss: { outcome: 'fled' },
        lines: [
          say('narrador', 'Você chegou ao sino antes dele.'),
          say('narrador', 'Grolm larga a clava e some na névoa.'),
        ],
      },
      {
        boss: { outcome: 'fled-with-clapper', mark: 'badalo-levado' },
        lines: [
          say('grolm', 'O sino é meu. Venha buscar.'),
          say('narrador', 'Ele arranca o badalo do sino e some na névoa, rumo às Minas.'),
        ],
      },
    ],
  },
  {
    focus: 12,
    act: 'results',
    title: 'O sino',
    variants: [
      {
        when: 'badalo-levado',
        lines: [
          say('narrador', 'O sino está mudo, sem badalo. A irmã de Tomé bate no bronze com um martelo.'),
          say('narrador', 'O som sai pela metade, e a névoa recua só até a cerca.'),
        ],
      },
      {
        when: 'sino',
        lines: [
          say(
            'narrador',
            'O sino toca, e a névoa recua até os pinheiros. Orvalho inteira está na praça.',
          ),
          say('irma', 'O sino voltou. Vou tocar até as mãos doerem.'),
        ],
      },
      { lines: [say('narrador', 'O sino toca, e a névoa recua até os pinheiros.')] },
    ],
  },
];

/** o que houve com Tomé e com Grolm, igual nos dois finais */
const EPILOGUE: SceneExtra[] = [
  {
    when: { none: ['tome', 'luz-guardada'] },
    lines: [say('narrador', 'Tomé chegou à vila sozinho, mancando.')],
  },
  {
    when: 'grolm-livre',
    lines: [say('narrador', 'A tribo de Grolm sumiu rumo às Minas.')],
  },
  {
    when: 'grolm-preso',
    lines: [say('narrador', 'Orvalho fez justiça com Grolm, e a vila canta o seu nome.')],
  },
];

const endings: RegionContent['endings'] = {
  'two-chairs': {
    id: 'two-chairs',
    companions: ['nara', 'bram'],
    title: 'Duas cadeiras',
    relic: 'O Mapa Inteiro',
    bonds: { nara: 1 },
    lines: [
      say('narrador', 'Nara junta as duas metades do mapa sobre um toco.'),
      say('nara', 'Ele esteve aqui. Perguntou se alguém ainda procurava por nós.'),
    ],
    also: [
      {
        when: 'verdade-bram',
        lines: [say('bram', 'Três anos.'), say('nara', 'Eu sei. Eu contei.')],
      },
      {
        // ela voltou: o laço com Bram não cai
        when: 'bram-poupado',
        lines: [
          say('narrador', 'Nara conta a Bram quanto tempo passou.'),
          say('narrador', 'Ele olha para você.'),
        ],
      },
      ...EPILOGUE,
    ],
  },
  'empty-chair': {
    id: 'empty-chair',
    companions: ['bram'],
    title: 'Uma cadeira vazia',
    relic: 'A Meia Carta',
    hook: 'No Pântano, alguém viu uma batedora de lenço vermelho andando ao lado de um cavaleiro.',
    lines: [
      say('narrador', 'Bram olha a névoa que sobrou entre as árvores até escurecer.'),
      say('narrador', 'Depois dobra a metade do mapa e a guarda no seu bolso, não no dele.'),
    ],
    also: [
      {
        when: 'bram-poupado',
        bonds: { bram: -1 },
        lines: [
          say('bram', 'Você sabia que fazia três anos.'),
          say('narrador', 'Ele não diz mais nada.'),
        ],
      },
      ...EPILOGUE,
    ],
  },
};

export const FOREST_V2: RegionContent = {
  tuning: {
    length: 12,
    startingHerbs: 2,
    // Bram começa Cauteloso; Nara ainda não conhece você
    startingBonds: { nara: 0, bram: 1 },
    // sem limite, quem só colhe teria ervas para tudo na decisão da voz, e não haveria dilema
    herbCap: 6,
    potionCost: 3,
    lampCost: 3,
    potionSanity: 20,
  },
  decisions,
  scenes,
  endings,
  endingOrder: [
    { id: 'two-chairs', needs: ['nara'] },
    { id: 'empty-chair', needs: [] },
  ],
};
