// Os seis lugares do Quarto no celular, tocados de ponta a ponta com a API simulada. Nomes fictícios.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { todayKey } from '~/composables/utils/dayKeys';
import PrivateRoomView from '~/features/relationships/components/PrivateRoomView.vue';

type Body = Record<string, unknown>;
const api = vi.hoisted(() => ({ fetch: vi.fn() }));
const askConfirm = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', async (original) => ({
  ...(await original<object>()),
  askConfirm,
}));

const TODAY = todayKey();
const LATER = '2099-05-10';
const STATUS = { initialized: true, paused: false, autoLockMinutes: 10, researchAiEnabled: true };
const calm = { triggered: false, message: '', resources: [] };
const gift = (id: string, title: string, over: Body = {}): Body => ({
  id,
  title,
  kind: 'item',
  origin: 'my_idea',
  status: 'idea',
  priceBrl: null,
  budgetBrl: null,
  targetDate: null,
  validUntil: null,
  url: '',
  timeline: { buyByDate: null, wrapByDate: null, deliverByDate: null, deliveryRiskWarning: null },
  ...over,
});
const care = (id: string, title: string, over: Body = {}): Body => ({
  id,
  title,
  kind: 'discreet_help',
  status: 'planned',
  heavyPeriodLabel: '',
  helped: null,
  thanked: false,
  startMinute: 1140,
  scheduledDate: null,
  createdAt: `${TODAY}T12:00:00Z`,
  ...over,
});
const block = (id: string, title: string, over: Body = {}): Body => ({
  id,
  title,
  date: LATER,
  startMinute: 1140,
  durationMinutes: 120,
  travelMinutes: 0,
  status: 'scheduled',
  isRitual: false,
  needsReservation: false,
  reservationDone: false,
  ...over,
});

