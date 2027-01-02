// As regras dos seis lugares do Quarto no celular. Nomes fictícios.
import { describe, expect, it } from 'vitest';
import type { CareItemView, GiftView } from '~/features/relationships/care-gifts.types';
import type { DateIdeaView, ProtectedBlockView } from '~/features/relationships/dates-time.types';
import type { ReflectionView } from '~/features/relationships/journal.types';
import {
  answersOf,
  blockLine,
  daysLeft,
  drawersFor,
  filterIdeas,
  findNotes,
  giftPlan,
  giftStep,
  helpLine,
  moneyOf,
  moneyText,
  nextGift,
  safeHref,
  shortReasons,
  sortBlocks,
  sortCare,
  sortTopics,
  spanText,
  toConfirm,
  weekGratitudes,
  withOwn,
} from '~/features/relationships/phoneRoomPlaces';
import type {
  RelationshipNoteItem,
  RelationshipThreadItem,
} from '~/features/relationships/relationships.types';

const TODAY = '2027-01-02';
const plan = { buyByDate: null, wrapByDate: null, deliverByDate: null, deliveryRiskWarning: null };
const gift = (over: Partial<GiftView>) =>
  ({
    id: 'g',
    kind: 'item',
    status: 'idea',
    targetDate: null,
    experienceDate: null,
    timeline: plan,
    ...over,
  }) as GiftView;
const block = (over: Partial<ProtectedBlockView>) =>
  ({
    id: 'b',
    title: 'Jantar',
    date: '2027-01-06',
    startMinute: 1140,
    durationMinutes: 120,
    travelMinutes: 0,
    status: 'scheduled',
    isRitual: false,
    ...over,
  }) as ProtectedBlockView;
const care = (over: Partial<CareItemView>) =>
  ({
    id: 'c',
    kind: 'discreet_help',
    status: 'planned',
    helped: null,
    scheduledDate: null,
    ...over,
  }) as CareItemView;
const note = (over: Partial<RelationshipNoteItem>) =>
  ({
    id: 'n',
    text: 'Gosta de peônias',
    category: 'likes',
    origin: 'she_told',
    ...over,
  }) as RelationshipNoteItem;

