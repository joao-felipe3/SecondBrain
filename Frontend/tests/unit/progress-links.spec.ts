import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TaskLinksPanel from '~/features/progress/components/TaskLinksPanel.vue';
import ProgressSourcesSection from '~/features/settings/components/ProgressSourcesSection.vue';
import { estimateOf, planText } from '~/features/progress/utils/taskLinks';
import { DEFAULT_SETTINGS } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), remove: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => http.get(path),
    post: (body?: unknown) => http.post(path, body),
    remove: () => http.remove(path),
    patch: (body: unknown) => http.patch(path, body),
  }),
}));

const ok = (data: unknown) => Promise.resolve({ data, error: null });
const fail = (message: string, status = 400) =>
  Promise.resolve({ data: null, error: { message, status } });
const folder = { id: 'l1', kind: 'folder', value: 'C:\\App', branch: '', label: null };
const repo = {
  kind: 'repo',
  value: 'dono/app',
  branch: '',
  label: null,
  reason: 'Repositório do projeto',
};

const open = async (taskId = 't1') => {
  const wrapper = mount(TaskLinksPanel, { props: { taskId } });
  await flushPromises();
  return wrapper;
};
const button = (wrapper: Awaited<ReturnType<typeof open>>, text: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(text))!;

beforeEach(() => {
  for (const mock of Object.values(http)) mock.mockReset();
  http.get.mockImplementation(() => ok({ links: [folder], suggestions: [repo] }));
});

