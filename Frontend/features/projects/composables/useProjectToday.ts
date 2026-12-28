// Capa do livro, "como estou hoje": reúne o que já é calculado para Ritmo & Prazo, Riscos e
// Equilíbrio da Jornada numa lista curta do que pede atenção, cada item levando à página que resolve.
import type { NextSteps, PaceForecast } from '~/features/projects/composables/usePace';
import type { RiskBoard } from '~/features/projects/composables/useRisks';
import { alertMeta, type JourneyBalance } from '~/features/projects/composables/useJourneyBalance';

/** Ids das etapas do livro (ver GRIMOIRE_CHAPTERS) */
export type ChapterId = 'smart' | 'eap' | 'rtm' | 'caminho-critico' | 'riscos';

export interface AttentionItem {
  id: string;
  icon: string;
  tone: 'alert' | 'warn' | 'info';
  text: string;
  chapter: ChapterId;
  action: string;
  /** no celular, qual das duas folhas da etapa abrir (a chave do topo) */
  half?: number;
}

/** Quantos riscos disparados e alertas da jornada aparecem por extenso na capa */
const SHOWN_PER_SOURCE = 3;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function buildAttention(input: {
  hasSmart: boolean;
  forecast: PaceForecast | null;
  nextSteps: NextSteps | null;
  board: RiskBoard | null;
  balance: JourneyBalance | null;
}): AttentionItem[] {
  const { hasSmart, forecast, nextSteps, board, balance } = input;
  const items: AttentionItem[] = [];
  const add = (item: AttentionItem) => items.push(item);

  if (!hasSmart) {
    add({
      id: 'smart',
      icon: '🎯',
      tone: 'info',
      text: 'Defina o objetivo SMART: sem ele não há prazo nem horas por semana.',
      chapter: 'smart',
      action: 'Definir objetivo',
    });
  }

  if (forecast) {
    const wave = forecast.currentWave;
    const openTasks = (nextSteps?.ready.length ?? 0) + (nextSteps?.blocked.length ?? 0);
    if (forecast.totalHours === 0) {
      add({
        id: 'wbs',
        icon: '🌳',
        tone: 'info',
        text: 'Monte a EAP (WBS) para o app saber quanto trabalho existe.',
        chapter: 'eap',
        action: 'Montar EAP',
      });
    } else if (!wave && forecast.remainingHours > 0) {
      add({
        id: 'waves',
        icon: '🌊',
        tone: 'info',
        text: 'Não há onda em andamento: planeje as próximas ondas.',
        chapter: 'eap',
        half: 1,
        action: 'Planejar ondas',
      });
    } else if (wave && openTasks === 0) {
      add({
        id: 'detail',
        icon: '⚒️',
        tone: 'warn',
        text: `Não há tarefas abertas: detalhe a próxima onda (a atual é a ${wave.waveNumber}) ou conclua-a.`,
        chapter: 'eap',
        half: 1,
        action: 'Ver ondas',
      });
    }
    if (wave && wave.delayDays > 0) {
      add({
        id: 'delay',
        icon: '⏳',
        tone: 'warn',
        text: `A Onda ${wave.waveNumber} está atrasada há ${plural(wave.delayDays, 'dia', 'dias')}.`,
        chapter: 'eap',
        half: 1,
        action: 'Ver ondas',
      });
    }
    if (forecast.status === 'late') {
      add({
        id: 'late',
        icon: '📉',
        tone: 'alert',
        text: 'No ritmo atual, o projeto termina depois do prazo.',
        chapter: 'caminho-critico',
        action: 'Ver o ritmo',
      });
    }
  }

  const triggered = board?.items.filter((i) => i.bucket === 'triggered') ?? [];
  for (const { risk, reading } of triggered.slice(0, SHOWN_PER_SOURCE)) {
    add({
      id: `risk-${risk._id}`,
      icon: '🔔',
      tone: 'alert',
      text: reading?.detail ? `${risk.description} (${reading.detail})` : risk.description,
      chapter: 'riscos',
      action: 'Responder',
    });
  }
  if (triggered.length > SHOWN_PER_SOURCE) {
    add({
      id: 'risk-more',
      icon: '🔔',
      tone: 'alert',
      text: `Mais ${plural(triggered.length - SHOWN_PER_SOURCE, 'risco pede', 'riscos pedem')} atenção.`,
      chapter: 'riscos',
      action: 'Ver riscos',
    });
  }
  const undecided = board?.items.filter((i) => i.bucket === 'decide').length ?? 0;
  if (undecided > 0) {
    add({
      id: 'risk-decide',
      icon: '🧭',
      tone: 'info',
      text: `${plural(undecided, 'risco espera', 'riscos esperam')} a sua decisão.`,
      chapter: 'riscos',
      action: 'Decidir',
    });
  }

  const alerts = balance?.alerts ?? [];
  alerts.slice(0, SHOWN_PER_SOURCE).forEach((alert, index) => {
    const meta = alertMeta(alert.kind);
    add({
      id: `journey-${index}`,
      icon: meta.icon,
      tone: meta.tone === 'warn' ? 'warn' : 'info',
      text: alert.message,
      chapter: 'rtm',
      action: 'Corrigir',
    });
  });
  if (alerts.length > SHOWN_PER_SOURCE) {
    add({
      id: 'journey-more',
      icon: '⚖️',
      tone: 'info',
      text: `Mais ${plural(alerts.length - SHOWN_PER_SOURCE, 'alerta', 'alertas')} no equilíbrio da jornada.`,
      chapter: 'rtm',
      action: 'Ver jornada',
    });
  }

  const order = { alert: 0, warn: 1, info: 2 };
  // o que falta para começar (SMART, EAP) vem antes de tudo
  const setup = new Set(['smart', 'wbs']);
  return items.sort(
    (a, b) => Number(setup.has(b.id)) - Number(setup.has(a.id)) || order[a.tone] - order[b.tone],
  );
}
