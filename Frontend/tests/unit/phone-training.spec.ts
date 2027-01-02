import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import TrainingGroundView from '~/features/training/components/TrainingGroundView.vue';
import { ACTIVE_WORKOUT_DRAFT_KEY } from '~/features/training/trainingSession.utils';
import type {
  ActiveWorkoutDraft,
  MicrocycleSession,
  MicrocycleWeek,
} from '~/features/training/training.types';
import { CATALOG, OTHER, TODAY, session, suggestion, week } from './training-fixtures';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: ask }));

let view: VueWrapper;
let currentWeek: MicrocycleWeek;
const draft = () =>
  JSON.parse(localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY) ?? 'null') as ActiveWorkoutDraft | null;
const setsOf = (exercise: number) => draft()!.exercises[exercise]!.sets;

/** o último botão com este texto ou rótulo: o da página ou o da folha que subiu por cima dela */
async function press(name: string) {
  const found = [...document.body.querySelectorAll('button')].filter(
    (el) =>
      el.getAttribute('aria-label') === name || el.textContent?.replace(/\s+/g, ' ').trim() === name,
  );
  if (!found.length) throw new Error(`sem botão "${name}"`);
  found.at(-1)!.click();
  await flushPromises();
}
const card = () => view.get('.trail-card').text().replace(/\s+/g, ' ');
const page = () => view.get('.academy-leaf').text().replace(/\s+/g, ' ');

