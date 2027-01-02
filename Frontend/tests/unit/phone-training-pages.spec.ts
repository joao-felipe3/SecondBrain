// As seis páginas do Campo de Treino no celular: o que cada botão manda ao servidor e o que fica na tela.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import TrainingGroundView from '~/features/training/components/TrainingGroundView.vue';
import { ACTIVE_WORKOUT_DRAFT_KEY } from '~/features/training/trainingSession.utils';
import type {
  MacrocycleItem,
  MicrocycleSession,
  MicrocycleWeek,
  PainLogItem,
} from '~/features/training/training.types';
import {
  analytics,
  block,
  CATALOG,
  cycle,
  item,
  MONDAY,
  record,
  session,
  week,
} from './training-fixtures';

// sexta, 1º de janeiro de 2027, 22h30 em São Paulo: em Londres já é dia 2
vi.hoisted(() => {
  process.env.TZ = 'America/Sao_Paulo';
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T01:30:00Z') });
});
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: ask }));

let view: VueWrapper;
let current: MicrocycleWeek;
let cycles: MacrocycleItem[];
let pains: PainLogItem[];
const squash = (text?: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

/** o último botão com este texto ou rótulo: o da folha que subiu vence o da página */
async function press(name: string) {
  const found = [...document.body.querySelectorAll('button')].filter(
    (el) => el.getAttribute('aria-label') === name || squash(el.textContent) === name,
  );
  if (!found.length) throw new Error(`sem botão "${name}"`);
  found.at(-1)!.click();
  await flushPromises();
}
async function fill(selector: string, value: string) {
  const el = document.body.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  el.value = value;
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  await flushPromises();
}
const page = () => squash(view.get('.academy-leaf').text());
const sheet = () => squash([...document.body.querySelectorAll('.bottom-sheet')].at(-1)?.textContent);

async function open(tool: string, sessions: MicrocycleSession[] = []) {
  current = week(sessions);
  view = mount(TrainingGroundView, {
    attachTo: document.body,
    global: {
      mocks: { $router: {} },
      stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } },
    },
  });
  await flushPromises();
  await view.get(`[data-tool='${tool}']`).trigger('click');
  await flushPromises();
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetPhoneLayout();
  cycles = [cycle()];
  pains = [];
  ask.mockResolvedValue(true);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  api.get.mockImplementation(async (url: string) => {
    if (url === '/training/exercises') return CATALOG;
    if (url === '/training/macrocycles') return cycles;
    if (url.startsWith('/training/microcycles')) return current;
    if (url.startsWith('/training/analytics')) return analytics();
    if (url.startsWith('/training/pain-logs')) return pains;
    if (url.startsWith('/training/day-impact')) throw new Error('fora do ar');
    return [];
  });
  api.post.mockImplementation(async (url: string, body: object) =>
    url.endsWith('/reschedule')
      ? { microcycle: current, recoveryCheck: { ok: true, warning: null } }
      : { id: 'novo', ...body },
  );
  api.patch.mockImplementation(async () => current);
  api.remove.mockImplementation(async () => current);
});
afterEach(() => {
  view?.unmount();
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

describe('página Semana', () => {
  const walk = () => session({ id: 's2', date: '2027-01-02', title: 'Caminhada', kind: 'cardio' });

  it('marca como feito, muda de dia e remove', async () => {
    await open('micro', [session(), walk()]);
    expect(page()).toContain('Segunda · descanso');
    await view.findAll('.line-day').at(-1)!.trigger('click');
    await flushPromises();
    expect(sheet()).toContain('Caminhada');
    await press('Feito');
    expect(api.patch.mock.calls.at(-1)).toEqual([
      expect.stringContaining('s2'),
      expect.objectContaining({ status: 'done' }),
    ]);
    const days = [...document.body.querySelectorAll<HTMLButtonElement>('.bottom-sheet .tp-days button')];
    expect(days.map((day) => day.disabled)).toEqual([true, true, true, true, false, false, false]);
    days.at(-1)!.click();
    await flushPromises();
    expect(api.post.mock.calls.at(-1)).toEqual([
      expect.stringContaining('/s2/reschedule'),
      expect.objectContaining({ targetDate: '2027-01-03' }),
    ]);
    await press('Remover');
    expect(ask).toHaveBeenCalled();
    expect(api.remove.mock.calls.at(-1)![0]).toContain('s2');
  });

  it('monta um treino com exercícios do catálogo', async () => {
    await open('micro');
    await press('+ Novo treino');
    await fill('.bottom-sheet input', 'Pernas leves');
    await press('+ Exercício do catálogo');
    const choice = [...document.body.querySelectorAll<HTMLButtonElement>('.pick-list button')];
    choice.find((el) => el.textContent!.includes('Cadeira'))!.click();
    await flushPromises();
    (document.body.querySelector('.bottom-sheet .lf-go') as HTMLButtonElement).click();
    await flushPromises();
    const sent = api.post.mock.calls.find(([url]) => url.endsWith('/week/sessions'))![1];
    expect(JSON.stringify(sent)).toContain('Pernas leves');
    expect(JSON.stringify(sent)).toContain('Cadeira extensora');
    expect(document.body.querySelector('.bottom-sheet')).toBeNull();
  });

  it('não troca o treino em andamento sem perguntar', async () => {
    await open('micro', [session(), walk()]);
    await press('Treinar');
    const going = () => JSON.parse(localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY)!).microcycleSessionId;
    expect(going()).toBe('s1');
    view.unmount();

    await open('micro', [session(), walk()]);
    ask.mockResolvedValue(false);
    await view.findAll('.line-day').at(-1)!.trigger('click');
    await press('Treinar agora');
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Trocar de treino?' }));
    expect(going()).toBe('s1');
    ask.mockResolvedValue(true);
    await press('Treinar agora');
    expect(going()).toBe('s2');
  });
});

describe('páginas Evolução e Cardio', () => {
  it('mostra os números da semana e o recorde, e troca de exercício', async () => {
    api.get.mockImplementation(async (url: string) =>
      url.startsWith('/training/analytics')
        ? analytics({
            exerciseRecords: [
              record(),
              record({
                exerciseKey: 'name:prancha',
                exerciseName: 'Prancha',
                maxWeightKg: 0,
                bestReps: 40,
              }),
            ],
          })
        : url.startsWith('/training/microcycles')
          ? current
          : [],
    );
    await open('progress');
    expect(page()).toContain('5,6 t');
    expect(page()).toContain('Agachamento livre');
    expect(page()).toContain('82,5 kg, recorde');
    await press('Próximo exercício');
    expect(page()).toContain('Prancha');
  });

  it('registra o cardio no dia de quem usa, mesmo tarde da noite', async () => {
    await open('cardio');
    expect(page()).toContain('45 min');
    await press('+ Registrar');
    await press('Corrida');
    await press('Forte');
    await press('Guardar');
    const [url, sent] = api.post.mock.calls.at(-1)!;
    expect(url).toBe('/training/workouts');
    expect(sent).toMatchObject({
      date: '2027-01-01',
      title: 'Corrida',
      kind: 'cardio',
      cardio: { durationMinutes: 30, distanceKm: null, zone: 'z4', source: 'manual' },
    });
    expect(document.body.querySelector('.bottom-sheet')).toBeNull();
  });

  it('se o servidor recusa o cardio, a folha continua aberta e diz por quê', async () => {
    await open('cardio');
    await press('+ Registrar');
    api.post.mockRejectedValue(Object.assign(new Error('x'), { statusCode: 400, status: 400 }));
    await press('Guardar');
    expect(sheet()).toContain('Registrar cardio');
    expect(document.body.querySelector('.bottom-sheet [role=alert]')).not.toBeNull();
  });
});

describe('página Ciclo', () => {
  it('abre no bloco de agora e muda o peso da semana', async () => {
    await open('macro');
    expect(page()).toContain('Semana 3 de 12');
    api.patch.mockResolvedValue(cycle());
    await press('Leve');
    expect(api.patch.mock.calls.at(-1)).toEqual([
      '/training/macrocycles/c1/mesocycles/b1/weeks/3',
      expect.objectContaining({ intensity: 'light' }),
    ]);
  });

  it('adiciona um bloco depois do último', async () => {
    await open('macro');
    await press('+ Próximo bloco');
    expect(sheet()).toContain('De 11/01 a 07/02');
    api.post.mockResolvedValue(cycle({ mesocycles: [block(), block({ id: 'b2', title: 'Fôlego' })] }));
    await press('Adicionar bloco');
    expect(api.post.mock.calls.at(-1)![0]).toBe('/training/macrocycles/c1/mesocycles');
    expect(page()).toContain('Fôlego');
  });

  it('volta a seguir um ciclo guardado', async () => {
    cycles = [cycle(), cycle({ id: 'c2', title: 'Corrida de rua', active: false })];
    await open('macro');
    await view.get('.tp-row.other').trigger('click');
    api.patch.mockResolvedValue({ ...cycles[1]!, active: true });
    await press('Seguir o ciclo Corrida de rua');
    expect(api.patch.mock.calls.at(-1)).toEqual(['/training/macrocycles/c2', { active: true }]);
    expect(view.get('.macro').text()).toContain('ativo');
    expect(view.find('.follow').exists()).toBe(false);
  });
});

describe('página Exercícios', () => {
  it('procura, mostra a ficha e guarda um exercício novo', async () => {
    await open('catalog');
    await fill('.find input', 'supino');
    expect(page()).toContain('Supino reto');
    expect(page()).not.toContain('Cadeira');
    await view.get('.tp-row').trigger('click');
    await flushPromises();
    expect(sheet()).toContain('Supino reto');
    await press('Fechar');
    await press('+ Novo exercício');
    await fill('.bottom-sheet input', 'Rosca direta');
    api.post.mockResolvedValue(item('e9', 'Rosca direta'));
    await press('Guardar');
    expect(api.post.mock.calls.at(-1)).toEqual([
      '/training/exercises',
      expect.objectContaining({ name: 'Rosca direta' }),
    ]);
  });
});

describe('página Dor', () => {
  const log: PainLogItem = {
    id: 'd1',
    date: MONDAY,
    bodyArea: 'shoulder',
    exerciseId: null,
    exerciseName: 'Supino reto',
    severity: 'mild',
    sensation: 'tightness',
    actionTaken: 'continued_modified',
    notes: '',
  } as PainLogItem;

  it('aponta no boneco, registra e mostra o cuidado', async () => {
    await open('pain');
    const save = () => view.findAll('.lf-go').at(-1)!;
    expect(save().attributes('disabled')).toBeDefined();
    await press('Lombar');
    expect(view.findAll('.ball.is-on')).toHaveLength(1);
    await press('Joelho');
    expect(view.findAll('.ball.is-on')).toHaveLength(2);
    await press('Moderada');
    api.post.mockResolvedValue({
      log: { ...log, id: 'd2', bodyArea: 'knee', severity: 'moderate' },
      guidance: {
        headline: 'Pegue leve',
        recommendation: 'Troque o exercício hoje.',
        suggestedSubstitutes: ['Leg press'],
        disclaimer: 'Não substitui médico.',
      },
    });
    await press('Registrar');
    expect(api.post.mock.calls.at(-1)).toEqual([
      '/training/pain-logs',
      expect.objectContaining({ bodyArea: 'knee', severity: 'moderate', exerciseName: null }),
    ]);
    expect(sheet()).toContain('Pegue leve');
    expect(sheet()).toContain('Leg press');
    await press('Entendi');
    expect(page()).toContain('Joelho, moderada');
  });

  it('apaga um registro só depois de confirmar', async () => {
    pains = [log];
    await open('pain');
    expect(page()).toContain('1 registro em 14 dias');
    ask.mockResolvedValue(false);
    await press('Apagar o registro de Ombro de 28/12');
    expect(api.remove).not.toHaveBeenCalled();
    ask.mockResolvedValue(true);
    await press('Apagar o registro de Ombro de 28/12');
    expect(api.remove).toHaveBeenCalledWith('/training/pain-logs/d1');
  });
});
