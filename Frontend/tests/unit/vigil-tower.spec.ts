import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { resetMonitoringState, useMonitoring } from '~/composables/useMonitoring';
import { resetSettingsState, useSettings } from '~/composables/useSettings';
import { resetSourceLockState } from '~/composables/useSourceLock';
import VigilTowerDrawer from '~/features/monitoring/components/VigilTowerDrawer.vue';
import { resetFocusContracts } from '~/features/monitoring/composables/useFocusContracts';
import { scheduleText } from '~/features/monitoring/composables/useVigilTopics';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const source = (pattern: string) => ({ matchType: 'domain', pattern });
const rule = (_id: string, enabled: boolean) => ({
  _id,
  name: _id,
  enabled,
  trigger: { type: 'low-checkin' },
  action: { type: 'gentle-nudge', message: 'Uma pausa?' },
  cooldownMinutes: 60,
});
const answers: Array<[string, unknown]> = [
  [
    '/guardian/lock',
    {
      enabled: true,
      expired: false,
      current: null,
      released: null,
      passes: [],
      sources: [],
      pending: null,
      guardian: { connected: false, extension: null, paused: false },
    },
  ],
  ['/guardian/contracts', { open: [], recent: [], exitsUsed: 0, stakes: {}, fixedAllowlist: [] }],
  ['/guardian/usage', { usage: { social: 900, games: 540 } }],
  [
    '/guardian',
    {
      softBlock: { focus: true, breaks: false },
      schedule: { mode: 'routine', daysOfWeek: [1], startMinute: 0, endMinute: 0 },
      shareDetails: false,
      categories: [
        { id: 'social', enabled: true, sources: [source('x.com'), source('reddit.com')] },
        { id: 'games', enabled: false, sources: [source('twitch.tv')] },
      ],
    },
  ],
  ['/if-then-rules', [rule('a', true), rule('b', true), rule('c', false)]],
  ['/privacy-rules', []],
  ['/signals', []],
];

