import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  scopeBadge,
  scopeSummary,
  type JourneyScope,
} from '~/features/projects/composables/useJourneyScope';

const api = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() };
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({
    get: () => api.get(url),
    post: (b: unknown) => api.post(url, b),
    patch: (b: unknown) => api.patch(url, b),
    remove: () => api.remove(url),
  }),
}));

import RTMMatrix from '~/features/projects/components/sections/RTMMatrix.vue';
import { answerConfirm, useConfirmState } from '~/composables/ui/useConfirm';

const scope = (over: Partial<JourneyScope>): JourneyScope => ({
  status: 'planned',
  ownPackageIds: [],
  packageIds: [],
  packageNames: [],
  waveNumbers: [],
  taskCount: 0,
  doneCount: 0,
  ...over,
});

describe('scopeBadge', () => {
  it('onda futura é neutra; só a falta de pacote é vermelha', () => {
    expect(scopeBadge(scope({ status: 'planned', nextWave: 15 }))).toMatchObject({
      label: 'Planejado · Onda 15',
      color: 'blue-grey',
    });
    expect(scopeBadge(scope({ status: 'unscoped' })).color).toBe('error');
    expect(scopeBadge(undefined).label).toBe('Fora do escopo');
  });

  it('pendência no horizonte, execução e conclusão', () => {
    expect(scopeBadge(scope({ status: 'due', nextWave: 2 })).label).toBe('Detalhar · Onda 2');
    expect(scopeBadge(scope({ status: 'in_progress', taskCount: 8, doneCount: 3 })).label).toBe(
      'Em execução · 3/8',
    );
    expect(scopeBadge(scope({ status: 'done', taskCount: 4 })).color).toBe('success');
    expect(scopeBadge(scope({ status: 'unplanned' })).label).toBe('No escopo · sem onda');
  });

  it('scopeSummary conta por status', () => {
    const s = scopeSummary([scope({ status: 'due' }), scope({ status: 'due' }), undefined]);
    expect(s.due).toBe(2);
    expect(s.unscoped).toBe(1);
  });
});

describe('RTMMatrix (jornada × WBS × ondas)', () => {
  const matrix = {
    success: true,
    requirements: [
      {
        id: 'r1',
        description: 'Ditado de tons',
        kind: 'action',
        status: 'open',
        scope: scope({
          status: 'planned',
          nextWave: 9,
          packageIds: ['p1'],
          ownPackageIds: ['p1'],
          packageNames: ['Ditados'],
        }),
      },
      {
        id: 'r2',
        description: 'Simulado HSK 3',
        kind: 'action',
        status: 'open',
        scope: scope({ status: 'unscoped' }),
      },
    ],
    packages: [{ id: 'p1', name: 'Ditados', path: 'Fundamentos > Ditados', estimatedHours: 16 }],
    validation: { isValid: false, coverage: 50, unmappedRequirements: ['r2'], risks: [] },
  };

  beforeEach(() => {
    Object.values(api).forEach((fn) => fn.mockReset());
    api.get.mockResolvedValue({ data: matrix, error: null });
  });

  const mountMatrix = async () => {
    const w = mount(RTMMatrix, {
      props: { projectId: 'p1' },
      global: { stubs: { 'v-dialog': { template: '<div><slot /></div>' } } },
    });
    await flushPromises();
    return w;
  };

  it('mostra pacotes, andamento e a cobertura de escopo; sem botão que cria tarefas fora das ondas', async () => {
    const w = await mountMatrix();
    const text = w.text();
    expect(text).toContain('Escopo coberto pela WBS: 50%');
    expect(text).toContain('Ditados');
    expect(text).toContain('Planejado · Onda 9');
    expect(text).toContain('Fora do escopo');
    expect(text).toContain('Vincular pacote');
    expect(text).toContain('Criar pacotes p/ itens fora do escopo (1)');
    expect(text).not.toContain('Gerar Ações IA');
  });

  it('criar pacotes chama o endpoint e mostra o resultado', async () => {
    api.post.mockResolvedValue({
      data: { success: true, message: '1 pacote(s) criado(s)' },
      error: null,
    });
    const w = await mountMatrix();
    const creating = (w.vm as any).$.setupState.createMissingPackages();
    expect(api.post).not.toHaveBeenCalled();
    answerConfirm(true);
    await creating;
    await flushPromises();
    expect(api.post).toHaveBeenCalledWith('/projects/p1/requirements/create-missing-packages', {});
    expect(w.text()).toContain('1 pacote(s) criado(s)');
  });

  it('gerar de novo pede confirmação e substitui a jornada', async () => {
    api.post.mockResolvedValue({
      data: { success: true, count: 3, scopeMessage: '3 vinculados' },
      error: null,
    });
    const w = await mountMatrix();
    const generating = (w.vm as any).$.setupState.autoGenerateRequirements();
    expect(useConfirmState().question.value?.title).toBe('Gerar a jornada de novo?');
    answerConfirm(true);
    await generating;
    await flushPromises();
    expect(api.post).toHaveBeenCalledWith(
      '/projects/p1/requirements/auto-generate',
      expect.objectContaining({ replace: true }),
    );
  });

  it('vínculo manual salva os pacotes do item', async () => {
    api.patch.mockResolvedValue({ data: { success: true }, error: null });
    const w = await mountMatrix();
    const state = (w.vm as any).$.setupState;
    state.openPackagesDialog(matrix.requirements[1]);
    state.selectedPackageIds = ['p1'];
    await state.savePackages();
    expect(api.patch).toHaveBeenCalledWith('/projects/p1/requirements/r2/packages', {
      wbsNodeIds: ['p1'],
    });
  });
});