async function openGround(sessions: MicrocycleSession[]) {
  currentWeek = week(sessions);
  view = mount(TrainingGroundView, {
    attachTo: document.body,
    global: { stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } } },
  });
  await flushPromises();
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetPhoneLayout();
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  api.get.mockImplementation(async (url: string) => {
    if (url === '/training/exercises') return CATALOG;
    if (url.startsWith('/training/microcycles')) return currentWeek;
    if (url.startsWith('/training/day-impact')) throw new Error('fora do ar');
    if (url.startsWith('/training/analytics')) throw new Error('fora do ar');
    return [];
  });
  api.post.mockImplementation(async (url: string, body: unknown) =>
    url === '/training/progression/preview' ? { suggestions: [suggestion()] } : body,
  );
});
afterEach(() => {
  view?.unmount();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

describe('Campo de Treino no celular', () => {
  it('mostra o treino de hoje, troca de dia nos escudos e abre as ferramentas', async () => {
    await openGround([
      session(),
      session({ id: 's2', date: OTHER, title: 'Corrida leve', kind: 'cardio', status: 'done' }),
    ]);
    expect(view.find('.kitchen-tabs').exists()).toBe(false);
    expect(card()).toContain('Hoje às 18h30 Força: pernas2 exercícios · 60 min · dia pesado');
    expect(card()).toContain('1/2');
    expect(card()).toContain('Agachamento livre2 × 8');

    const other = view.findAll('.rack-day').find((day) => day.classes('is-done'))!;
    await other.trigger('click');
    expect(card()).toContain('treino feito Corrida leve');
    expect(card()).not.toContain('Treinar');

    await view.get("[data-tool='catalog']").trigger('click');
    await flushPromises();
    expect(page()).toContain('Supino reto');
    await press('Voltar ao Campo de Treino');
    expect(view.find('.academy-leaf').exists()).toBe(false);
  });

  it('com a semana em branco, oferece montar a semana', async () => {
    await openGround([]);
    expect(card()).toContain('Nenhum treino marcado');
    await press('Montar a semana');
    expect(page()).toContain('Segunda · descanso');
    expect(page()).toContain('+ Novo treino');
  });

  it('faz o treino: sugestão, carga, descanso, pergunta e fim', async () => {
    await openGround([session()]);
    await press('Treinar');
    expect(page()).toContain('Agachamento livreQuadríceps · da última vez, 60 kg × 8');
    expect(setsOf(0).map((set) => set.weightKg)).toEqual([60, 60]);
    // a evolução não carregou, e isso não é assunto do treino
    expect(page()).not.toContain('Não foi possível');

    await press('62,5 kg');
    expect(setsOf(0).map((set) => set.weightKg)).toEqual([62.5, 62.5]);
    // a carga nova segue para as séries que faltam; as repetições, não
    await view.findAll('.stepper')[0]!.findAll('button')[1]!.trigger('click');
    await view.findAll('.stepper')[1]!.findAll('button')[0]!.trigger('click');
    expect(setsOf(0).map((set) => [set.weightKg, set.reps])).toEqual([
      [65, 7],
      [65, 8],
    ]);

    await press('Concluir série');
    expect(page()).toContain('Descanso de 1min30');
    expect(page()).toContain('Quantas ainda faria na série 1?');
    await press('3');
    expect(setsOf(0)[0]).toMatchObject({ completed: true, rir: 3 });
    expect(page()).toContain('sobraram 3');

    await press('Pular');
    expect(page()).toContain('Série 2 de 2');
    await press('Concluir série');
    // o exercício acabou: o seguinte abre quando o descanso termina
    await press('Pular');
    expect(page()).toContain('Prancha');
    expect(page()).toContain('meta: 40 s');

    await press('Concluir série');
    expect(page()).toContain('Treino completo');
    expect(page()).not.toContain('Quantas ainda faria');
    expect(page()).not.toContain('Descanso de');
    await press('Encerrar treino');
    expect(document.body.textContent).toContain('Todas as 3 séries feitas');
    await press('Guardar treino');
    expect(api.post).toHaveBeenCalledWith(
      '/training/workouts',
      expect.objectContaining({ microcycleSessionId: 's1', date: TODAY, title: 'Força: pernas' }),
    );
    expect(draft()).toBeNull();
    expect(view.find('.academy-leaf').exists()).toBe(false);
    expect(view.get('.training-note').text()).toContain('registrada');
  });

  it('digita a carga com vírgula e ignora o que não é número', async () => {
    await openGround([session()]);
    await press('Treinar');
    const field = view.get<HTMLInputElement>('.stepper input');
    await field.setValue('47,5');
    await field.trigger('change');
    expect(setsOf(0)[0]!.weightKg).toBe(47.5);
    field.element.value = 'muito';
    await field.trigger('change');
    expect(setsOf(0)[0]!.weightKg).toBe(47.5);
    expect(field.element.value).toBe('47,5');
  });

  it('corrige uma série feita, e desfaz', async () => {
    await openGround([session()]);
    await press('Treinar');
    await press('Concluir série');
    await press('Pular');
    await view.get('.set.is-done').trigger('click');
    expect(page()).toContain('Pronto');
    await press('Desfazer');
    expect(setsOf(0)[0]!.completed).toBe(false);
    expect(page()).toContain('Série 1 de 2');
  });

  it('troca o exercício, anota a dor e mexe nas séries', async () => {
    await openGround([session()]);
    await press('Treinar');
    await press('Mais opções');
    await press('+ Série');
    expect(setsOf(0)).toHaveLength(3);

    await press('Senti dor');
    await press('Joelho');
    api.post.mockResolvedValueOnce({
      log: { id: 'p1', date: TODAY },
      guidance: {
        level: 'stop_or_swap',
        headline: 'Considere trocar',
        recommendation: 'Pare por hoje.',
        disclaimer: 'Não é diagnóstico.',
        suggestedSubstitutes: ['Leg press'],
      },
    });
    await press('Registrar');
    expect(api.post).toHaveBeenLastCalledWith(
      '/training/pain-logs',
      expect.objectContaining({ bodyArea: 'knee', exerciseName: 'Agachamento livre' }),
    );
    expect(document.body.textContent).toContain('Não é diagnóstico.');
    await press('Trocar por Leg press');
    expect(draft()!.exercises[0]).toMatchObject({
      name: 'Leg press',
      substitutedFrom: 'Agachamento livre',
    });

    await press('Mais opções');
    await press('Tirar do treino');
    expect(ask).not.toHaveBeenCalled();
    expect(draft()!.exercises.map((ex) => ex.name)).toEqual(['Prancha']);
  });

  it('no treino livre, a pessoa escolhe o primeiro exercício', async () => {
    await openGround([]);
    await press('Treino livre');
    expect(draft()!.exercises).toEqual([]);
    await press('Escolher exercício');
    [...document.body.querySelectorAll<HTMLElement>('.pick-list button')]
      .find((el) => el.textContent?.includes('Supino'))!
      .click();
    await flushPromises();
    expect(draft()!.exercises[0]!.name).toBe('Supino reto');
    expect(page()).toContain('Supino reto');
  });

  it('guarda o treino ao sair, e só descarta depois de confirmar', async () => {
    await openGround([session()]);
    await press('Treinar');
    await press('Concluir série');
    await press('Voltar ao Campo de Treino');
    expect(card()).toContain('Treino em andamento Força: pernas1 de 3 séries feitas');

    await press('Continuar');
    await press('Encerrar');
    ask.mockResolvedValueOnce(false);
    await press('Descartar');
    expect(draft()).not.toBeNull();
    ask.mockResolvedValueOnce(true);
    await press('Descartar');
    expect(draft()).toBeNull();
    expect(card()).toContain('Treinar');
  });

  it('recarregada a página, busca de novo a última marca do treino aberto', async () => {
    await openGround([session()]);
    await press('Treinar');
    view.unmount();
    await openGround([session()]);
    await press('Continuar');
    expect(page()).toContain('da última vez, 60 kg × 8');
  });

  it('o descanso segue a hora, mesmo com o celular bloqueado', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    await openGround([session()]);
    await press('Treinar');
    await press('Concluir série');
    // bloqueado, o aparelho para os intervalos, e só a hora anda
    vi.setSystemTime(Date.now() + 60_000);
    vi.advanceTimersByTime(1000);
    await flushPromises();
    expect(view.get('.rest-time').text()).toBe('0:29');
  });
});