beforeEach(() => {
  setActivePinia(createPinia());
  resetPhoneLayout();
  resetMonitoringState();
  resetSettingsState();
  resetSourceLockState();
  resetFocusContracts();
  answers.find(([part]) => part === '/signals')![1] = [];
  for (const mock of Object.values(http)) mock.mockReset();
  http.get.mockImplementation(async (url: string) => answers.find(([part]) => url.includes(part))?.[1]);
});
enableAutoUnmount(afterEach);
afterEach(() => {
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

const open = async () => {
  useMonitoring().openDrawer();
  const wrapper = mount(VigilTowerDrawer, {
    global: { stubs: { Teleport: true, NuxtLink: { template: '<a><slot /></a>' } } },
  });
  await flushPromises();
  return wrapper;
};
type Tower = Awaited<ReturnType<typeof open>>;
const topics = (w: Tower) =>
  w.findAll('.topic').map((t) => [t.find('strong').text(), t.find('small').text()]);
const title = (w: Tower) => w.find('#vigil-topic-title').text();
const topic = (w: Tower, name: string) => w.findAll('.topic').find((t) => t.text().startsWith(name))!;

describe('Torre de Vigília: um assunto por vez (ADR-038)', () => {
  it('só carrega quando abre, e a lista diz como cada assunto está', async () => {
    mount(VigilTowerDrawer, { global: { stubs: { Teleport: true } } });
    await flushPromises();
    expect(http.get).not.toHaveBeenCalled();

    const w = await open();
    expect(topics(w)).toEqual([
      ['Distrações', '2 fontes · 24 min hoje'],
      ['Quando ele age', 'No trabalho e nas aulas'],
      ['Trava das fontes', 'Abertas agora'],
      ['Contrato de foco', 'Nenhum valendo'],
      ['Regras Se-Então', '2 ativas, 1 pausada'],
      ['O que ele viu', 'Nada ainda'],
    ]);
    expect(w.find('[aria-label="O Guardião agora"]').text()).toContain('Guardião fechado');
  });

  it('no computador começa nas Distrações, e a lista troca o assunto ao lado', async () => {
    const w = await open();
    expect(title(w)).toBe('Distrações');
    expect(topic(w, 'Distrações').attributes('aria-current')).toBe('true');

    await topic(w, 'Regras Se-Então').trigger('click');
    expect(title(w)).toBe('Regras Se-Então');
    expect(w.findAll('.rule')).toHaveLength(3);
    expect(w.find('[aria-label="Voltar aos assuntos da Torre"]').exists()).toBe(false);
  });

  it('registrar o contexto fecha a folha e chama a pergunta da Vigília', async () => {
    // a Torre só se abre com a Vigília ligada
    useSettings().settings.value = { monitoringEnabled: true };
    const monitoring = useMonitoring();
    const w = await open();
    await w
      .findAll('button')
      .find((b) => b.text() === 'Registrar contexto agora')!
      .trigger('click');
    expect(monitoring.drawerOpen.value).toBe(false);
    expect(monitoring.promptDue.value).toBe(true);
  });

  it('o link da semana e o Esc fecham', async () => {
    const monitoring = useMonitoring();
    const w = await open();
    await w.find('.tower-foot a').trigger('click');
    expect(monitoring.drawerOpen.value).toBe(false);

    monitoring.openDrawer();
    await flushPromises();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(monitoring.drawerOpen.value).toBe(false);
  });

  it('no celular abre na lista; o assunto ocupa a tela e tem volta', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const w = await open();
    expect(w.find('#vigil-topic-title').exists()).toBe(false);
    expect(topics(w)).toHaveLength(6);

    await topic(w, 'Quando ele age').trigger('click');
    expect(title(w)).toBe('Quando ele age');
    expect(w.find('.topic').exists()).toBe(false);

    await w.find('[aria-label="Voltar aos assuntos da Torre"]').trigger('click');
    expect(topics(w)).toHaveLength(6);
  });

  it('no celular, as distrações somam só as listas ligadas e mostram os endereços em etiquetas', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const w = await open();
    await topic(w, 'Distrações').trigger('click');
    await flushPromises();
    expect(w.findAll('.tower-totals div').map((d) => d.text())).toEqual([
      'listas ligadas1 de 2',
      'fontes vigiadas2',
      'hoje24 min',
    ]);
    const rows = w.findAll('.source-row');
    expect(rows[0]!.findAll('.tags i').map((tag) => tag.text())).toEqual(['x', 'reddit']);
    // a lista aberta mostra o endereço inteiro
    await rows[0]!.find('.row-toggle').trigger('click');
    expect(rows[0]!.text()).toContain('reddit.com');
    expect(rows[0]!.find('.tags').exists()).toBe(false);
  });

  it('a visita do Guardião é a categoria, o site e o tempo, sem o motivo repetido', async () => {
    const visit = {
      _id: 's1',
      source: 'os-guardian',
      sanitizedText: 'Fonte de dopamina: Redes sociais',
      extractedHost: null,
      appOrSite: 'x.com',
      classification: 'distracted',
      confidence: 1,
      rationale: 'Está na sua lista de fontes de dopamina.',
      classificationSource: 'guardian',
      dopamineCategory: 'social',
      durationSeconds: 340,
      occurredAt: new Date().toISOString(),
    };
    answers.find(([part]) => part === '/signals')![1] = [visit];
    const w = await open();
    await topic(w, 'O que ele viu').trigger('click');
    expect(w.find('.what').text().replace(/\s+/g, ' ')).toBe('Redes sociais · x.com');
    expect(w.find('.signal-text').text()).toContain('6 min · visto pelo Guardião');
    expect(w.find('.signal-text').text()).not.toContain('lista de fontes');
  });

  it('no celular, o que ele viu começa pelos 10 mais recentes, e o resto continua lá', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    const note = (i: number) => ({
      _id: `s${i}`,
      sanitizedText: `Anotação ${i}`,
      classification: 'neutral',
      classificationSource: 'heuristic',
      occurredAt: new Date().toISOString(),
    });
    answers.find(([part]) => part === '/signals')![1] = Array.from({ length: 12 }, (_, i) => note(i));
    const w = await open();
    await topic(w, 'O que ele viu').trigger('click');
    expect(w.findAll('.signal')).toHaveLength(10);

    await w
      .findAll('button')
      .find((b) => b.text() === 'Ver os 2 mais antigos')!
      .trigger('click');
    expect(w.findAll('.signal')).toHaveLength(12);
  });

  it('resume o horário escolhido', () => {
    const custom = { mode: 'custom' as const, daysOfWeek: [1, 2, 3, 4, 5] };
    expect(scheduleText({ ...custom, startMinute: 540, endMinute: 1080 })).toBe(
      'Seg a Sex, 09:00 às 18:00',
    );
    expect(scheduleText({ ...custom, mode: 'always', startMinute: 0, endMinute: 0 })).toBe(
      'A qualquer hora',
    );
  });
});
