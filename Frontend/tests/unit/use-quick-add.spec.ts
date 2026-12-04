import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { AI_NOTES, needsAi, useQuickAdd } from '~/composables/useQuickAdd';
import { parseQuickAdd } from '~/composables/utils/quickAddParser';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const TODAY = '2026-12-03'; // quinta-feira
const PROJECTS = [
  { _id: 'p1', name: 'Chinês HSK 4' },
  { _id: 'p2', name: 'Inglês' },
];
let createTask: ReturnType<typeof vi.fn>;
const notices = () => useNotices().notices.value.map((n) => n.text);

const setup = (defaultProject: string | null = null) => {
  const api = useQuickAdd({
    getProjects: () => PROJECTS,
    getDefaultProjectId: () => defaultProject,
    today: () => TODAY,
  });
  return api;
};
const aiAnswer = (over: Record<string, unknown> = {}) => ({
  available: true,
  draft: {
    name: 'Ligar para o banco',
    deadline: '2026-12-10',
    priority: 3,
    difficulty: 2,
    pomodorosPlanned: 2,
    project: 'p2',
    checklist: ['Separar documentos'],
  },
  confidence: 'high',
  reasons: ['Semana que vem é dia 10'],
  ...over,
});

beforeEach(() => {
  setActivePinia(createPinia());
  createTask = vi.fn().mockResolvedValue({ _id: 'new' });
  useTaskStore().createTask = createTask as any;
  http.post.mockReset();
  clearNotices();
  window.localStorage.clear();
});

describe('needsAi', () => {
  const hit = (text: string) => needsAi(text, parseQuickAdd(text, TODAY, PROJECTS));

  it('chama a IA para o que as regras não entendem', () => {
    for (const text of [
      'reunião semana que vem',
      'estudar na próxima semana',
      'ler no fim de semana',
      'entregar no mês que vem',
      'academia toda segunda',
      'meditar todo dia',
      'estudar todos os dias',
      'treinar todas as quartas',
      'revisar depois da prova',
      'terminar antes do jantar',
      'entregar até o dia 20',
      'pagar até o fim do mês',
      'estudar #xyz amanhã',
    ]) {
      expect(hit(text), text).toBe(true);
    }
  });

  it('frases comuns que as regras resolvem não gastam a IA', () => {
    for (const text of [
      'comprar pão',
      'ligar amanhã',
      'estudar !alta #ingles 2p',
      'organizar todo o material',
      'ler o capítulo',
      'fiz até agora', // "até" sem dia ou fim
    ]) {
      expect(hit(text), text).toBe(false);
    }
  });

  it('frase longa em que as regras não reconheceram nada vai para a IA; curta, não', () => {
    expect(hit('preparar a apresentação do projeto final')).toBe(true);
    expect(hit('preparar a apresentação')).toBe(false);
    expect(hit('preparar a apresentação do projeto amanhã')).toBe(false); // reconheceu a data
  });
});

describe('useQuickAdd: só regras', () => {
  it('a prévia acompanha o que se digita', () => {
    const { text, parsed, canSubmit } = setup();
    expect(canSubmit.value).toBe(false);
    text.value = 'ligar amanhã !alta';
    expect(parsed.value.name).toBe('ligar');
    expect(parsed.value.deadline).toBe('2026-12-04');
    expect(canSubmit.value).toBe(true);
  });

  it('Enter cria direto com as regras e os padrões, sem chamar a IA, e limpa o campo', async () => {
    const api = setup();
    api.text.value = 'comprar pão';
    await api.submit();
    expect(http.post).not.toHaveBeenCalled();
    expect(createTask).toHaveBeenCalledWith({
      name: 'comprar pão',
      deadline: dayToDeadline(TODAY),
      priority: 2,
      pomodorosPlanned: 1,
      difficult: 1,
      experience: 20,
      prize: 50,
      isConcluded: false,
      late: false,
    });
    expect(notices()).toEqual(['Tarefa criada: comprar pão']);
    expect(api.text.value).toBe('');
    expect(api.phase.value).toBe('idle');
  });

  it('usa o que a frase disse e o projeto do filtro quando ela não cita um', async () => {
    const api = setup('p1');
    api.text.value = 'estudar amanhã !urgente 3p';
    await api.submit();
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      name: 'estudar',
      deadline: dayToDeadline('2026-12-04'),
      priority: 4,
      pomodorosPlanned: 3,
      project: 'p1',
    });
    const other = setup('p1');
    other.text.value = 'estudar #ingles';
    await other.submit();
    expect(createTask.mock.calls[1]![0].project).toBe('p2');
  });

  it('não faz nada com o campo vazio ou só com marcadores', async () => {
    const api = setup();
    await api.submit();
    api.text.value = '  !alta  ';
    await api.submit();
    expect(createTask).not.toHaveBeenCalled();
  });

  it('se criar falha, avisa e mantém o texto para tentar de novo', async () => {
    createTask.mockResolvedValue(null);
    const api = setup();
    api.text.value = 'comprar pão';
    await api.submit();
    expect(notices()).toEqual(['Não foi possível criar a tarefa.']);
    expect(api.text.value).toBe('comprar pão');
    expect(api.error.value).toBe('Não foi possível criar a tarefa. Tente de novo.');
    expect(api.phase.value).toBe('idle');
  });
});

