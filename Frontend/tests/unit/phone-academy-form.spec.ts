// "Nova trilha" e "Ajustes da trilha" no celular: as três partes do formulário.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import type { StudyTrack } from '~/features/academy/academy.types';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
const guards = vi.hoisted(() => [] as Array<() => unknown>);
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: ask }));
vi.mock('vue-router', () => ({
  useRouter: () => ({
    beforeResolve: (guard: () => unknown) => {
      guards.push(guard);
      return () => guards.splice(guards.indexOf(guard), 1);
    },
  }),
}));

const TRACK: StudyTrack = {
  id: 'track-1',
  title: 'Filosofia moral',
  topic: 'Ética',
  goal: 'Explicar o argumento',
  currentBackground: 'Li o prefácio',
  weeklyHours: 4,
  projectId: 'p1',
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
  modules: [],
  deepResearch: null,
  roadmapSource: 'manual',
  lastPlannedAt: null,
  summary: {
    totalModules: 0,
    completedModules: 0,
    warmupCount: 0,
    needsWarmupCount: 0,
    totalEstimatedMinutes: 0,
    remainingMinutes: 0,
    progressPercent: 0,
    resourcesCount: 0,
    summariesCount: 0,
  },
};

let hall: VueWrapper;
const form = () => hall.get('.academy-leaf');
const isOpen = () => hall.find('.track-form').exists();

/** o último botão com este texto ou rótulo: o da página ou o da folha que subiu por cima dela */
async function press(name: string) {
  const found = [...document.body.querySelectorAll('button')].filter(
    (el) => el.getAttribute('aria-label') === name || el.textContent?.trim() === name,
  );
  if (!found.length) throw new Error(`sem botão "${name}"`);
  found.at(-1)!.click();
  await flushPromises();
}
const submit = async () => {
  await hall.get('.track-form').trigger('submit');
  await flushPromises();
};
const labels = (selector: string) => hall.findAll(selector).map((el) => el.text());

async function openHall(tracks: StudyTrack[]) {
  api.get.mockImplementation(async (url: string) => {
    if (url === '/academy/tracks') return tracks;
    if (url === '/projects')
      return [
        { _id: 'p1', name: 'Clube de leitura' },
        { _id: 'p2', name: 'Portfólio' },
      ];
    return [];
  });
  hall = mount(AcademyHall, {
    global: {
      stubs: {
        NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
        AcademyStudyMode: true,
      },
    },
    attachTo: document.body,
  });
  await flushPromises();
}
async function openEdit() {
  await openHall([TRACK]);
  await hall.get('[data-tool="adjust"]').trigger('click');
  await press('Meta, tutor e privacidade');
}