describe('TaskLinksPanel', () => {
  it('a sugestão só vira vínculo com um toque', async () => {
    const wrapper = await open();
    expect(wrapper.find('[aria-label="Vínculos da tarefa"]').text()).not.toContain('dono/app');
    expect(http.post).not.toHaveBeenCalled();
    http.post.mockImplementation(() => ok({ ...repo, id: 'l2' }));
    http.get.mockImplementation(() => ok({ links: [folder, { ...repo, id: 'l2' }], suggestions: [] }));
    await button(wrapper, 'Vincular').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/progress/tasks/t1/links', {
      kind: 'repo',
      value: 'dono/app',
    });
    expect(wrapper.find('[aria-label="Vínculos da tarefa"]').text()).toContain('dono/app');
    expect(wrapper.find('[aria-label="Vínculos sugeridos"]').exists()).toBe(false);
  });

  it('o bloco da rotina mostra o horário planejado, vindo do servidor depois de vincular', async () => {
    const event = { id: 'l3', kind: 'event', value: 'b1', branch: '', label: 'Estudo' };
    const wrapper = await open();
    http.get.mockImplementation((path: string) =>
      path.startsWith('/routine/')
        ? ok([{ id: 'b1', name: 'Estudo' }])
        : ok({ links: [folder], suggestions: [] }),
    );
    await wrapper.find('select').setValue('event');
    await flushPromises();
    await wrapper.find('[aria-label="Bloco da rotina"]').setValue('b1');
    const at = (hour: number) => new Date(new Date().setHours(hour, 0, 0, 0)).toISOString();
    const plan = { linkId: 'l3', startsAt: at(19), endsAt: at(21), done: false };
    http.post.mockImplementation(() => ok(event));
    http.get.mockImplementation(() => ok({ links: [folder, event], suggestions: [], plans: [plan] }));
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Planejado: hoje, 19:00 às 21:00');
    expect(planText({ ...plan, done: true })).toBe('Feito: hoje, 19:00 às 21:00');
  });

  it('mostra o estimado separado do confirmado, só quando algo espera resposta', () => {
    const progress = { plannedMinutes: 100, confirmedMinutes: 50, waitingMinutes: 25, waitingSteps: 1 };
    const found = estimateOf(progress)!;
    expect([found.confirmed, found.estimated]).toEqual([50, 75]);
    expect(found.text).toContain('Confirmado: 50 min de 1 h 40 min (50%). Estimado: 75%');
    expect(found.text).toContain('25 min e 1 passo');
    expect(estimateOf({ ...progress, waitingMinutes: 0, waitingSteps: 0 })).toBeNull();
    expect(estimateOf(undefined)).toBeNull();
  });

  it('liga a regra de uma fonte; no erro, a caixa volta; e uma fonte calada pode voltar', async () => {
    const guardian = { source: 'guardian', name: 'Guardião', automatic: false, muted: true };
    http.get.mockImplementation(() => ok({ links: [folder], suggestions: [], sources: [guardian] }));
    const wrapper = await open();
    const box = wrapper.find<HTMLInputElement>('input[type="checkbox"]');
    http.patch.mockImplementation(() => fail('x', 500));
    await box.setValue(true);
    await flushPromises();
    expect(box.element.checked).toBe(false);
    expect(wrapper.text()).toContain('Não foi possível mudar a regra.');
    http.patch.mockImplementation(() => ok({ automatic: true }));
    await box.setValue(true);
    await flushPromises();
    expect(box.element.checked).toBe(true);
    expect(http.patch).toHaveBeenLastCalledWith('/progress/tasks/t1/sources/guardian', {
      automatic: true,
    });
    http.post.mockImplementation(() => ok({ resumed: true }));
    await button(wrapper, 'Voltar a sugerir').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/progress/tasks/t1/sources/guardian/resume', {});
  });

  it('com um repositório vinculado, mostra o código da tarefa para citar no commit', async () => {
    const wrapper = await open();
    expect(wrapper.find('code').exists()).toBe(false);
    http.get.mockImplementation(() => ok({ links: [{ ...repo, id: 'l2' }], suggestions: [] }));
    await wrapper.setProps({ taskId: 't2' });
    await flushPromises();
    expect(wrapper.find('code').text()).toBe('t2');
  });

  it('valor recusado mostra o motivo e mantém o que foi digitado', async () => {
    const wrapper = await open();
    http.post.mockImplementation(() => fail('Informe um site, como exemplo.com.'));
    await wrapper.find('select').setValue('site');
    await wrapper.find('input').setValue('nada');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[role="status"]').text()).toContain('exemplo.com');
    expect((wrapper.find('input').element as HTMLInputElement).value).toBe('nada');
  });

  it('remove, inclusive o que outra aba já tinha removido', async () => {
    const wrapper = await open();
    http.remove.mockImplementation(() => fail('Vínculo não encontrado.', 404));
    await button(wrapper, 'Remover').trigger('click');
    await flushPromises();
    expect(http.remove).toHaveBeenCalledWith('/progress/links/l1');
    expect(wrapper.find('[aria-label="Vínculos da tarefa"]').exists()).toBe(false);
  });

  it('a IA só é chamada a pedido, e sem ela a tela explica', async () => {
    const wrapper = await open();
    http.post.mockImplementation(() => ok({ available: false, reason: 'credits' }));
    await button(wrapper, 'IA').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith('/progress/tasks/t1/links/suggest', undefined);
    expect(wrapper.find('[role="status"]').text()).toContain('sem créditos');
  });

  it('a resposta atrasada da tarefa anterior não aparece na nova', async () => {
    let release!: (value: unknown) => void;
    http.get.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    const wrapper = await open();
    http.get.mockImplementation(() => ok({ links: [], suggestions: [] }));
    await wrapper.setProps({ taskId: 't2' });
    await flushPromises();
    release({ data: { links: [folder], suggestions: [] }, error: null });
    await flushPromises();
    expect(wrapper.text()).not.toContain('C:\\App');
  });
});

describe('ProgressSourcesSection', () => {
  const show = async (ready: boolean) => {
    http.get.mockImplementation(() =>
      ok([{ id: 'github', name: 'GitHub', collects: 'Mensagem dos commits', ready }]),
    );
    const wrapper = mount(ProgressSourcesSection, {
      props: { accent: '#fff', active: true, sources: DEFAULT_SETTINGS.progressSources },
      global: {
        stubs: {
          VCheckbox: {
            props: ['modelValue', 'label', 'hint'],
            emits: ['update:modelValue'],
            template:
              '<label>{{ label }} {{ hint }}<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)"></label>',
          },
        },
      },
    });
    await flushPromises();
    return wrapper;
  };

  it('some enquanto nenhuma fonte funciona', async () => {
    expect((await show(false)).find('.progress-sources').exists()).toBe(false);
  });

  it('nasce desligada, diz o que lê e liga só a fonte tocada', async () => {
    const wrapper = await show(true);
    expect(wrapper.text()).toContain('Mensagem dos commits');
    const input = wrapper.find('input');
    expect((input.element as HTMLInputElement).checked).toBe(false);
    await input.setValue(true);
    expect(wrapper.emitted('update:sources')![0]).toEqual([
      { ...DEFAULT_SETTINGS.progressSources, github: true },
    ]);
  });
});