describe('os lugares do Quarto no celular', () => {
  let view: VueWrapper;
  let data: Record<string, unknown>;
  let sent: Array<{ call: string; body?: Body }>;
  let broken: string;

  const text = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  async function press(selector: string, words = '') {
    const found = [...document.querySelectorAll<HTMLButtonElement>(selector)].find((el) =>
      `${el.textContent} ${el.getAttribute('aria-label')}`.includes(words),
    );
    if (!found) throw new Error(`sem "${words}" em ${selector}`);
    if (found.disabled) throw new Error(`"${words}" está desligado`);
    found.click();
    await flushPromises();
  }
  async function write(selector: string, value: string) {
    const field = document.querySelector<HTMLInputElement>(selector);
    if (!field) throw new Error(`sem campo ${selector}`);
    field.value = value;
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
    await flushPromises();
  }
  async function check(selector: string) {
    document.querySelector<HTMLInputElement>(selector)!.click();
    await flushPromises();
  }
  async function submit() {
    document
      .querySelector('.bottom-sheet form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
  }
  const bodyOf = (call: string) => sent.filter((item) => item.call === call).at(-1)?.body;
  const tab = (name: string) => press('.seg button', name);

  /** o que o servidor devolve ao mudar um item: ele mesmo, com a mudança */
  const all = () =>
    [data.care, data.gifts]
      .flatMap((group) => Object.values(group as Record<string, Body[]>).flat())
      .concat(Object.values(data).filter(Array.isArray).flat() as Body[]);
  async function answer(url: string, options: { method?: string; body?: Body } = {}) {
    const path = url.replace('/relationships/', '').replace(/\?.*/, '');
    const call = `${options.method ?? 'GET'} ${path}`;
    sent.push({ call, body: options.body });
    if (broken === call) throw new Error('Sem conexão');
    const made = { id: 'novo', date: TODAY, ...options.body };
    if (call === 'GET vault/status') return STATUS;
    if (call === 'POST vault/unlock') return { vaultToken: 'tok', status: STATUS };
    if (call === 'POST care') return { item: care('novo', '', options.body), safetyNotice: calm };
    if (call === 'POST date-ideas') return { idea: made, safetyNotice: calm };
    if (call === 'POST threads') {
      return { thread: { status: 'open', remindAt: null, ...made }, safetyNotice: calm };
    }
    if (call === 'POST moments') return { moment: made, safetyNotice: calm };
    if (call === 'POST reflections') return { reflection: made, safetyNotice: calm };
    if (call === 'POST agreements') return { agreement: made, safetyNotice: calm };
    if (call === 'POST protected-blocks') {
      return { block: block('novo', '', options.body), safetyNotice: calm };
    }
    if (call.startsWith('DELETE')) return { deleted: true };
    if (call.startsWith('PATCH')) {
      const id = path.split('/')[1];
      const changed = { ...all().find((item) => item.id === id), ...options.body };
      if (call.startsWith('PATCH notes/')) return { note: changed, safetyNotice: calm };
      if (call.startsWith('PATCH agreements/')) return { agreement: changed, safetyNotice: calm };
      return changed;
    }
    if (call.startsWith('POST') && !(path in data)) return made;
    return data[path] ?? [];
  }

  async function openPlace(place: string) {
    view = mount(PrivateRoomView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    });
    await flushPromises();
    await write('[data-input=vault-unlock-pass] input', '2468');
    document.querySelector('.cover-form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
    await press(`[data-place=${place}]`);
  }

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    resetPhoneLayout();
    sent = [];
    broken = '';
    data = {
      people: [
        {
          id: 'p1',
          displayName: 'Ana',
          role: 'partner',
          isPrimaryPartner: true,
          nickname: '',
          essentials: { sizes: ['sapato 37'], allergies: [], favorites: [], supportStyle: '' },
          circle: [],
          goals: [],
          notesSummary: '',
          checkInIntervalDays: null,
          lastTopic: '',
        },
      ],
      care: { items: [], pastHelpfulIdeas: [] },
      gifts: { ideas: [], history: [] },
      'off-date-treat': { enabled: false, suggestion: null },
      'protected-blocks/week-warning': { shouldWarn: false, message: null, suggestedSlots: [] },
    };
    api.fetch.mockReset().mockImplementation(answer);
    askConfirm.mockReset().mockResolvedValue(true);
  });
  afterEach(() => {
    view.unmount();
    vi.unstubAllGlobals();
    resetPhoneLayout();
    document.body.innerHTML = '';
  });

  it('guarda um assunto novo e uma anotação solta na gaveta escolhida', async () => {
    data.notes = [
      {
        id: 'n1',
        text: 'Feira de sábado',
        inInbox: true,
        category: 'inbox',
        origin: 'she_told',
        suggestedCategory: 'likes',
        observedDate: TODAY,
        createdAt: TODAY,
      },
    ];
    await openPlace('capture');
    // sem assunto em aberto, a página já abre no que falta organizar
    expect(text('.rp-now')).toContain('Feira de sábado');
    await tab('Para falar');
    await press('[data-action=new-topic]');
    await write('[data-input=topic-title]', 'Apresentação');
    await submit();
    expect(bodyOf('POST threads')).toMatchObject({ personId: 'p1', title: 'Apresentação' });
    await tab('A organizar');
    await press('.rp-chips button', 'Sonhos');
    await press('[data-action=sort-note]');
    expect(bodyOf('PATCH notes/n1')).toMatchObject({ category: 'dreams', inInbox: false });
  });

  it('pergunta se a ajuda funcionou e anota a gratidão', async () => {
    data.care = {
      items: [care('c1', 'Fazer o mercado', { scheduledDate: TODAY })],
      pastHelpfulIdeas: [],
    };
    await openPlace('care');
    expect(text('.rp-now')).toContain('Isso ajudou?');
    await press('.rp-now .lf-plain', 'Em parte');
    expect(bodyOf('PATCH care/c1')).toMatchObject({ helped: 'partial' });
    await tab('Agradecer');
    await write('[data-input=gratitude]', 'Passou café');
    await press('.rp-now .lf-go');
    expect(bodyOf('POST care')).toMatchObject({ kind: 'gratitude', title: 'Passou café' });
  });

  it('leva um presente da compra à entrega e guarda a reação', async () => {
    data.gifts = { ideas: [gift('g1', 'Livro', { targetDate: LATER })], history: [] };
    await openPlace('gifts');
    await press('[data-action=gift-step]');
    expect(bodyOf('PATCH gifts/g1')).toEqual({ status: 'bought' });
    data.gifts = { ideas: [gift('g1', 'Livro', { status: 'wrapped' })], history: [] };
    await press('[data-action=gift-step]');
    expect(text('[data-action=gift-step]')).toBe('Entreguei');
    await press('[data-action=gift-step]');
    await write('[data-input=gift-reaction]', 'Amou');
    await submit();
    expect(bodyOf('PATCH gifts/g1')).toEqual({ status: 'given', reactionNote: 'Amou' });
  });

  it('liga a ideia de presente à data importante e não guarda valor torto', async () => {
    data.dates = [
      {
        id: 'd1',
        title: 'Aniversário',
        exactDate: LATER,
        recurringYearly: true,
        leadDays: [7],
        schedule: { nextOccurrence: LATER, daysUntil: 40, alertDates: [] },
      },
    ];
    await openPlace('gifts');
    await press('[data-action=new-gift]');
    await write('[data-input=gift-title]', 'Vaso');
    await write('[data-input=gift-price]', 'caro');
    await submit();
    expect(bodyOf('POST gifts')).toBeUndefined();
    await write('[data-input=gift-price]', '65,50');
    await write('[data-input=gift-when]', 'd1');
    await submit();
    expect(bodyOf('POST gifts')).toMatchObject({
      title: 'Vaso',
      origin: 'she_asked',
      priceBrl: 65.5,
      targetDate: LATER,
      occasionTitle: 'Aniversário',
    });
    await tab('Datas');
    await press('.rp-ticket button');
    await press('.bottom-sheet .rp-chips button', '21');
    await submit();
    expect(bodyOf('PATCH dates/d1')).toMatchObject({ leadDays: [21, 7] });
  });

  it('só pesquisa depois que a pessoa confere o texto, e mudar o texto pede nova conferência', async () => {
    data['research/preview'] = {
      blocked: false,
      refusal: null,
      previewText: 'vaso',
      removedItems: ['nome'],
      linkedNoteId: null,
    };
    data['research/execute'] = {
      blocked: false,
      refusal: null,
      aiUsed: true,
      consultedAt: TODAY,
      notice: 'ok',
      options: [
        {
          title: 'Vaso azul',
          summary: 'De vidro',
          url: 'https://loja.example/vaso',
          linkedNoteReason: 'flores',
        },
        { title: 'Link ruim', summary: '', url: 'javascript:alert(1)', linkedNoteReason: '' },
      ],
    };
    await openPlace('gifts');
    await tab('Pesquisar');
    await write('[data-input=research-query]', 'vaso para Ana');
    document
      .querySelector('.leaf-scroll form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
    expect(text('.leaf-scroll')).toContain('Já tirei: nome.');
    await check('[data-input=research-sure]');
    await write('[data-input=research-text]', 'vaso de vidro');
    await expect(press('.leaf-scroll .lf-go', 'Pesquisar')).rejects.toThrow('desligado');
    await check('[data-input=research-sure]');
    document
      .querySelector('.leaf-scroll form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
    expect(bodyOf('POST research/execute')).toMatchObject({
      approvedPreviewText: 'vaso de vidro',
      previewConfirmed: true,
    });
    expect([...document.querySelectorAll('.leaf-scroll a')].map((a) => a.getAttribute('href'))).toEqual([
      'https://loja.example/vaso',
    ]);
    data.gifts = { ideas: [gift('g9', 'Vaso azul')], history: [] };
    await press('.rp-now button', 'Guardar nas ideias');
    expect(bodyOf('POST gifts')).toMatchObject({ title: 'Vaso azul', origin: 'ai_suggestion' });
    expect(text('.rp-now button')).toBe('Já está nas ideias');
    await tab('Ideias');
    await tab('Pesquisar');
    expect(document.querySelector('[data-input=research-query]')).not.toBeNull();
  });

  it('marca uma ideia como encontro, confirma a reserva e fala do que já passou', async () => {
    data['date-ideas'] = [
      {
        id: 'i1',
        title: 'Aula de cerâmica',
        costLevel: 'medium',
        estimatedCostBrl: null,
        durationMinutes: 50,
        travelMinutes: 0,
        weather: 'any',
        energyRequired: 'low',
        needsReservation: true,
        reservationLeadDays: 4,
        tried: false,
      },
    ];
    data['protected-blocks'] = [
      block('b1', 'Jantar', { needsReservation: true }),
      block('b2', 'Cinema', { date: '2020-01-01' }),
    ];
    await openPlace('dates');
    await press('.lf-box button', 'Reservei');
    expect(bodyOf('PATCH protected-blocks/b1')).toEqual({ reservationDone: true });
    expect(document.querySelector('.lf-box')).toBeNull();
    await press('.rp-list button', 'Aconteceu');
    expect(bodyOf('PATCH protected-blocks/b2')).toEqual({ status: 'completed' });
    await tab('Ideias');
    await press('.rp-list .lf-plain', 'Marcar');
    await write('[data-input=block-date]', '2099-05-13');
    await check('[data-input=block-ritual]');
    await submit();
    expect(bodyOf('POST protected-blocks')).toMatchObject({
      title: 'Aula de cerâmica',
      date: '2099-05-13',
      durationMinutes: 50,
      isRitual: true,
      // quarta-feira, com o domingo valendo zero
      recurrenceWeeklyDay: 3,
      repeatWeeks: 4,
      needsReservation: true,
      reservationLeadDays: 4,
      dateIdeaId: 'i1',
    });
    expect(text('.seg [aria-selected=true], .seg [aria-pressed=true], .seg .is-active')).toContain(
      'Marcados',
    );
  });

  it('faz a reflexão da semana uma pergunta por vez e pergunta antes de perder o texto', async () => {
    data.care = { items: [care('c9', 'Ouviu a história', { kind: 'gratitude' })], pastHelpfulIdeas: [] };
    await openPlace('journal');
    await tab('Reflexões');
    await press('.rp-row', 'Como foi a semana');
    expect(text('.bottom-sheet')).toContain('Ouviu a história');
    await submit();
    await write('[data-input=answer-whatWasGood]', 'A serra');
    askConfirm.mockResolvedValueOnce(false);
    await press('.bottom-sheet .lf-plain', 'Cancelar');
    expect(text('.bottom-sheet')).toContain('O que foi bom');
    await submit();
    await submit();
    broken = 'POST reflections';
    await submit();
    expect(text('.bottom-sheet [role=alert]')).toContain('Sem conexão');
    broken = '';
    await submit();
    expect(bodyOf('POST reflections')).toMatchObject({
      kind: 'weekly',
      whatWasGood: 'A serra',
      reviewedGratitudeIds: ['c9'],
    });
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('a visão de fora espera esfriar, e o combinado vencido pede só uma resposta', async () => {
    data.agreements = [
      {
        id: 'a1',
        title: 'Sexta sem celular',
        details: '',
        status: 'active',
        agreedDate: '2026-12-04',
        reviewDate: TODAY,
        dueForReview: true,
      },
    ];
    await openPlace('journal');
    await tab('Reflexões');
    await press('.rp-row', 'Visão de fora');
    await expect(press('.bottom-sheet .lf-go')).rejects.toThrow('desligado');
    await check('[data-input=cooled]');
    await submit();
    expect(document.querySelector('.bottom-sheet textarea')).not.toBeNull();
    await press('.bottom-sheet .lf-plain', 'Cancelar');
    await tab('Combinados');
    await press('[data-review=works]');
    expect(bodyOf('PATCH agreements/a1/review') ?? bodyOf('PATCH agreements/a1')).toEqual({
      outcome: 'works',
    });
    await press('[data-action=new-pact]');
    await write('[data-input=pact-title]', 'Avisar atraso');
    await submit();
    expect(bodyOf('POST agreements')).toMatchObject({ title: 'Avisar atraso', reviewDate: null });
  });
});