describe('useQuickAdd: com IA', () => {
  it('frase que as regras não entendem pede a IA e mostra um rascunho, sem criar nada', async () => {
    http.post.mockResolvedValue(aiAnswer());
    window.localStorage.setItem('userId', 'ana');
    const api = setup();
    api.text.value = 'ligar para o banco semana que vem';
    await api.submit();

    const [url, body] = http.post.mock.calls[0]!;
    expect(url).toBe('/tasks/quick-add/parse');
    expect(body).toEqual({
      text: 'ligar para o banco semana que vem',
      today: TODAY,
      projects: [
        { id: 'p1', name: 'Chinês HSK 4' },
        { id: 'p2', name: 'Inglês' },
      ],
      userId: 'ana',
    });
    expect(createTask).not.toHaveBeenCalled();
    expect(api.phase.value).toBe('draft');
    expect(api.draft.value).toMatchObject({
      name: 'Ligar para o banco',
      deadline: '2026-12-10',
      priority: 3,
      pomodoros: 2,
      projectId: 'p2',
      difficulty: 2,
      checklist: ['Separar documentos'],
      confidence: 'high',
      reasons: ['Semana que vem é dia 10'],
      aiNote: '',
    });
    expect(api.draft.value!.aiFields.sort()).toEqual(
      ['checklist', 'deadline', 'difficulty', 'name', 'pomodoros', 'priority', 'project'].sort(),
    );
  });

  it('o que a pessoa escreveu de forma explícita vale mais que a IA', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'ligar para o banco semana que vem !baixa 4p amanhã';
    await api.submit();
    expect(api.draft.value).toMatchObject({ deadline: '2026-12-04', priority: 1, pomodoros: 4 });
    expect(api.draft.value!.aiFields).not.toContain('deadline');
    expect(api.draft.value!.aiFields).not.toContain('priority');
  });

  it('ignora projeto que a IA inventou e usa o do filtro', async () => {
    http.post.mockResolvedValue(aiAnswer({ draft: { ...aiAnswer().draft, project: 'p99' } }));
    const api = setup('p1');
    api.text.value = 'ligar para o banco semana que vem';
    await api.submit();
    expect(api.draft.value!.projectId).toBe('p1');
  });

  it('o botão da IA (forceAi) pede a IA mesmo para uma frase simples', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'comprar pão';
    await api.submit(true);
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(api.phase.value).toBe('draft');
  });

  it.each([
    [{ available: false, reason: 'daily-limit' }, AI_NOTES['daily-limit']],
    [{ available: false, reason: 'credits' }, AI_NOTES.credits],
    [{ available: false, reason: 'rate-limit' }, AI_NOTES['rate-limit']],
    [{ available: false, reason: 'ai-error' }, AI_NOTES['ai-error']],
    [{ available: true }, AI_NOTES['ai-error']], // resposta sem rascunho
  ])('sem IA (%j), o rascunho vem das regras com o aviso certo', async (answer, note) => {
    http.post.mockResolvedValue(answer);
    const api = setup('p1');
    api.text.value = 'ligar para o banco semana que vem !alta';
    await api.submit();
    expect(api.phase.value).toBe('draft');
    expect(api.draft.value).toMatchObject({
      name: 'ligar para o banco semana que vem',
      deadline: TODAY,
      priority: 3,
      projectId: 'p1',
      aiFields: [],
      aiNote: note,
    });
  });

  it('com a rede fora do ar, segue com as regras', async () => {
    http.post.mockRejectedValue(new Error('rede'));
    const api = setup();
    api.text.value = 'ligar semana que vem';
    await api.submit();
    expect(api.draft.value!.aiNote).toBe(AI_NOTES['ai-error']);
  });

  it('mostra "pensando" enquanto espera a IA', async () => {
    let release!: (v: unknown) => void;
    http.post.mockReturnValue(new Promise((r) => (release = r)));
    const api = setup();
    api.text.value = 'ligar semana que vem';
    const pending = api.submit();
    expect(api.phase.value).toBe('thinking');
    expect(api.canSubmit.value).toBe(false);
    release(aiAnswer());
    await pending;
    expect(api.phase.value).toBe('draft');
  });

  it('confirmar cria a tarefa com o rascunho (editado), inclusive o checklist da IA', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'ligar para o banco semana que vem';
    await api.submit();
    api.draft.value!.name = 'Ligar para o gerente';
    api.draft.value!.pomodoros = 99; // fora da faixa: o servidor recebe 12

    expect(await api.confirm()).toBe(true);
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      name: 'Ligar para o gerente',
      deadline: dayToDeadline('2026-12-10'),
      priority: 3,
      pomodorosPlanned: 12,
      difficult: 2,
      project: 'p2',
      checklist: ['Separar documentos'],
    });
    expect(api.text.value).toBe('');
    expect(api.draft.value).toBeNull();
    expect(api.phase.value).toBe('idle');
  });

  it('prioridade, dificuldade e pomodoros editados fora da faixa chegam ao servidor dentro dela', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'ligar para o banco semana que vem';
    await api.submit();
    Object.assign(api.draft.value!, { priority: 9, difficulty: 0, pomodoros: 0 });
    await api.confirm();
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      priority: 4,
      difficult: 1,
      pomodorosPlanned: 1,
    });
  });

  it('confirmar com o nome apagado recusa, e falha ao criar mantém o rascunho', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'ligar para o banco semana que vem';
    await api.submit();
    api.draft.value!.name = '   ';
    expect(await api.confirm()).toBe(false);
    expect(api.error.value).toBe('Dê um nome à tarefa.');
    expect(createTask).not.toHaveBeenCalled();

    api.draft.value!.name = 'Ligar';
    createTask.mockResolvedValue(null);
    expect(await api.confirm()).toBe(false);
    expect(api.phase.value).toBe('draft');
    expect(api.draft.value).not.toBeNull();
  });

  it('cancelar descarta o rascunho e mantém o texto', async () => {
    http.post.mockResolvedValue(aiAnswer());
    const api = setup();
    api.text.value = 'ligar semana que vem';
    await api.submit();
    api.cancelDraft();
    expect(api.draft.value).toBeNull();
    expect(api.phase.value).toBe('idle');
    expect(api.text.value).toBe('ligar semana que vem');
  });
});

