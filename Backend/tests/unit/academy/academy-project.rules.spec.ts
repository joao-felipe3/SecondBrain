import {
  applySync,
  looksLikeStudy,
  planSync,
  pomodorosFor,
  projectUnits,
  studyState,
  syncCount,
  syncFingerprint,
  weeklyReviewHours,
  type ProjectUnit,
  type UnitTask,
} from '@src/academy/academy-project.rules';
import { MAX_TRACK_MODULES, type StudyModuleData } from '@src/academy/academy.rules';

const NOW = new Date('2027-01-01T12:00:00Z');
const noWork = { hasWork: () => false };

const task = (id: string, fields: Partial<UnitTask> = {}): UnitTask => ({
  id,
  name: `Capítulo ${id}`,
  hours: 2,
  concluded: false,
  ...fields,
});
const unit = (id: string, fields: Partial<ProjectUnit> = {}): ProjectUnit => ({
  ...projectUnits([], [task(id)])[0],
  ...fields,
});
const mod = (id: string, fields: Partial<StudyModuleData> = {}): StudyModuleData => ({
  id,
  order: 0,
  title: `Capítulo ${id}`,
  summary: '',
  kind: 'core',
  estimatedMinutes: 120,
  status: 'pending',
  objectives: [],
  resources: [],
  summaries: [],
  completedAt: null,
  ...fields,
});
const linkedMod = (from: ProjectUnit, fields: Partial<StudyModuleData> = {}) =>
  mod(`m-${from.taskId ?? from.packageId}`, {
    title: from.title,
    estimatedMinutes: from.minutes,
    link: { taskId: from.taskId, packageId: from.packageId, title: from.title, minutes: from.minutes },
    ...fields,
  });

describe('reconhecer o projeto de estudo (item 26)', () => {
  it.each([
    'Ler o livro Cristianismo Puro e Simples até março',
    'Passar na prova do DETRAN',
    'Aprender violão',
    'Curso de mandarim',
    'Certificação AWS',
  ])('percebe: %s', (goal) => expect(looksLikeStudy(goal)).toBe(true));

  it.each([
    'Reformar a cozinha',
    'Lançar o site da loja',
    'Publicar meu livro',
    'Organizar o casamento',
    '',
  ])('não pergunta: %s', (goal) => expect(looksLikeStudy(goal)).toBe(false));

  it('a escolha da pessoa vale mais do que o texto', () => {
    const base = { hasTrack: false, declined: false, texts: ['Estudar para o concurso'] };
    expect(studyState(base)).toBe('suggested');
    expect(studyState({ ...base, declined: true })).toBe('none');
    expect(studyState({ ...base, workType: 'execution' })).toBe('none');
    expect(studyState({ ...base, workType: 'study', texts: ['Outra coisa'] })).toBe('study');
    expect(studyState({ ...base, hasTrack: true, declined: true })).toBe('linked');
  });
});

describe('o que vira módulo (item 27)', () => {
  it('sem WBS, uma tarefa por módulo, na ordem do prazo e com a mesma estimativa', () => {
    const units = projectUnits(
      [],
      [
        task('b', { deadline: new Date('2027-02-01'), hours: 2.5 }),
        task('sem-prazo'),
        task('a', { deadline: new Date('2027-01-10'), concluded: true }),
      ],
    );
    expect(units.map(({ taskId, minutes, done }) => [taskId, minutes, done])).toEqual([
      ['a', 120, true],
      ['b', 150, false],
      ['sem-prazo', 120, false],
    ]);
  });

  it('com WBS, um módulo por pacote; a tarefa fora dos pacotes vem depois', () => {
    const units = projectUnits(
      [
        { id: 'p1', name: 'Livro I', hours: 10 },
        { id: 'p2', name: 'Livro II', hours: 8 },
      ],
      [
        task('1', { packageId: 'p1', concluded: true }),
        task('2', { packageId: 'p1' }),
        task('avulsa', { packageId: 'pacote-apagado' }),
      ],
    );
    expect(units.map(({ key, minutes, done }) => [key, minutes, done])).toEqual([
      ['package:p1', 600, false],
      ['package:p2', 480, null], // ainda sem tarefas
      ['task:avulsa', 120, false],
    ]);
  });
});