describe('lugares do Quarto', () => {
  it('lê o valor digitado e recusa o que o servidor não aceita', () => {
    expect(['', 'R$ 120', '89,90', '1.250,50', '12.5'].map(moneyOf)).toEqual([
      null,
      120,
      89.9,
      1250.5,
      12.5,
    ]);
    expect([65, 89.9].map(moneyText)).toEqual(['R$ 65', 'R$ 89,90']);
    expect(['cem', '-3', '100001', '1,234'].map(moneyOf)).toEqual(Array(4).fill(undefined));
  });

  it('só abre endereço de site', () => {
    expect(safeHref('https://loja.example/vaso')).toBe('https://loja.example/vaso');
    expect(
      ['javascript:alert(1)', 'data:text/html,x', 'loja', '', null].map((url) => safeHref(url)),
    ).toEqual(Array(5).fill(null));
  });

  it('escreve durações e guarda a escolha que não é das comuns', () => {
    expect([45, 90, 120].map(spanText)).toEqual(['45 min', '1h30', '2h']);
    expect(withOwn([30, 60], 50)).toEqual([30, 50, 60]);
  });

  it('separa o assunto que está na hora dos que ficam para depois', () => {
    const thread = (over: Partial<RelationshipThreadItem>) =>
      ({ status: 'open', savedForHardDays: false, remindAt: null, ...over }) as RelationshipThreadItem;
    const { now, chats, later, goodNews } = sortTopics(
      [
        thread({ id: 'vem', kind: 'event', remindAt: '2027-01-09' }),
        thread({ id: 'hora', kind: 'event', remindAt: '2027-01-01' }),
        thread({ id: 'papo', kind: 'next_chat' }),
        thread({ id: 'boa', kind: 'good_news', status: 'closed' as never, savedForHardDays: true }),
      ],
      TODAY,
    );
    expect(now?.id).toBe('hora');
    expect([chats, later, goodNews].map((list) => list.map((item) => item.id))).toEqual([
      ['papo'],
      ['vem'],
      ['boa'],
    ]);
  });

  it('acha anotação sem acento e diz o que vale confirmar', () => {
    const notes = [note({}), note({ id: 'p', text: 'Cerâmica', origin: 'guess', confirmed: false })];
    expect(findNotes(notes, 'peonia', 'all')).toHaveLength(1);
    expect(findNotes(notes, '', 'sizes')).toHaveLength(0);
    expect(toConfirm(notes).map((item) => item.id)).toEqual(['p']);
    const few = drawersFor(note({ suggestedCategory: 'sizes' }), 'general', false).map(({ id }) => id);
    expect(few).toHaveLength(4);
    expect(few).toEqual(expect.arrayContaining(['sizes', 'general']));
  });

  it('pergunta da ajuda que já chegou e só diz a hora quando ela foi reservada', () => {
    const items = [
      care({ id: 'depois', scheduledDate: '2027-01-05', startMinute: 1080, routineCommitmentId: 'r' }),
      care({ id: 'hoje', scheduledDate: TODAY, startMinute: 1140 }),
      care({ id: 'feita', status: 'done', helped: 'yes' }),
    ];
    const { ask, planned, past } = sortCare(items, TODAY);
    expect([ask?.id, planned[0]?.id, past[0]?.id]).toEqual(['hoje', 'depois', 'feita']);
    expect(helpLine(items[1]!, TODAY)).toBe('Hoje');
    expect(helpLine(items[0]!, TODAY)).toContain('às 18h');
  });

  it('leva o presente da compra à entrega; a experiência não embrulha', () => {
    expect(
      (['idea', 'bought', 'wrapped'] as const).map((status) => giftStep(gift({ status })).button),
    ).toEqual(['Comprei', 'Embrulhei', 'Entreguei']);
    expect(giftStep(gift({ status: 'bought', kind: 'experience' }))).toMatchObject({
      done: 1,
      of: 2,
      status: 'given',
    });
    const timeline = {
      ...plan,
      buyByDate: '2027-02-04',
      wrapByDate: '2027-02-16',
      deliverByDate: '2027-02-18',
    };
    const book = gift({ id: 'livro', timeline });
    expect(giftPlan(book)).toBe('Comprar até 04/02 · embrulhar em 16/02 · entregar em 18/02');
    expect(giftPlan({ ...book, status: 'bought' })).toBe('Embrulhar em 16/02 · entregar em 18/02');
    expect(nextGift([gift({ id: 'solta' }), book])?.id).toBe('livro');
    expect(nextGift([gift({ id: 'solta' })])).toBeNull();
  });

  it('mostra o próximo encontro, um de cada ritual e os que passaram', () => {
    const ritual = { isRitual: true, title: 'Passeio', startMinute: 600 };
    const { next, rituals, others, past } = sortBlocks(
      [
        block({ id: 'r2', date: '2027-01-17', ...ritual }),
        block({ id: 'r1', date: '2027-01-10', ...ritual }),
        block({ id: 'perto' }),
        block({ id: 'longe', date: '2027-01-20' }),
        block({ id: 'foi', date: '2026-12-30' }),
        block({ id: 'nao', status: 'cancelled' }),
      ],
      TODAY,
    );
    expect([next?.id, rituals.map((b) => b.id), others.map((b) => b.id), past.map((b) => b.id)]).toEqual(
      ['perto', ['r1'], ['longe'], ['foi']],
    );
    expect(blockLine(block({ travelMinutes: 15 }))).toBe('19h às 21h · mais 30 min de caminho');
    expect([-1, 0, 1, 9].map(daysLeft)).toEqual(['Já passou', 'É hoje', 'É amanhã', 'Faltam 9 dias']);
  });

  it('filtra as ideias e encurta os motivos da sugestão', () => {
    const ideas = [{ tried: true, wantToRepeat: true }, { tried: false }] as DateIdeaView[];
    expect((['all', 'new', 'repeat'] as const).map((id) => filterIdeas(ideas, id).length)).toEqual([
      2, 1, 1,
    ]);
    expect(
      shortReasons(['Algo novo juntos', 'Combina com sua Energia atual', 'Cabe nos 960 min livres']),
    ).toEqual(['combina com sua energia']);
  });

  it('mostra só as respostas escritas e as gratidões da semana', () => {
    const answers = answersOf(
      { kind: 'weekly', whatWasGood: 'A serra', whatSheMentioned: ' ' } as ReflectionView,
      'Ana',
    );
    expect(answers.map(({ text }) => text)).toEqual(['A serra']);
    const thanks = (createdAt: string) => care({ kind: 'gratitude', createdAt });
    expect(
      weekGratitudes([thanks('2027-01-01T10:00:00Z'), thanks('2026-12-20T10:00:00Z')], TODAY),
    ).toHaveLength(1);
  });
});
