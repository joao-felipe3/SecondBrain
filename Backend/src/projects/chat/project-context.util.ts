/** O estado do projeto em texto curto, para a IA conversar sobre ele. Funções puras. */
import type { WBSNodeDto } from '../dto/wbs.dto';
import { describeSavedSmart } from '../agent/steps/saved-smart.util';
import type { RiskBoard } from '../services/execution/risk-response.service';
import { reviewPackages } from '../services/review/plan-review.util';
import type { PaceForecast } from '../services/strategy/utils/pace.util';

const MAX_PACKAGES = 40;
const MAX_RISKS = 12;
const MAX_RESEARCH_CHARS = 700;

export interface ProjectContextInput {
  name: string;
  description?: string;
  smart?: object | null;
  tree?: WBSNodeDto[] | null;
  forecast?: PaceForecast | null;
  risks?: RiskBoard | null;
  research?: Array<{ kind: string; text: string }> | null;
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

function paceLines(f: PaceForecast): string {
  const lines = [
    `Horas: ${f.doneHours} feitas de ${f.totalHours}; faltam ${f.remainingHours}.`,
    `Por semana: ${f.weeklyPlanned} planejadas; ritmo recente: ${f.weeklyActual ?? 'sem registro'}.`,
    `Situação do prazo: ${f.status}.`,
  ];
  if (f.requiredWeekly) lines.push(`Para cumprir o prazo: ${f.requiredWeekly} h por semana.`);
  if (f.currentWave) {
    lines.push(`Onda atual: ${f.currentWave.waveNumber}, atraso de ${f.currentWave.delayDays} dia(s).`);
  }
  return lines.join('\n');
}

export function describeProject(input: ProjectContextInput): string {
  const blocks = [`Nome: ${input.name}`];
  if (input.description) blocks.push(`Descrição: ${clip(input.description, 800)}`);
  const smart = input.smart ? describeSavedSmart(input.smart) : '';
  if (smart) blocks.push(`OBJETIVO SMART\n${clip(smart, 2000)}`);

  const packages = reviewPackages(input.tree ?? [], new Map());
  if (packages.length) {
    const shown = packages.slice(0, MAX_PACKAGES).map((p) => `- ${p.path} (${p.hours} h)`);
    if (packages.length > MAX_PACKAGES) shown.push(`- … e mais ${packages.length - MAX_PACKAGES}`);
    blocks.push(`PACOTES DA EAP\n${shown.join('\n')}`);
  }
  if (input.forecast) blocks.push(`RITMO E PRAZO\n${paceLines(input.forecast)}`);

  const risks = (input.risks?.items ?? []).filter((i) => i.bucket !== 'closed');
  if (risks.length) {
    const lines = risks
      .slice(0, MAX_RISKS)
      .map(({ risk, bucket }) => `- ${clip(risk.description, 200)} [${bucket}]`);
    blocks.push(`RISCOS ABERTOS\n${lines.join('\n')}`);
  }
  for (const item of input.research ?? []) {
    blocks.push(`PESQUISA NA WEB JÁ FEITA (${item.kind})\n${clip(item.text, MAX_RESEARCH_CHARS)}`);
  }
  return blocks.join('\n\n');
}
