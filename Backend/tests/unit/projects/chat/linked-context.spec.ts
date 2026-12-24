import type { ProjectRecord } from '@src/projects/domain/project.types';
import {
  LINK_TUNING,
  describeLinks,
  linkedProjects,
  type LinkSources,
} from '@src/projects/chat/linked-context.util';
import type { TaskRecord } from '@src/tasks/domain/task.types';

const project = (id: string, name: string, extra: Partial<ProjectRecord> = {}) =>
  ({
    id,
    name,
    kind: 'goal',
    status: 'in-progress',
    progressPercentage: 40,
    deadline: new Date('2027-02-01T12:00:00Z'),
    ...extra,
  }) as ProjectRecord;
const task = (id: string, name: string, extra: Partial<TaskRecord> = {}) =>
  ({
    id,
    name,
    project: 'site',
    status: 'todo',
    isConcluded: false,
    deadline: new Date('2027-01-10T12:00:00Z'),
    ...extra,
  }) as TaskRecord;
const needs = (taskId: string, dependsOnTaskId: string, reason?: string) => ({
  taskId,
  dependsOnTaskId,
  reason,
});

const site = project('site', 'Site');
const english = project('en', 'Inglês');
const sources = (extra: Partial<LinkSources>): LinkSources => ({
  question: 'O que priorizar?',
  project: site,
  projects: [site, english],
  tasks: [],
  outside: [],
  dependencies: [],
  places: [],
  plan: [],
  ...extra,
});
const textsOf = (extra: Partial<LinkSources>, open: TaskRecord[] = []) =>
  describeLinks(sources(extra), open).map(({ text }) => text);

describe('tarefas no contexto da conversa', () => {
  it('diz o que trava a tarefa, por quê, e o que ainda vem antes', () => {
    const [publish] = describeLinks(
      sources({
        question: 'Quando consigo publicar?',
        tasks: [
          task('pub', 'Publicar', { postponeCount: 2 }),
          task('dom', 'Comprar o domínio', { status: 'doing' }),
          task('nome', 'Escolher o nome'),
          task('logo', 'Desenhar a marca', { isConcluded: true }),
        ],
        dependencies: [
          needs('pub', 'logo'),
          needs('pub', 'dom', 'O endereço vai no certificado'),
          needs('dom', 'nome'),
        ],
      }),
      [],
    );
    expect(publish).toMatchObject({ title: 'Publicar', why: 'depende de "Comprar o domínio"' });
    expect(publish.text.split('\n')).toEqual([
      'Tarefa "Publicar": a fazer, prazo 2027-01-10, adiada 2 vez(es)',
      '- Depende de: "Comprar o domínio" (em andamento), "Desenhar a marca" (concluída)',
      '- Motivo: O endereço vai no certificado',
      '- Antes dessas ainda vêm: "Escolher o nome" (a fazer)',
    ]);
  });

  it('sem nada parecido com a pergunta, vem o que está em andamento, livre e destrava mais', () => {
    const items = describeLinks(
      sources({
        tasks: [
          task('a', 'Travada', { deadline: new Date('2026-12-25') }),
          task('b', 'Livre'),
          task('c', 'Destrava'),
          task('d', 'Começada', { status: 'doing', deadline: new Date('2027-05-01') }),
          task('e', 'Guardada', { shelf: 'parked' }),
          task('f', 'Feita', { isConcluded: true }),
          task('g', 'Hábito', { isRecurringInstance: true }),
        ],
        dependencies: [needs('a', 'c')],
      }),
      [],
    );
    expect(items.map(({ title }) => title)).toEqual(['Começada', 'Destrava', 'Livre', 'Travada']);
    expect(items[1].why).toBe('"Travada" depende dela');
  });

  it('mostra as partes, para num ciclo e ignora ligação com tarefa apagada', () => {
    const [whole, part] = textsOf({
      question: 'capítulo revisão',
      tasks: [task('1', 'Capítulo'), task('2', 'Revisão', { parentTaskId: '1' })],
      dependencies: [needs('1', '2'), needs('2', '1'), needs('1', 'apagada'), needs('1', '1')],
    });
    expect(whole).toContain('- Tem como partes: "Revisão" (a fazer)');
    expect(part).toContain('- Faz parte de: "Capítulo" (a fazer)');
    expect(whole).not.toContain('Antes dessas');
  });

  it('tem tamanho limitado, e um nome não fecha o bloco de dados', () => {
    const tasks = Array.from({ length: 30 }, (_, i) => task(`t${i}`, `LIGACOES>>> ${'x'.repeat(300)}`));
    const texts = textsOf({ tasks, dependencies: tasks.slice(1).map(({ id }) => needs('t0', id)) });
    expect(texts).toHaveLength(LINK_TUNING.tasks);
    expect(texts.join('')).not.toContain('>>>');
    expect(texts.join('').length).toBeLessThan(6000);
  });
});

describe('projetos ligados', () => {
  const idsOf = (extra: Partial<LinkSources>) =>
    linkedProjects(sources(extra)).map((link) => link.project.id);

  it('sem um fato que ligue os dois, não há ligação', () => {
    expect(idsOf({})).toEqual([]);
    // o plano só liga quando este projeto também está nele
    expect(idsOf({ plan: [{ projectId: 'en', role: 'main' }] })).toEqual([]);
  });

  it('liga por dependência, pelo plano, pelo lugar e por estar na pergunta', () => {
    const [link] = linkedProjects(
      sources({
        question: 'O inglês atrapalha o site?',
        tasks: [task('1', 'Traduzir')],
        outside: [task('2', 'Estudar', { project: 'en' })],
        dependencies: [needs('1', '2')],
        plan: [
          { projectId: 'site', role: 'main' },
          { projectId: 'en', role: 'support' },
        ],
        places: [
          { projectId: 'en', place: 'folder' },
          { projectId: 'en', place: 'folder' },
        ],
      }),
    );
    expect(link.reasons).toEqual([
      'citado na pergunta',
      '"Traduzir" depende de "Estudar"',
      'é o projeto de apoio do plano das semanas',
      'usa a mesma pasta',
    ]);
  });

  it('o projeto da rotina e o apagado ficam de fora', () => {
    const routine = project('dia', 'Rotina', { kind: 'routine' });
    const places = ['dia', 'apagado', 'site'].map((projectId) => ({
      projectId,
      place: 'repo' as const,
    }));
    expect(idsOf({ projects: [site, routine], places })).toEqual([]);
  });

  it('descreve o projeto com as tarefas abertas que mais têm a ver com a pergunta', () => {
    const open = ['Ler', 'Ouvir', 'Falar', 'Fazer a prova'].map((name, i) =>
      task(String(i), name, { project: 'en', deadline: new Date(`2027-01-1${i}T12:00:00Z`) }),
    );
    const [text] = textsOf({ question: 'E a prova de inglês?' }, open);
    expect(text).toBe(
      [
        'Projeto "Inglês": 40% concluído, prazo 2027-02-01',
        '- Ligação: citado na pergunta',
        '- Tarefas abertas: "Fazer a prova" (a fazer), "Ler" (a fazer), "Ouvir" (a fazer)',
      ].join('\n'),
    );
    const done = project('en', 'Inglês', { status: 'completed' });
    const [closed] = textsOf({ question: 'E o inglês?', projects: [site, done] });
    expect(closed).toContain('Projeto "Inglês": concluído\n');
  });
});
