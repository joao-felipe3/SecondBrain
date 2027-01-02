// A história da cartógrafa e o que ela diz do que acontece na campanha (ADR-053). Nada aqui julga uma escolha, cobra ou
// muda a aventura. Os textos são gerais; os que a pessoa escrever ficam só no servidor dela.
import { REGIONS } from '~/features/adventure/composables/regions';
import type { AdventureView, RegionId } from '~/features/adventure/composables/useAdventure';

export interface PartnerChapter {
  title: string;
  /** uma fala por linha; entre parênteses é narração */
  text: string;
}

/** Uma conversa por região, sempre nesta ordem. Pode ser ouvida mais tarde, então nenhuma supõe onde o grupo está. */
export const PARTNER_CHAPTERS: PartnerChapter[] = [
  {
    title: 'A primeira folha',
    text: [
      '(O caderno está aberto no colo, na primeira página. Não tem mapa nenhum nela.)',
      'Pode olhar. Todo mundo espera um mapa, e encontra uma folha.',
      'Ela caiu em cima do papel no primeiro dia, na Floresta. Eu ia tirar, e acabei desenhando em volta.',
      'A névoa faz as pessoas esquecerem os lugares. Pensei que, se eu desenhasse, alguma coisa ficava.',
      'Comecei querendo guardar o caminho. Mas olha: desenhei o fogo, as canecas, o gato dormindo.',
      '(Ela passa o polegar na borda da página, com cuidado.)',
      'Acho que eu não desenho para não me perder. Desenho para lembrar que foi bom.',
    ].join('\n'),
  },
  {
    title: 'O caminho de volta',
    text: [
      '(Ela vira o caderno de lado. As linhas desta página correm ao contrário.)',
      'Este eu fiz nas Minas. Começa no fundo e termina na porta.',
      'Todo mapa mostra como chegar. Eu sempre desenho primeiro como voltar.',
      'Está vendo estes pontinhos? Não são cristais. São os lugares onde a gente parou para descansar.',
      'Achei que ia ser a parte sem graça do mapa. É a que eu mais olho.',
      '(Você conta os pontos. São mais do que você lembrava.)',
      'Caminho sem parada não cabe no meu caderno. Já avisei.',
    ].join('\n'),
  },
  {
    title: 'A página molhada',
    text: [
      '(Uma das páginas está ondulada, com a tinta toda borrada.)',
      'Esta é a do Pântano. Eu disse que o mapa não tinha molhado. Era quase verdade.',
      'Fiquei triste na hora. Quis arrancar e fazer outra, bem bonita.',
      'Aí a mancha secou e ficou com o formato do brejo. Melhor do que eu teria desenhado.',
      'Então deixei. Teve dia que foi assim mesmo, borrado, e ele também é nosso.',
      '(Ela encosta o ombro no seu e fica olhando a mancha.)',
      'Se um dia o seu sair torto, me mostra. Eu acho lugar para ele aqui.',
    ].join('\n'),
  },
  {
    title: 'O lugar que não estava no mapa',
    text: [
      '(Ela tira do bolso da capa um papel muito antigo, dobrado em quatro.)',
      'Achei nas Ruínas. Outra pessoa fez um mapa deste vale, há muito tempo.',
      'Tem um espaço em branco bem no meio, com uma frase: "aqui foi onde ficamos bem".',
      'Sem nome, sem direção. Procurei esse lugar em todo canto. Não contei porque parecia bobagem.',
      'Ontem marquei no meu mapa todas as fogueiras que a gente acendeu, e entendi.',
      'Não era um lugar só. Ele mudava toda noite, junto com quem estava em volta do fogo.',
      '(Ela dobra o papel de novo e guarda entre duas páginas suas.)',
      'Não precisa mais procurar. Pode pôr mais lenha?',
    ].join('\n'),
  },
  {
    title: 'A última página',
    text: [
      '(Falta uma página só. Ela segura o caderno fechado, contra o peito.)',
      'Eu guardei esta desde a Floresta. Todo lugar bonito que aparecia, eu pensava: será que é aqui?',
      'O Salão é enorme, mas não é ele. Já desenhei hoje cedo, enquanto você descansava.',
      '(Ela abre. São duas cadeiras perto de uma janela, uma caneca de cada lado e um gato no meio.)',
      'Não é de nenhuma região. É depois. Quando a gente pendurar as capas e não tiver que ir a lugar nenhum.',
      'Só ficou faltando o nome. Mapa sem nome fica incompleto, você sabe.',
      '(Ela põe o lápis na sua mão. Você escreve uma palavra pequena no canto, e ela sorri antes de ler.)',
      'Casa. É, eu também ia escrever isso.',
    ].join('\n'),
  },
];

