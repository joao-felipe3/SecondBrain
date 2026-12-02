import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { buildMonthGrid, type CalendarItem } from '~/features/calendar/composables/calendarDays';
import {
  GRID_COLUMNS,
  GRID_ROWS,
  MAX_ROUTES,
  buildRoutes,
  routePath,
} from '~/features/calendar/composables/calendarRoutes';
import CalendarRoutes from '~/features/calendar/components/CalendarRoutes.vue';

// dezembro de 2026 começa numa terça: a grade vai de 29/11 a 9/1
const cells = buildMonthGrid('2026-12-16', '2026-12-16');

const mark = (
  projectId: string,
  kind: CalendarItem['kind'],
  day: string,
  color = '#2a4a7a',
): CalendarItem => ({
  id: `${projectId}:${kind}:${day}`,
  kind,
  day,
  title: kind,
  color,
  projectId,
  projectName: `Projeto ${projectId}`,
});

describe('buildRoutes', () => {
  it('liga em ordem de data os marcos de um projeto, com a cor dele', () => {
    const routes = buildRoutes(
      [
        mark('a', 'deadline', '2026-12-28', '#aa2200'),
        mark('a', 'wave-end', '2026-12-10', '#aa2200'),
        mark('a', 'wave-start', '2026-12-02', '#aa2200'),
      ],
      cells,
    );

    expect(routes).toHaveLength(1);
    expect(routes[0]!.color).toBe('#aa2200');
    expect(routes[0]!.points.map((p) => p.day)).toEqual(['2026-12-02', '2026-12-10', '2026-12-28']);
    expect(routes[0]!.points.map((p) => p.kind)).toEqual(['wave-start', 'wave-end', 'deadline']);
  });

  it('põe cada ponto no centro do quadrado do dia, em frações da grade', () => {
    const [route] = buildRoutes(
      [mark('a', 'wave-start', '2026-11-29'), mark('a', 'wave-end', '2026-12-05')],
      cells,
    );
    // 29/11 é o primeiro quadrado (coluna 0, linha 0); 5/12 é o sétimo (coluna 6, linha 0)
    expect(route!.points[0]!.fx).toBeCloseTo(0.5 / GRID_COLUMNS);
    expect(route!.points[1]!.fx).toBeCloseTo(6.5 / GRID_COLUMNS);
    // a faixa do primeiro projeto fica um pouco acima do centro; sempre dentro da grade
    expect(route!.points[0]!.fy).toBeGreaterThan(0);
    expect(route!.points[0]!.fy).toBeLessThan(1 / GRID_ROWS);
  });

  it('ignora marcos fora da grade, de tarefas e projetos com um marco só', () => {
    const routes = buildRoutes(
      [
        mark('a', 'wave-start', '2026-12-03'),
        mark('a', 'wave-end', '2027-03-01'), // fora da grade
        mark('b', 'task', '2026-12-04'),
        mark('b', 'task', '2026-12-09'),
        mark('c', 'wave-start', '2026-12-12'),
        mark('c', 'wave-end', '2026-12-12'), // mesmo dia: um ponto só
      ],
      cells,
    );
    expect(routes).toEqual([]);
  });

  it('dá a cada projeto uma faixa própria e limita quantas rotas aparecem', () => {
    const items = Array.from({ length: MAX_ROUTES + 3 }, (_, i) => [
      mark(`p${i}`, 'wave-start', '2026-12-02'),
      mark(`p${i}`, 'deadline', '2026-12-20'),
    ]).flat();
    const routes = buildRoutes(items, cells);

    expect(routes).toHaveLength(MAX_ROUTES);
    const lanes = routes.slice(0, 3).map((r) => r.points[0]!.fy);
    expect(new Set(lanes).size).toBe(3);
  });
});

describe('routePath', () => {
  it('desenha arcos que sobem entre os pontos', () => {
    const d = routePath([
      { x: 0, y: 100 },
      { x: 100, y: 100 },
    ]);
    expect(d).toBe('M 0.0 100.0 Q 50.0 80.0 100.0 100.0');
    // voltando, o arco continua para cima (não vira para baixo)
    const back = routePath([
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]);
    expect(back).toBe('M 100.0 100.0 Q 50.0 80.0 0.0 100.0');
  });

  it('um ponto só vira só o início; nenhum vira vazio', () => {
    expect(routePath([{ x: 5, y: 6 }])).toBe('M 5.0 6.0');
    expect(routePath([])).toBe('');
  });
});

describe('CalendarRoutes', () => {
  const calendar = {
    items: { value: [mark('a', 'wave-start', '2026-12-02'), mark('a', 'deadline', '2026-12-20')] },
    cells: { value: cells },
  } as any;

  it('não desenha nada enquanto o quadro não tem tamanho', () => {
    const wrapper = mount(CalendarRoutes, { props: { calendar } });
    expect(wrapper.attributes('aria-hidden')).toBe('true');
    expect(wrapper.find('.route').exists()).toBe(false);
  });

  it('com o quadro medido, traça a rota, os marcos rúnicos e a centelha', async () => {
    const spy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValue({ width: 700, height: 600 } as DOMRect);
    const wrapper = mount(CalendarRoutes, { props: { calendar } });
    await wrapper.vm.$nextTick();

    expect(wrapper.findAll('.route')).toHaveLength(1);
    expect(wrapper.find('.trace').attributes('d')).toMatch(/^M [\d.]+ [\d.]+ Q /);
    expect(wrapper.findAll('.node')).toHaveLength(2);
    expect(wrapper.find('.node.deadline').exists()).toBe(true);
    expect(wrapper.find('animateMotion').exists()).toBe(true);
    spy.mockRestore();
  });
});