describe('useQuickAdd: modelos', () => {
  const template = {
    name: 'Aula de chinês',
    priority: 3,
    difficulty: 2,
    pomodorosPlanned: 4,
    projectId: 'p2',
    checklist: ['Revisar tons', 'Fazer exercícios'],
  };

  it('abre o rascunho com os campos do modelo, sem IA e sem criar nada', () => {
    const api = setup('p1');
    api.applyTemplate(template);
    expect(api.phase.value).toBe('draft');
    expect(api.draft.value).toMatchObject({
      name: 'Aula de chinês',
      deadline: TODAY,
      priority: 3,
      pomodoros: 4,
      projectId: 'p2',
      difficulty: 2,
      checklist: ['Revisar tons', 'Fazer exercícios'],
      aiFields: [],
      aiNote: '',
    });
    expect(http.post).not.toHaveBeenCalled();
    expect(createTask).not.toHaveBeenCalled();
  });

  it('o que foi digitado vale mais que o modelo (nome, prazo, prioridade, esforço e projeto)', () => {
    const api = setup();
    api.text.value = 'Capítulo 3 amanhã !baixa 1p #chines hsk 4';
    api.applyTemplate(template);
    expect(api.draft.value).toMatchObject({
      name: 'Capítulo 3',
      deadline: '2026-12-04',
      priority: 1,
      pomodoros: 1,
      projectId: 'p1',
    });
  });

  it('projeto do modelo que não existe mais cai no projeto do filtro; sem campos, vale o padrão', () => {
    const api = setup('p1');
    api.applyTemplate({
      ...template,
      projectId: 'sumiu',
      priority: null,
      pomodorosPlanned: null,
      difficulty: null,
    });
    expect(api.draft.value).toMatchObject({ projectId: 'p1', priority: 2, pomodoros: 1, difficulty: 1 });
  });

  it('o checklist do rascunho é uma cópia: editar não mexe no modelo', () => {
    const api = setup();
    api.applyTemplate(template);
    api.draft.value!.checklist.push('Novo');
    expect(template.checklist).toEqual(['Revisar tons', 'Fazer exercícios']);
  });

  it('criar a partir do modelo manda o checklist e os campos do modelo', async () => {
    const api = setup();
    api.applyTemplate(template);
    expect(await api.confirm()).toBe(true);
    expect(createTask.mock.calls[0]![0]).toMatchObject({
      name: 'Aula de chinês',
      priority: 3,
      pomodorosPlanned: 4,
      difficult: 2,
      project: 'p2',
      checklist: ['Revisar tons', 'Fazer exercícios'],
    });
  });

  it('draftAsTemplate guarda os campos do rascunho (sem o prazo) e recusa nome vazio', () => {
    const api = setup();
    expect(api.draftAsTemplate()).toBeNull();
    api.applyTemplate(template);
    expect(api.draftAsTemplate()).toEqual(template);
    api.draft.value!.name = '  Novo nome ';
    Object.assign(api.draft.value!, { priority: 9, difficulty: 0, pomodoros: 99 });
    expect(api.draftAsTemplate()).toMatchObject({
      name: 'Novo nome',
      priority: 4,
      difficulty: 1,
      pomodorosPlanned: 12,
    });
    api.draft.value!.name = '   ';
    expect(api.draftAsTemplate()).toBeNull();
  });
});
