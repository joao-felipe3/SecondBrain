// Linhas de rota do quadro do mês: para cada projeto, liga em ordem de data os marcos que aparecem na
// grade (começo e fim das ondas e o prazo final). Contas puras: sem DOM, em coordenadas de grade.
import type { CalendarCell, CalendarItem, DayKey } from '~/features/calendar/composables/calendarDays';

export const GRID_COLUMNS = 7;
export const GRID_ROWS = 6;
/** projetos desenhados ao mesmo tempo: mais que isso vira emaranhado */
export const MAX_ROUTES = 6;

export type MilestoneKind = 'wave-start' | 'wave-end' | 'deadline';

export interface RoutePoint {
  day: DayKey;
  kind: MilestoneKind;
  /** posição no quadro, de 0 a 1 em cada eixo (o centro do quadrado do dia, com a faixa do projeto) */
  fx: number;
  fy: number;
}

export interface Route {
  projectId: string;
  name: string;
  color: string;
  points: RoutePoint[];
}

const KIND_ORDER: Record<MilestoneKind, number> = { 'wave-start': 0, 'wave-end': 1, deadline: 2 };

const isMilestone = (item: CalendarItem): item is CalendarItem & { kind: MilestoneKind } =>
  item.kind === 'wave-start' || item.kind === 'wave-end' || item.kind === 'deadline';

/**
 * Rotas dos projetos que têm pelo menos dois marcos diferentes na grade visível. Os projetos ocupam
 * "faixas" levemente deslocadas dentro do quadrado, para duas rotas que passam no mesmo dia não se
 * sobreporem. Os de começo mais cedo vêm primeiro.
 */
export function buildRoutes(items: CalendarItem[], cells: CalendarCell[]): Route[] {
  const position = new Map(cells.map((cell, index) => [cell.key, index]));
  const byProject = new Map<string, Array<CalendarItem & { kind: MilestoneKind }>>();
  for (const item of items) {
    if (!isMilestone(item) || !item.projectId || !position.has(item.day)) continue;
    const list = byProject.get(item.projectId);
    if (list) list.push(item);
    else byProject.set(item.projectId, [item]);
  }

  const routes: Route[] = [];
  for (const [projectId, list] of byProject) {
    list.sort((a, b) => a.day.localeCompare(b.day) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
    // um ponto por dia: se começa e termina uma onda no mesmo dia, vale o primeiro marco
    const unique = list.filter((item, i) => i === 0 || item.day !== list[i - 1]!.day);
    if (unique.length < 2) continue;
    routes.push({
      projectId,
      name: unique[0]!.projectName ?? '',
      color: unique.find((i) => i.color)?.color ?? '#8e1408',
      points: unique.map((item) => ({ day: item.day, kind: item.kind, fx: 0, fy: 0 })),
    });
  }
  routes.sort(
    (a, b) => a.points[0]!.day.localeCompare(b.points[0]!.day) || a.name.localeCompare(b.name),
  );

  return routes.slice(0, MAX_ROUTES).map((route, lane) => {
    const shift = ((lane % 3) - 1) * 0.16;
    return {
      ...route,
      points: route.points.map((point) => {
        const index = position.get(point.day)!;
        return {
          ...point,
          fx: ((index % GRID_COLUMNS) + 0.5) / GRID_COLUMNS,
          fy: (Math.floor(index / GRID_COLUMNS) + 0.5 + shift) / GRID_ROWS,
        };
      }),
    };
  });
}

export interface Pixel {
  x: number;
  y: number;
}

/**
 * Caminho SVG ligando os pontos em arcos que sobem (como uma rota traçada num mapa). Cada trecho é uma
 * curva quadrática com o controle levantado do meio da corda, perpendicularmente.
 */
export function routePath(points: Pixel[], lift = 0.2): string {
  if (points.length === 0) return '';
  const parts = [`M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    // normal à corda, escolhida para apontar para cima (y menor)
    let nx = dy / (length || 1);
    let ny = -dx / (length || 1);
    if (ny > 0 || (ny === 0 && nx < 0)) {
      nx = -nx;
      ny = -ny;
    }
    const cx = (a.x + b.x) / 2 + nx * length * lift;
    const cy = (a.y + b.y) / 2 + ny * length * lift;
    parts.push(`Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
  }
  return parts.join(' ');
}