/** O foco da região em que a conversa dela aparece: antes disso, quem chega ainda está se ajeitando. */
const TALK_FROM_FOCUS = 4;

/** Quantas conversas já podem ser ouvidas. O que não foi ouvido espera: nenhuma se perde. */
export function openChapters(view: Pick<AdventureView, 'region' | 'focusDone'>): number {
  const past = Object.keys(REGIONS).indexOf(view.region);
  return past + (view.focusDone >= TALK_FROM_FOCUS ? 1 : 0);
}

export interface ChapterLine {
  text: string;
  narration: boolean;
}

/** As falas de uma conversa: as que a pessoa escreveu ou, em branco, as do app. */
export function chapterLines(own: string[] | undefined, chapter: number): ChapterLine[] {
  const text = own?.[chapter]?.trim() || PARTNER_CHAPTERS[chapter]!.text;
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const aside = /^\((.+)\)$/.exec(line);
      return { text: aside?.[1] ?? line, narration: !!aside };
    });
}

/** O que ela diz depois de uma decisão. Com `mark`, só se a escolha deixou essa marca; vale a primeira que combinar. */
const REACTIONS: Record<string, { mark?: string; text: string }[]> = {
  scout: [
    { mark: 'tome', text: 'Vi você cuidando do Tomé. Desenhei essa parte também.' },
    { text: 'Ele chegou até a trilha com a sua ajuda. Marquei o lugar.' },
  ],
  trap: [{ text: 'Goblin também tem quem espere por ele. Fiquei pensando nisso.' }],
  bridge: [
    { mark: 'verdade-bram', text: 'Foi difícil dizer aquilo ao Bram. Você disse com cuidado.' },
    { text: 'O Bram segurou aquela ponte tanto tempo. Deixei espaço para ele no mapa.' },
  ],
  voice: [
    { mark: 'nara', text: 'Ela estava lá mesmo. Ainda bem que alguém foi até a voz.' },
    { text: 'A vila dormiu tranquila. Não dá para estar em dois lugares, e tudo bem.' },
  ],
  grolm: [{ text: 'Acabou. Senta um pouco, sua mão ainda está tremendo.' }],
  support: [{ text: 'A mineira sorriu quando achou que ninguém via. Eu vi.' }],
  paths: [{ text: 'Os dois caminhos estão no papel. Este ganhou uma estrelinha.' }],
  clapper: [{ text: 'Uma vila inteira espera por esse som. Quero ouvir com você.' }],
  'clapper-again': [{ text: 'Uma vila inteira espera por esse som. Quero ouvir com você.' }],
  inspection: [{ text: 'O Gloin é tão duro com ele mesmo. Foi bom ter alguém do lado.' }],
  commission: [{ text: 'Conversa difícil também é jeito de cuidar. O Gloin veio junto, viu?' }],
  ledger: [{ text: 'Livro que só aponta erro não merece tanta tinta.' }],
  stone: [{ text: 'Para mim aquela pedra já estava linda faz tempo.' }],
  mould: [{ text: 'Tem coisa que precisa da hora certa. Confio em você para saber qual é.' }],
  crucible: [{ text: 'O Gloin escolheu o que fazer com as próprias mãos. Isso me deixou feliz.' }],
  toll: [{ text: 'Desenhei o sapo contando moedas. Ele pediu para sair mais magro.' }],
  'collect-big': [{ text: 'Promessa se resolve um passo de cada vez. Eu vou com você.' }],
  'collect-small': [{ text: 'Até bilhete pequeno tem história por aqui.' }],
  wisp: [{ text: 'Aquela luz parecia sozinha. Dei um nome a ela no mapa, mas é segredo.' }],
  ambush: [{ text: 'Está tudo bem com você? Deixa eu ver. Pronto, agora pode descansar.' }],
  guilt: [{ text: 'O Korga só precisava que alguém ouvisse até o fim.' }],
  shore: [{ text: 'Às vezes a gente só fica perto, e já é muita coisa.' }],
  ferry: [{ text: 'O Pip me mostrou o caderno dele. Trocamos uma página.' }],
  letter: [{ text: 'Carta é um pedacinho de alguém. Você tratou essa com carinho.' }],
  lio: [{ text: 'Uma fita tão pequena, e pesa tanto. Posso caminhar do seu lado hoje?' }],
  'korga-ribbon': [{ text: 'O Pip não soltou a mão do Korga desde aquela hora. Fui conferir.' }],
  ribbons: [
    {
      mark: 'fitas-soltas',
      text: 'O céu ficou cheio de fita! Tentei desenhar todas e desisti, de tão bonito.',
    },
    { text: 'Cada fita ali é alguém tentando. Fiquei um tempo olhando os nós.' },
  ],
  portico: [{ text: 'Dizer um nome em voz alta é um jeito de chamar de volta.' }],
  armor: [{ text: 'Escrevi "aqui esteve alguém" no mapa, bem onde a armadura estava.' }],
  book: [{ text: 'Escondi o meu caderno daquele livro. Ele olhou com fome, eu juro.' }],
  page: [{ text: 'Seja como for contada, eu estava lá e lembro com você.' }],
  wall: [{ text: 'Procurei um cantinho da parede e desenhei uma flor. Ninguém viu. Só você, agora.' }],
  bell: [{ text: 'O silêncio depois do sino é a minha parte favorita.' }],
  song: [{ text: 'O Ivo cantou e eu esqueci de desenhar. Faz tempo que isso não acontecia.' }],
  scribe: [
    { text: 'Se um dia você esquecer alguma coisa, está tudo aqui no caderno. Eu leio para você.' },
  ],
  statue: [{ text: 'Deixei uma flor perto da estátua. Achei que ela ia gostar.' }],
  score: [{ text: 'Essa música ficou na minha cabeça. Canto baixinho quando você não está ouvindo.' }],
  banner: [{ text: 'Rasgado ou não, dá para reconhecer de longe. Gostei dele assim.' }],
  chair: [
    { mark: 'nara-fica', text: 'Foi um jeito bonito de respeitar o tempo dela. Vem cá, senta comigo.' },
    { text: 'Ela se levantou! Molhei o papel, mas dessa vez não foi chuva.' },
  ],
  answer: [{ text: 'O que você disse ao Aldren precisou de muita coragem. Eu ouvi daqui.' }],
  mirror: [{ text: 'Espelho nenhum sabe de você o que eu sei.' }],
  speaker: [{ text: 'Ninguém aqui precisa falar sozinho. Nem você.' }],
  mantle: [{ text: 'Coisa de quem a gente gosta a gente trata assim, devagar.' }],
  helm: [{ text: 'Acabou mesmo. Me dá a mão, a gente desce junto.' }],
  'place-fenda': [{ text: 'Uma semente tão pequena. Quero voltar aqui na primavera com você.' }],
  'place-forja': [{ text: 'Voltar a um lugar e achar ele mais calmo é uma sorte.' }],
  'place-sino': [{ text: 'Anotei cada nome que eu consegui. Assim eles vão com a gente.' }],
  'place-coro': [{ text: 'Um coro também é feito de pausa. Está marcado na partitura.' }],
  'place-lareira': [{ text: 'Até a lareira apagada lembra que já teve gente em volta.' }],
};

