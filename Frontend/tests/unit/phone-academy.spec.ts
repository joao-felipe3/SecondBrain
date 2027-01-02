// Academia no celular: o cartão da trilha, o índice das ferramentas e a página dos resumos.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import type { StudyModule, StudySummary, StudyTrack } from '~/features/academy/academy.types';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('vue-router', () => ({ useRouter: () => ({ beforeEach: () => () => undefined }) }));

const summaryOf = (depth: StudySummary['depth'], text: string): StudySummary => ({
  id: `s-${depth}`,
  depth,
  summary: text,
  analogy: '',
  keyPoints: [],
  checkQuestion: '',
  source: 'rule',
  generatedAt: text,
});

const moduleOf = (n: number, over: Partial<StudyModule> = {}): StudyModule => ({
  id: `mod-${n}`,
  order: n - 1,
  title: `Capítulo ${n}`,
  summary: '',
  kind: 'core',
  estimatedMinutes: 60,
  status: 'pending',
  objectives: [],
  resources: [],
  summaries: [],
  completedAt: null,
  ...over,
});

function trackOf(modules: StudyModule[]): StudyTrack {
  const completed = modules.filter((mod) => mod.status === 'completed').length;
  return {
    id: 'track-1',
    title: 'Filosofia moral',
    topic: 'Ética',
    goal: '',
    currentBackground: '',
    weeklyHours: 4,
    projectId: null,
    status: 'active',
    tutor: { name: 'Mentor da Academia', tone: 'socratic', complexity: 'intermediate' },
    privacy: {
      allowAi: true,
      shareBackground: true,
      shareStudyHistory: false,
      allowWebResearch: false,
      useMyNotes: false,
    },
    prerequisites: [],
    modules,
    deepResearch: null,
    roadmapSource: 'manual',
    lastPlannedAt: null,
    summary: {
      totalModules: modules.length,
      completedModules: completed,
      warmupCount: 0,
      needsWarmupCount: 0,
      totalEstimatedMinutes: modules.length * 60,
      remainingMinutes: (modules.length - completed) * 60,
      progressPercent: modules.length ? Math.round((completed / modules.length) * 100) : 0,
      resourcesCount: 1,
      summariesCount: 2,
    },
  };
}

/** o módulo 2 ficou para trás, pendente; o 3 é o que está em andamento */
const MODULES = [
  moduleOf(1, { status: 'completed', summaries: [summaryOf('deep', 'texto fundo do 1')] }),
  moduleOf(2),
  moduleOf(3, { status: 'in_progress', summaries: [summaryOf('practical', 'texto prático do 3')] }),
];

let hall: VueWrapper | null = null;
const stubs = {
  NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
  AcademyStudyMode: {
    template: '<div class="study">{{ initialModuleId }}</div>',
    props: ['initialModuleId'],
  },
};

async function open(tracks: StudyTrack[], queue: () => Promise<unknown> = async () => ({})) {
  api.get.mockImplementation(async (url: string) => {
    if (url === '/academy/tracks') return tracks;
    if (url.endsWith('/review/queue')) return queue();
    if (url.endsWith('/quizzes'))
      return [
        { id: 'q2', scorePercent: null },
        { id: 'q1', scorePercent: 87 },
      ];
    return [];
  });
  hall = mount(AcademyHall, { global: { stubs }, attachTo: document.body });
  await flushPromises();
  return hall;
}

const status = (tool: string) => hall!.get(`[data-tool="${tool}"] .tile-status`).text();
const inBody = (selector: string, text: string) =>
  [...document.body.querySelectorAll<HTMLElement>(selector)].find((el) =>
    el.textContent?.includes(text),
  )!;

