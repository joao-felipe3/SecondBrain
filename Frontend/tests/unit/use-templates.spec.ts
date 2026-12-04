import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_TEMPLATE_NAME,
  resetTemplatesState,
  useTemplates,
  type TemplateFields,
} from '~/composables/useTemplates';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const fields: TemplateFields = {
  name: 'Aula de chinês',
  priority: 3,
  difficulty: 2,
  pomodorosPlanned: 2,
  projectId: 'p1',
  checklist: ['Revisar tons'],
};
const tpl = (id: string, name: string, kind: 'task' | 'habit' | 'project' = 'task') => ({
  _id: id,
  name,
  kind,
  fields,
});

beforeEach(() => {
  resetTemplatesState();
  window.localStorage.clear();
  Object.values(http).forEach((fn) => fn.mockReset());
  clearNotices();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useTemplates', () => {
  it('carrega os modelos do usuário e só os de tarefa entram em taskTemplates', async () => {
    window.localStorage.setItem('userId', 'ana');
    http.get.mockResolvedValue([tpl('1', 'A'), tpl('2', 'Hábito', 'habit')]);
    const { ensureLoaded, templates, taskTemplates } = useTemplates();
    await ensureLoaded();
    expect(http.get).toHaveBeenCalledWith('/templates/ana');
    expect(templates.value).toHaveLength(2);
    expect(taskTemplates.value.map((t) => t.name)).toEqual(['A']);
  });

  it('ensureLoaded busca uma vez só, mesmo chamado ao mesmo tempo, e tenta de novo se falhar', async () => {
    http.get.mockRejectedValueOnce(new Error('rede'));
    const api = useTemplates();
    await api.ensureLoaded();
    expect(api.templates.value).toEqual([]);

    http.get.mockResolvedValue([tpl('1', 'A')]);
    await Promise.all([api.ensureLoaded(), useTemplates().ensureLoaded()]);
    await api.ensureLoaded();
    expect(http.get).toHaveBeenCalledTimes(2); // a falha + uma busca
    expect(api.templates.value).toHaveLength(1);
  });

  it('resposta vazia (null) vira lista vazia', async () => {
    http.get.mockResolvedValue(null);
    const api = useTemplates();
    await api.ensureLoaded();
    expect(api.templates.value).toEqual([]);
  });

  it('save manda o nome aparado e os campos, e põe o modelo novo na lista', async () => {
    http.post.mockResolvedValue(tpl('9', 'Aula'));
    const api = useTemplates();
    expect(await api.save('  Aula  ', fields)).toBeNull();
    expect(http.post).toHaveBeenCalledWith('/templates/default-user', {
      name: 'Aula',
      kind: 'task',
      fields,
    });
    expect(api.templates.value.map((t) => t._id)).toEqual(['9']);
  });

  it('save recusa nome vazio ou longo sem chamar o servidor', async () => {
    const api = useTemplates();
    expect(await api.save('  ', fields)).toBe('Dê um nome ao modelo.');
    expect(await api.save('x'.repeat(MAX_TEMPLATE_NAME + 1), fields)).toBe('Use até 60 caracteres.');
    expect(http.post).not.toHaveBeenCalled();
  });

  it('save mostra a mensagem do servidor (nome repetido) ou a padrão', async () => {
    const api = useTemplates();
    http.post.mockRejectedValueOnce({ data: { message: 'Já existe um modelo com esse nome.' } });
    expect(await api.save('A', fields)).toBe('Já existe um modelo com esse nome.');
    http.post.mockRejectedValueOnce(new Error('rede'));
    expect(await api.save('A', fields)).toBe('Não foi possível salvar o modelo.');
    expect(api.templates.value).toEqual([]);
  });

  it('remove apaga no servidor e tira da lista; se falha, avisa e mantém', async () => {
    http.get.mockResolvedValue([tpl('1', 'A'), tpl('2', 'B')]);
    const api = useTemplates();
    await api.ensureLoaded();
    http.remove.mockResolvedValue({ deleted: true });
    expect(await api.remove('1')).toBeNull();
    expect(http.remove).toHaveBeenCalledWith('/templates/default-user/1');
    expect(api.templates.value.map((t) => t._id)).toEqual(['2']);

    http.remove.mockRejectedValue(new Error('x'));
    expect(await api.remove('2')).toBe('Não foi possível apagar o modelo.');
    expect(api.templates.value).toHaveLength(1);
    expect(useNotices().notices.value.map((n) => n.text)).toEqual(['Não foi possível apagar o modelo.']);
  });

  it('save de hábito manda o tipo habit; habitTemplates e usableTemplates separam os tipos', async () => {
    http.get.mockResolvedValue([
      tpl('1', 'Tarefa'),
      tpl('2', 'Hábito', 'habit'),
      tpl('3', 'Projeto', 'project'),
    ]);
    const api = useTemplates();
    await api.ensureLoaded();
    expect(api.habitTemplates.value.map((t) => t.name)).toEqual(['Hábito']);
    expect(api.usableTemplates.value.map((t) => t.name)).toEqual(['Tarefa', 'Hábito']);

    http.post.mockResolvedValue(tpl('9', 'Alongar', 'habit'));
    await api.save('Alongar', fields, 'habit');
    expect(http.post.mock.calls[0]![1]).toMatchObject({ name: 'Alongar', kind: 'habit' });
  });

  it('rename manda o nome aparado e atualiza na lista; recusa vazio e longo; mostra o erro do servidor', async () => {
    http.get.mockResolvedValue([tpl('1', 'A'), tpl('2', 'B')]);
    const api = useTemplates();
    await api.ensureLoaded();

    http.patch.mockResolvedValue({ ...tpl('1', 'Novo nome') });
    expect(await api.rename('1', '  Novo nome ')).toBeNull();
    expect(http.patch).toHaveBeenCalledWith('/templates/default-user/1', { name: 'Novo nome' });
    expect(api.templates.value.map((t) => t.name)).toEqual(['Novo nome', 'B']);

    expect(await api.rename('1', '  ')).toBe('Dê um nome ao modelo.');
    expect(await api.rename('1', 'x'.repeat(MAX_TEMPLATE_NAME + 1))).toBe('Use até 60 caracteres.');
    http.patch.mockRejectedValueOnce({ data: { message: 'Já existe um modelo com esse nome.' } });
    expect(await api.rename('1', 'B')).toBe('Já existe um modelo com esse nome.');
    expect(api.templates.value[0]!.name).toBe('Novo nome');
  });
});