/** Quando a pausa foi pulada e a guilda escolheu. */
const RESTED = [
  'A guilda cuidou dessa. Ninguém precisa decidir tudo.',
  'Essa a turma resolveu. Por aqui ninguém carrega tudo.',
];

/** No acampamento que fecha uma região. O último é o da volta para casa. */
const ENDINGS: Partial<Record<RegionId, string>> = {
  forest: 'A Floresta inteira no papel! Nem acredito que começou com uma folha.',
  mines: 'Olha, dá para ver o céu de novo. Senti falta dele, e você?',
  swamp: 'Terra firme! Minhas botas agradecem. Foi bonito o que vocês fizeram ali.',
  ruins: 'Aquele lugar estava tão quieto quando a gente chegou. Escuta agora.',
};

/** O que ela tem a dizer do que acabou de acontecer, ou nada. */
export function partnerReaction(
  view: Pick<AdventureView, 'region' | 'camp' | 'marks'>,
  closing: boolean,
): string | null {
  const { camp, marks, region } = view;
  if (!camp) return null;
  if (camp.outcome?.decider) return RESTED[camp.focus % RESTED.length]!;
  if (camp.outcome && camp.decision) {
    const said = REACTIONS[camp.decision]?.find(({ mark }) => !mark || marks.includes(mark));
    if (said) return said.text;
  }
  return (closing && ENDINGS[region]) || null;
}
