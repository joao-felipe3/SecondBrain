// "Lista de tomos": os projetos em texto, para achar um deles sem procurar na estante.
import { NO_AREA } from '~/composables/utils/lifeAreas';
import type { Project } from '~/models/Project';

export interface ProjectListItem {
  id: string;
  name: string;
  color: string;
  status: string;
  /** concluído ou arquivado: vai para o fim da lista */
  closed: boolean;
  /** dd/mm/aaaa, ou vazio sem prazo */
  deadline: string;
  overdue: boolean;
  /** dias até o prazo (negativo se venceu), ou null sem prazo */
  daysLeft: number | null;
  /** 0 a 100, do trabalho feito sobre o total do projeto */
  progress: number;
  /** "2.190 h no total" */
  hours: string;
  project: Project;
}

const STATUS: Record<string, string> = {
  pending: 'Pendente',
  'in-progress': 'Em andamento',
  completed: 'Concluído',
  archived: 'Arquivado',
};

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const formatNumber = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Sem acentos e em minúsculas, para "chines" achar "Chinês" */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** O progresso que o servidor calcula, de 0 a 100. */
export const projectProgress = (project: Project): number =>
  Math.max(0, Math.min(100, Number(project.progressPercentage) || 0));

export function toListItem(project: Project, now = new Date()): ProjectListItem {
  // o prazo é uma data de calendário: o dia vem do texto, sem deslocar pelo fuso
  const day = /^\d{4}-\d{2}-\d{2}/.exec(String(project.deadline ?? ''))?.[0] ?? '';
  const closed = project.status === 'completed' || project.status === 'archived';
  const planned = Number(project.plannedHours) || 0;
  return {
    id: String(project._id ?? project.id ?? ''),
    name: project.name,
    color: project.color || '#8b4513',
    status: STATUS[project.status ?? ''] ?? 'Pendente',
    closed,
    deadline: day ? day.split('-').reverse().join('/') : '',
    overdue: !closed && day !== '' && day < isoDay(now),
    daysLeft: day ? Math.round((Date.parse(day) - Date.parse(isoDay(now))) / 86_400_000) : null,
    progress: projectProgress(project),
    hours: planned > 0 ? `${formatNumber(planned)} h no total` : 'Sem horas planejadas',
    project,
  };
}

/** Abertos primeiro, pelo prazo mais próximo; depois os encerrados. Filtra pelo nome e pela área da vida. */
export function buildProjectList(
  projects: Project[],
  query = '',
  now = new Date(),
  area = '',
): ProjectListItem[] {
  const wanted = plain(query);
  const sortableDay = (item: ProjectListItem) =>
    item.deadline ? item.deadline.split('/').reverse().join('') : '99999999';
  return projects
    .filter(({ areaId }) => !area || (area === NO_AREA ? !areaId : areaId === area))
    .map((p) => toListItem(p, now))
    .filter((item) => !wanted || plain(item.name).includes(wanted))
    .sort(
      (a, b) =>
        Number(a.closed) - Number(b.closed) ||
        sortableDay(a).localeCompare(sortableDay(b)) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
}

/** "7%" ou "0,5%": sem casas quando é inteiro */
export const progressText = (progress: number) => `${formatNumber(progress)}%`;

/** "faltam 12 dias", "venceu há 4 dias"; vazio sem prazo ou com o projeto encerrado */
export function deadlineDistance({ daysLeft, closed }: ProjectListItem): string {
  if (daysLeft === null || closed) return '';
  if (daysLeft === 0) return 'vence hoje';
  const days = Math.abs(daysLeft);
  const span = days > 60 ? `${Math.round(days / 30)} meses` : days === 1 ? '1 dia' : `${days} dias`;
  if (daysLeft < 0) return `venceu há ${span}`;
  return `${days === 1 ? 'falta' : 'faltam'} ${span}`;
}

/** A partir daqui o prazo ainda tem folga (selo verde) */
const CALM_DAYS = 30;

export interface DeadlineSeal {
  value: string;
  unit: string;
  tone: 'calm' | 'soon' | 'late';
}

/** O selo de cera repete o prazo em número grande: verde com folga, âmbar perto, vermelho vencido */
export function deadlineSeal({ daysLeft, closed }: ProjectListItem): DeadlineSeal | null {
  if (daysLeft === null || closed) return null;
  if (daysLeft < 0) return { value: String(-daysLeft), unit: 'atraso', tone: 'late' };
  if (daysLeft === 0) return { value: 'hoje', unit: '', tone: 'soon' };
  return {
    value: String(daysLeft),
    unit: daysLeft === 1 ? 'dia' : 'dias',
    tone: daysLeft < CALM_DAYS ? 'soon' : 'calm',
  };
}

/** O tomo em miniatura no topo do livro, no celular */
export interface BookTome {
  color: string;
  initial: string;
  seal: DeadlineSeal | null;
}
