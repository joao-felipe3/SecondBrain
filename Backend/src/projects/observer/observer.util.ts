/**
 * O que o observador diz depois que o plano está em andamento: lê o ritmo, os sinais de risco e o mapa de dependências
 * e devolve achados com uma sugestão. Só propõe; nada é gravado. Funções puras, sem banco e sem IA.
 */
import type { RiskBoard } from '../services/execution/risk-response.service';
import type { PaceForecast } from '../services/strategy/utils/pace.util';

export interface ObserverFinding {
  kind: 'pace' | 'risk' | 'dependency';
  level: 'warn' | 'info';
  message: string;
  suggestion: string;
}

const hours = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1).replace('.', ',')}h`;
const short = (text: string) => (text.length > 90 ? `${text.slice(0, 89).trimEnd()}…` : text);

export function paceFindings(forecast: PaceForecast): ObserverFinding[] {
  const findings: ObserverFinding[] = [];
  if (forecast.status === 'late' || forecast.status === 'tight') {
    const late = forecast.status === 'late';
    findings.push({
      kind: 'pace',
      level: late ? 'warn' : 'info',
      message: late
        ? 'No ritmo atual o projeto termina depois do prazo.'
        : 'O prazo está apertado: quase não há folga.',
      suggestion: forecast.requiredWeekly
        ? `Para cumprir o prazo são ${hours(forecast.requiredWeekly)} por semana (o plano prevê ${hours(forecast.weeklyPlanned)}). Aumente as horas, adie o prazo ou reduza o escopo em "Ritmo & Prazo".`
        : 'Reveja o prazo ou o escopo em "Ritmo & Prazo".',
    });
  }
  const wave = forecast.currentWave;
  if (wave && wave.delayDays > 0) {
    findings.push({
      kind: 'pace',
      level: 'warn',
      message: `A Onda ${wave.waveNumber} passou do fim há ${wave.delayDays} dia(s).`,
      suggestion: 'Replaneje as ondas em "Cronograma de Ondas".',
    });
  }
  return findings;
}

export function riskFindings(board: RiskBoard): ObserverFinding[] {
  const findings: ObserverFinding[] = [];
  for (const { risk, reading, bucket } of board.items) {
    if (bucket !== 'triggered' || !reading) continue;
    const happened = reading.state === 'triggered';
    findings.push({
      kind: 'risk',
      level: happened ? 'warn' : 'info',
      message: happened
        ? `Sinal de risco disparado: ${short(risk.description)} (${reading.detail})`
        : `Vale conferir se aconteceu: ${short(risk.description)}`,
      suggestion: 'Responda na página "Riscos".',
    });
  }
  const undecided = board.items.filter((i) => i.bucket === 'decide').length;
  if (undecided > 0) {
    findings.push({
      kind: 'risk',
      level: 'info',
      message: `${undecided} ${undecided === 1 ? 'risco' : 'riscos'} esperando a sua decisão.`,
      suggestion: 'Escolha o que fazer com cada um na página "Riscos".',
    });
  }
  return findings;
}

export function dependencyFindings(
  waves: Array<{ label: string; map: { cycleEdges: number } }>,
): ObserverFinding[] {
  return waves
    .filter((w) => w.map.cycleEdges > 0)
    .map((w) => ({
      kind: 'dependency' as const,
      level: 'warn' as const,
      message: `${w.label}: ${w.map.cycleEdges} ${w.map.cycleEdges === 1 ? 'dependência' : 'dependências'} em círculo, que o mapa ignora.`,
      suggestion: 'Remova uma das ligações em "Mapa de Dependências".',
    }));
}
