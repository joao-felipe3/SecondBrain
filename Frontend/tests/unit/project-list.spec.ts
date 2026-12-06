import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  buildProjectList,
  progressText,
  toListItem,
} from '~/features/projects/composables/useProjectList';
import ProjectPanel from '~/features/projects/components/ProjectPanel.vue';
import type { Project } from '~/models/Project';

const now = new Date(2026, 10, 30, 12, 0);
const project = (over: Partial<Project> = {}): Project => ({
  _id: 'p1',
  name: 'Aprender Chinês',
  status: 'in-progress',
  deadline: '2037-06-30T00:00:00.000Z',
  plannedHours: 2190,
  progressPercentage: 7,
  reward: 959,
  experience: 1001,
  ...over,
});

describe('useProjectList', () => {
  it('textos em português, com o dia do prazo sem deslocar pelo fuso', () => {
    expect(toListItem(project(), now)).toMatchObject({
      status: 'Em andamento',
      deadline: '30/06/2037',
      overdue: false,
      progress: 7,
      hours: '2.190 h no total',
    });
    expect(progressText(0.5)).toBe('0,5%');
    expect(toListItem(project({ deadline: undefined, plannedHours: 0 }), now)).toMatchObject({
      deadline: '',
      hours: 'Sem horas planejadas',
    });
  });

  it('prazo vencido só vale para projeto aberto; o de hoje ainda não venceu', () => {
    const late = project({ deadline: '2026-11-29' });
    expect(toListItem(late, now).overdue).toBe(true);
    expect(toListItem({ ...late, status: 'completed' }, now).overdue).toBe(false);
    expect(toListItem(project({ deadline: '2026-11-30' }), now).overdue).toBe(false);
  });

  it('abertos pelo prazo mais próximo, encerrados no fim; busca sem acento', () => {
    const list = [
      project({ _id: 'feito', name: 'Feito', status: 'completed', deadline: '2026-01-01' }),
      project({ _id: 'sem', name: 'Sem prazo', deadline: undefined }),
      project({ _id: 'longe', name: 'Chinês', deadline: '2037-06-30' }),
      project({ _id: 'perto', name: 'Maratona', deadline: '2027-04-01' }),
    ];
    expect(buildProjectList(list, '', now).map((i) => i.id)).toEqual(['perto', 'longe', 'sem', 'feito']);
    expect(buildProjectList(list, 'CHINES', now).map((i) => i.id)).toEqual(['longe']);
  });
});

describe('Lista de tomos', () => {
  const open = (projects: Project[]) => mount(ProjectPanel, { props: { projects } });

  it('abre, exclui, cria e fecha', async () => {
    const p = project();
    const w = open([p]);
    expect(w.text()).toContain('1 projeto');
    expect(w.text()).toContain('Prazo 30/06/2037');
    // recompensa e EXP do projeto são legado (P-06): a API não manda mais, o tomo não mostra
    expect(w.text()).not.toContain('moedas');
    expect(w.find('input.tome-search').exists()).toBe(false);

    await w.find('.tome-open').trigger('click');
    await w.find('.tome-delete').trigger('click');
    await w.find('.tome-create').trigger('click');
    await w.find('.tome-close').trigger('click');
    expect(w.emitted('project-click')).toEqual([[p]]);
    expect(w.emitted('request-delete')).toEqual([[p]]);
    expect(w.emitted('create-project')).toHaveLength(1);
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('com muitos projetos oferece busca; sem nenhum, convida a criar', async () => {
    const many = Array.from({ length: 6 }, (_, i) => project({ _id: `p${i}`, name: `Projeto ${i}` }));
    const w = open(many);
    await w.find('input.tome-search').setValue('projeto 3');
    expect(w.findAll('.tome')).toHaveLength(1);
    await w.find('input.tome-search').setValue('nada');
    expect(w.text()).toContain('Nenhum tomo com esse nome.');
    expect(open([]).text()).toContain('Crie o primeiro projeto');
  });
});
