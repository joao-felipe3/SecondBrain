// O índice do tomo no celular: os grupos das etapas e a situação de cada uma, lida do que o servidor já calcula.
import { computed, ref } from 'vue';
import { useApi } from '~/composables/api';
import { boardSummary, type RiskBoard } from '~/features/projects/composables/useRisks';
import {
  forecastSentence,
  formatDateBr,
  statusMeta,
  type PaceForecast,
} from '~/features/projects/composables/usePace';
import type { Project } from '~/models/Project';

/** A Visão Geral não entra: é o resumo no alto do índice. */
export const BOOK_GROUPS = [
  { title: 'Plano', chapters: ['smart', 'eap', 'rtm', 'x-matrix'] },
  { title: 'Andamento', chapters: ['caminho-critico', 'gantt', 'pert', 'riscos'] },
  { title: 'Apoio', chapters: ['materiais', 'conversa'] },
] as const;

interface WbsBranch {
  children?: WbsBranch[];
}

/** Pacotes de trabalho são as folhas da árvore; a raiz sozinha ainda não é um pacote. */
export function countPackages(nodes: WbsBranch[], depth = 0): number {
  return nodes.reduce((total, node) => {
    if (node.children?.length) return total + countPackages(node.children, depth + 1);
    return total + (depth > 0 ? 1 : 0);
  }, 0);
}

export function useBookIndex() {
  const forecast = ref<PaceForecast | null>(null);
  const packages = ref<number | null>(null);
  const risks = ref<RiskBoard | null>(null);
  let sequence = 0;

  async function load(id: string) {
    const mine = ++sequence;
    const get = async <T>(path: string): Promise<T | null> => {
      try {
        const { data } = await useApi(`/projects/${id}/${path}`).get();
        return (data as T) ?? null;
      } catch {
        return null;
      }
    };
    const [pace, wbs, board] = await Promise.all([
      get<{ forecast?: PaceForecast }>('pace'),
      get<{ nodes?: WbsBranch[] }>('wbs'),
      get<RiskBoard>('risks/board'),
    ]);
    if (mine !== sequence) return;
    forecast.value = pace?.forecast ?? null;
    packages.value = Array.isArray(wbs?.nodes) ? countPackages(wbs.nodes) : null;
    risks.value = Array.isArray(board?.items) ? board : null;
  }

  function statusOf(chapter: string, project: Project | null): string {
    const pace = forecast.value;
    switch (chapter) {
      case 'smart': {
        const weekly = Number(project?.smartObjective?.weeklyHours);
        if (!project?.smartObjective?.summary?.trim()) return 'Falta definir';
        return weekly > 0 ? `${weekly} h por semana` : 'Definido';
      }
      case 'eap':
        if (packages.value === null) return 'Pacotes de trabalho';
        if (!packages.value) return 'Falta gerar';
        return packages.value === 1 ? '1 pacote' : `${packages.value} pacotes`;
      case 'rtm':
        return 'Atos e vínculos';
      case 'x-matrix':
        return 'Uma meta por ano';
      case 'caminho-critico':
        return pace ? statusMeta(pace.status).label : 'Término previsto';
      case 'gantt':
        return pace?.currentWave
          ? `Onda ${pace.currentWave.waveNumber} até ${formatDateBr(pace.currentWave.endDate).slice(0, 5)}`
          : 'Ondas do plano';
      case 'pert':
        return 'O que libera o quê';
      case 'riscos':
        if (!risks.value) return 'Registro de riscos';
        return risks.value.items.length
          ? boardSummary(risks.value.items).replace(/\.$/, '')
          : 'Nenhum registrado';
      case 'materiais':
        return 'PDFs e pesquisas';
      case 'conversa':
        return 'Pergunte sobre ele';
      default:
        return '';
    }
  }

  /** O alerta do resumo: só quando o ritmo não fecha no prazo. */
  const alert = computed(() => {
    const pace = forecast.value;
    if (!pace || (pace.status !== 'late' && pace.status !== 'tight')) return null;
    return {
      label: statusMeta(pace.status).label,
      text: forecastSentence(pace),
      late: pace.status === 'late',
    };
  });

  return { forecast, alert, load, statusOf };
}