beforeEach(() => {
  resetPhoneLayout();
  guards.length = 0;
  for (const fn of [...Object.values(api), ask]) fn.mockReset();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  hall.unmount();
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

describe('ajustes da trilha no celular', () => {
  it('salva de uma vez o que mudou nas três partes', async () => {
    await openEdit();
    // a barra de baixo some com qualquer `aria-modal` na tela (phone.css)
    expect(form().attributes('aria-modal')).toBeUndefined();

    await press('Aumentar');
    await press('Projeto: Clube de leitura. Trocar');
    await press('Portfólio');
    expect(hall.get('.project').text()).toContain('Portfólio');

    await press('Tutor');
    await hall.get('.tones .is-gentle').trigger('click');
    expect(hall.get('.sample').text()).toContain('Vamos com calma');
    await press('Avançado');

    await press('Privacidade');
    await hall.findAll('.shares input')[1]!.setValue(true);

    api.patch.mockResolvedValue({ ...TRACK, weeklyHours: 5 });
    await submit();
    expect(api.patch).toHaveBeenCalledWith('/academy/tracks/track-1', {
      title: 'Filosofia moral',
      topic: 'Ética',
      goal: 'Explicar o argumento',
      currentBackground: 'Li o prefácio',
      weeklyHours: 5,
      projectId: 'p2',
      tutor: { name: 'Mentor da Academia', tone: 'gentle', complexity: 'advanced' },
      privacy: {
        allowAi: true,
        shareBackground: true,
        shareStudyHistory: true,
        allowWebResearch: false,
        useMyNotes: false,
      },
    });
    expect(isOpen()).toBe(false);
  });

  it('trocar o projeto de uma trilha ligada às tarefas avisa que elas se soltam', async () => {
    const modules = [{ id: 'm1', title: 'Livro I', link: { taskId: 't1', packageId: null } }];
    await openHall([{ ...TRACK, modules } as unknown as StudyTrack]);
    await hall.get('[data-tool="adjust"]').trigger('click');
    await press('Meta, tutor e privacidade');
    const warning = 'deixam de acompanhar as tarefas';
    expect(form().text()).not.toContain(warning);
    await press('Projeto: Clube de leitura. Trocar');
    await press('Portfólio');
    expect(form().text()).toContain(warning);
  });

  it('mostra o que pode ir para a IA, e nada com ela desligada', async () => {
    await openEdit();
    await press('Privacidade');
    expect(labels('.goes li:not(.is-kept)')).toContain('Sua base');
    expect(labels('.goes .is-kept')).toEqual(['Histórico (não vai)', 'Notas (não vai)']);

    await hall.get('.ai input').setValue(false);
    expect(hall.get('.goes h3').text()).toBe('A IA não recebe nada');
    expect(hall.findAll('.goes li:not(.is-kept)')).toHaveLength(0);
    expect(hall.findAll('.shares input:disabled')).toHaveLength(4);
  });

  it('sem mudança, voltar e salvar só fecham; com mudança, voltar pergunta', async () => {
    await openEdit();
    await submit();
    expect(api.patch).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);

    await hall.get('[data-tool="adjust"]').trigger('click');
    await press('Meta, tutor e privacidade');
    await press('Aumentar');
    ask.mockResolvedValueOnce(false);
    await press('Voltar');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);

    ask.mockResolvedValueOnce(true);
    await press('Voltar');
    expect(isOpen()).toBe(false);
  });

  it('trocar de sala com algo mudado também pergunta', async () => {
    await openEdit();
    const leaveRoom = () => guards[0]!();
    expect(await leaveRoom()).toBe(true);
    await press('Aumentar');
    ask.mockResolvedValueOnce(false);
    expect(await leaveRoom()).toBe(false);
  });

  it('se não salvar, o aviso aparece na página e o texto fica', async () => {
    await openEdit();
    await hall.get('.track-form input').setValue('Outro nome');
    api.patch.mockRejectedValue(new Error('[PATCH] "http://casa/api": <no response>'));
    await submit();
    expect(labels('[role="alert"]')).toEqual(['Não foi possível salvar a trilha.']);
    expect(hall.get<HTMLInputElement>('.track-form input').element.value).toBe('Outro nome');
  });
});

describe('trilha nova no celular', () => {
  it('só cria com nome e tema, e respeita a chave do roteiro', async () => {
    await openHall([]);
    await press('Criar primeira trilha');
    const go = () => hall.get<HTMLButtonElement>('.leaf-foot .lf-go').element;
    expect(go().disabled).toBe(true);

    await press('Tutor');
    expect(hall.get('.leaf-foot').text()).toContain('Falta o nome ou o tema');
    await press('Trilha');

    const [title, topic] = hall.findAll('.track-form input');
    await title!.setValue('  Filosofia grega ');
    await topic!.setValue('Platão');
    expect(go().disabled).toBe(false);

    await hall.get('.lf-switch input').setValue(false);
    api.post.mockResolvedValue({ ...TRACK, id: 'track-2', title: 'Filosofia grega' });
    await submit();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith(
      '/academy/tracks',
      expect.objectContaining({ title: 'Filosofia grega', topic: 'Platão', projectId: null }),
    );
    expect(isOpen()).toBe(false);
  });
});