beforeEach(() => {
  resetPhoneLayout();
  for (const fn of Object.values(api)) fn.mockReset();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  hall?.unmount();
  hall = null;
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

describe('Academia no celular', () => {
  it('o índice mostra a situação de cada ferramenta', async () => {
    await open([trackOf(MODULES)], async () => ({
      cards: [],
      stats: { total: 9, due: 4, newCount: 0, learning: 5, mature: 4 },
    }));

    expect(status('roadmap')).toBe('1 de 3 módulos');
    expect(status('research')).toBe('1 link');
    expect(status('summary')).toBe('2 explicações');
    expect(status('flashcards')).toBe('4 para hoje');
    expect(status('quiz')).toBe('Último: 87%');
    expect(hall!.get('.tile-count').text()).toBe('4');
    expect(hall!.find('[role="tab"]').exists()).toBe(false);
  });

  it('sem resposta do servidor, não diz que o baralho está vazio', async () => {
    await open([trackOf(MODULES)], () => Promise.reject(new Error('fora do ar')));
    expect(status('flashcards')).toBe('Revisão espaçada');
  });

  it('"Estudar" abre o módulo em andamento, e não o primeiro pendente', async () => {
    await open([trackOf(MODULES)]);
    expect(hall!.get('.trail-now').text()).toContain('Você está no módulo 3');

    await hall!.get('.trail-go').trigger('click');
    expect(hall!.get('.study').text()).toBe('mod-3');
  });

  it('Resumos abre no módulo de agora e, ao trocar, numa explicação que existe', async () => {
    await open([trackOf(MODULES)]);
    await hall!.get('[data-tool="summary"]').trigger('click');

    const leaf = hall!.get('.academy-leaf');
    expect(leaf.get('.summary-text').text()).toBe('texto prático do 3');
    // a barra de baixo some com qualquer `aria-modal` na tela (phone.css)
    expect(leaf.attributes('aria-modal')).toBeUndefined();

    await leaf.get('select').setValue('mod-1');
    expect(leaf.get('.summary-text').text()).toBe('texto fundo do 1');
    expect(leaf.get('.depths [aria-pressed="true"]').text()).toContain('Aprofundado');

    await leaf.get('[aria-label="Voltar à trilha"]').trigger('click');
    expect(hall!.find('.academy-leaf').exists()).toBe(false);
  });

  it('gera a explicação do módulo à vista, e o recado não passa para o módulo vizinho', async () => {
    await open([trackOf(MODULES)]);
    await hall!.get('[data-tool="summary"]').trigger('click');
    await hall!.get('[aria-label="Módulo anterior"]').trigger('click');
    expect(hall!.get('.summary-blank').text()).toContain('em branco');

    const written = { ...MODULES[1]!, summaries: [summaryOf('practical', 'novo texto do 2')] };
    api.post.mockResolvedValue({
      track: trackOf([MODULES[0]!, written, MODULES[2]!]),
      usedAi: false,
      fallbackReason: 'Resumo gerado no modo local.',
    });
    await hall!.get('.summary-go').trigger('click');
    await flushPromises();

    expect(api.post).toHaveBeenCalledWith('/academy/tracks/track-1/modules/mod-2/summary', {
      depth: 'practical',
    });
    expect(hall!.get('.summary-text').text()).toBe('novo texto do 2');
    expect(hall!.get('.summary-notice').text()).toBe('Resumo gerado no modo local.');

    await hall!.get('[aria-label="Próximo módulo"]').trigger('click');
    expect(hall!.find('.summary-notice').exists()).toBe(false);
  });

  it('"Ajustar trilha" guarda o que ficava no menu do tutor', async () => {
    await open([trackOf(MODULES)]);
    await hall!.get('[data-tool="adjust"]').trigger('click');
    expect(inBody('.bottom-sheet', 'Mentor da Academia')).toBeTruthy();
    expect(inBody('.bottom-sheet button', 'Replanejar o roteiro')).toBeTruthy();
    expect(inBody('.bottom-sheet button', 'Excluir trilha')).toBeTruthy();

    inBody('.bottom-sheet button', 'Meta, tutor').click();
    await flushPromises();
    expect(document.body.querySelector('.bottom-sheet')).toBeNull();
    expect(hall!.get('.academy-leaf').text()).toContain('Ajustes da trilha');
  });

  it('sem módulos, o cartão oferece montar o roteiro; sem trilhas, criar a primeira', async () => {
    await open([trackOf([])]);
    expect(hall!.get('.trail-card').text()).toContain('ainda está em branco');
    expect(hall!.findAll('.trail-go').map((button) => button.text())).toEqual([
      'Gerar roteiro',
      'Montar à mão',
    ]);
    hall!.unmount();

    await open([]);
    expect(hall!.text()).toContain('Criar primeira trilha');
  });
});