describe('manter a trilha igual ao plano (itens 27 e 28)', () => {
  it('trilha nova recebe tudo, e o que já foi concluído nasce concluído', () => {
    const units = [unit('1', { done: true }), unit('2')];
    const plan = planSync([], units, noWork);
    const modules = applySync([], units, plan, NOW);
    expect(
      modules.map(({ title, status, order, link }) => [title, status, order, link?.taskId]),
    ).toEqual([
      ['Capítulo 1', 'completed', 0, '1'],
      ['Capítulo 2', 'pending', 1, '2'],
    ]);
    expect(syncCount(planSync(modules, units, noWork))).toBe(0);
  });

  it('aproveita o módulo de mesmo nome, com o que há nele', () => {
    const summaries = [{ id: 's1' }] as unknown as StudyModuleData['summaries'];
    const units = [unit('1', { title: 'O Grande Pecado', minutes: 90 })];
    const before = [mod('m1', { title: 'o grande pecado!', status: 'completed', summaries })];
    const plan = planSync(before, units, noWork);
    expect(plan.link).toEqual([expect.objectContaining({ moduleId: 'm1', reopens: true })]);
    const [after] = applySync(before, units, plan, NOW);
    expect(after).toMatchObject({
      id: 'm1',
      title: 'o grande pecado!',
      summaries,
      estimatedMinutes: 90,
      status: 'in_progress',
      link: { taskId: '1' },
    });
  });

  it('só traz o que mudou no projeto: o nome trocado na Academia fica', () => {
    const before = [
      linkedMod(unit('1'), { title: 'Meu nome para o capítulo 1' }),
      linkedMod(unit('2')),
      linkedMod(unit('3')),
    ];
    const units = [
      unit('1'),
      unit('2', { title: 'Capítulo 2, revisto', minutes: 200 }),
      unit('3', { done: true }),
    ];
    const plan = planSync(before, units, noWork);
    expect(
      plan.change.map(({ moduleId, newTitle, minutes, done }) => [moduleId, newTitle, minutes, done]),
    ).toEqual([
      ['m-2', 'Capítulo 2, revisto', 200, undefined],
      ['m-3', undefined, undefined, true],
    ]);
    const after = applySync(before, units, plan, NOW);
    expect(after[0].title).toBe('Meu nome para o capítulo 1');
    expect(after[1]).toMatchObject({ title: 'Capítulo 2, revisto', estimatedMinutes: 200 });
    expect(after[2]).toMatchObject({ status: 'completed', completedAt: NOW });
  });

  it('o que saiu do projeto some só se estiver vazio; com estudo, fica solto', () => {
    const before = [linkedMod(unit('1')), linkedMod(unit('2')), mod('meu', { title: 'Só meu' })];
    const plan = planSync(before, [], { hasWork: ({ id }) => id === 'm-1' });
    expect(plan.drop.map(({ moduleId, keeps }) => [moduleId, keeps])).toEqual([
      ['m-1', true],
      ['m-2', false],
    ]);
    const after = applySync(before, [], plan, NOW);
    expect(after.map(({ id, link }) => [id, link ?? null])).toEqual([
      ['m-1', null],
      ['meu', null],
    ]);
  });

  it('o novo entra no lugar dele, e o aquecimento continua na frente', () => {
    const warmup = mod('warm', { title: 'Aquecimento', kind: 'warmup' });
    const before = [warmup, linkedMod(unit('2')), linkedMod(unit('4'))];
    const units = ['1', '2', '3', '4', '5'].map((id) => unit(id));
    const after = applySync(before, units, planSync(before, units, noWork), NOW);
    expect(after.map(({ title }) => title)).toEqual([
      'Aquecimento',
      'Capítulo 1',
      'Capítulo 2',
      'Capítulo 3',
      'Capítulo 4',
      'Capítulo 5',
    ]);
  });

  it('não devolve o que a pessoa tirou, nem passa do teto', () => {
    const units = Array.from({ length: MAX_TRACK_MODULES + 3 }, (_, i) => unit(String(i)));
    const plan = planSync([], units, { ...noWork, skips: ['task:0'] });
    expect(plan).toMatchObject({ skipped: 1, left: 2 });
    expect(plan.add).toHaveLength(MAX_TRACK_MODULES);
  });

  it('pacote sem tarefas deixa a situação com a pessoa', () => {
    const empty = projectUnits([{ id: 'p', name: 'Livro I', hours: 2 }], []);
    const before = [linkedMod(empty[0], { status: 'completed', completedAt: NOW })];
    expect(syncCount(planSync(before, empty, noWork))).toBe(0);
  });

  it('a marca muda quando o que seria feito muda', () => {
    const of = (units: ProjectUnit[]) => syncFingerprint(planSync([], units, noWork));
    expect(of([unit('1')])).toBe(of([unit('1')]));
    expect(of([unit('1')])).not.toBe(of([unit('1', { minutes: 30 })]));
  });
});

describe('um registro de tempo só (item 29)', () => {
  it('sessões curtas somam até valer um pomodoro', () => {
    const counted = [10, 10, 10].map((minutes, i) => pomodorosFor(i * 10, minutes, 25));
    expect(counted.reduce((a, b) => a + b, 0)).toBe(1);
    expect(pomodorosFor(0, 120, 25)).toBe(5);
    expect(pomodorosFor(0, 0, 25)).toBe(0);
  });

  it('as revisões da semana contam os cartões que vencem nela, e os novos duas vezes', () => {
    const inDays = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
    const cards = [
      ...Array.from({ length: 60 }, () => ({ dueAt: inDays(1), intervalDays: 1 })),
      ...Array.from({ length: 120 }, () => ({ dueAt: inDays(5), intervalDays: 20 })),
      ...Array.from({ length: 500 }, () => ({ dueAt: inDays(30), intervalDays: 40 })),
    ];
    expect(weeklyReviewHours(cards, NOW)).toBe(2);
    expect(weeklyReviewHours([], NOW)).toBe(0);
  });
});
