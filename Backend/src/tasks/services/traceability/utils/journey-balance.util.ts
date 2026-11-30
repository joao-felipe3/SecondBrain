/**
 * "Equilíbrio da Jornada": a jornada está distribuída no tempo? Para uma pessoa só, "100% coberto
 * pela WBS" diz pouco; o que salva um projeto longo é perceber cedo que uma parte da meta (ex.: um
 * hábito de conversação) só começa dezenas de ondas depois, ou fica meses parada.
 *
 * A partir dos pacotes de cada item (próprios + herdados, ver rtm-scope.util.ts) e das fatias das
 * ondas: linha do tempo por item (horas por onda), progresso em horas e alertas. Funções puras.
 */

import { JourneyKind } from '../../../schemas/requirement.schema';
import { ScopePackage, ScopeTask, horizonWaveNumbers } from './rtm-scope.util';

/** Hábito "começa tarde" quando a 1ª onda com trabalho passa da onda atual + este valor */
export const LATE_HABIT_WAVES = 2;
/** Buraco longo: mais que este número de ondas seguidas sem trabalho num item já iniciado */
export const LONG_GAP_WAVES = 4;
/** Quantos nomes de pacotes órfãos citamos no alerta */
const ORPHAN_NAMES_SHOWN = 3;

export interface BalanceWave {
  waveNumber: number;
  status: 'planned' | 'active' | 'completed';
  slices: Array<{ wbsNodeId: string; hours: number }>;
}

export interface BalanceItem {
  id: string;
  description: string;
  kind: JourneyKind;
  /** pacotes do item e dos descendentes */
  packageIds: string[];
}

export interface BalanceTask extends ScopeTask {
  hours: number;
}

export interface JourneyItemBalance {
  id: string;
  /** horas planejadas por onda (só as ondas com trabalho) */
  timeline: Array<{ waveNumber: number; hours: number }>;
  firstWave: number | null;
  lastWave: number | null;
  plannedHours: number;
  doneHours: number;
  /** trechos de ondas seguidas sem trabalho entre a primeira e a última onda do item */
  gaps: Array<{ from: number; to: number }>;
}

export type BalanceAlertKind = 'late_habit' | 'long_gap' | 'orphan_packages' | 'unscoped';

export interface BalanceAlert {
  kind: BalanceAlertKind;
  message: string;
  itemId?: string;
  packageIds?: string[];
  waveNumber?: number;
}

export interface JourneyBalance {
  currentWave: number | null;
  waveNumbers: number[];
  items: JourneyItemBalance[];
  alerts: BalanceAlert[];
  orphanPackages: Array<{ id: string; name: string; hours: number }>;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Mesma estimativa usada no resto do app: PERT → pomodoros → 1 h */
export function taskHours(task: { pertExpectedMinutes?: number; pomodorosPlanned?: number }): number {
  if (typeof task.pertExpectedMinutes === 'number' && task.pertExpectedMinutes > 0) {
    return task.pertExpectedMinutes / 60;
  }
  if (typeof task.pomodorosPlanned === 'number' && task.pomodorosPlanned > 0) {
    return task.pomodorosPlanned * 0.5;
  }
  return 1;
}

const short = (text: string, max = 60) => {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

export function buildJourneyBalance(input: {
  items: BalanceItem[];
  packages: ScopePackage[];
  waves: BalanceWave[];
  tasks: BalanceTask[];
  /** sessões registradas à mão num pacote: também contam como feito */
  sessions?: Array<{ packageId: string; hours: number }>;
}): JourneyBalance {
  const { items, packages, tasks } = input;
  const waves = [...input.waves].sort((a, b) => a.waveNumber - b.waveNumber);
  const waveNumbers = waves.map((w) => w.waveNumber);
  const currentWave = horizonWaveNumbers(waves.map((w) => ({ ...w, slices: [] })))[0] ?? null;
  const packageById = new Map(packages.map((p) => [p.id, p]));

  // horas planejadas de cada pacote em cada onda
  const hoursByPackageWave = new Map<string, Map<number, number>>();
  for (const w of waves) {
    for (const s of w.slices) {
      const id = String(s.wbsNodeId);
      const perWave = hoursByPackageWave.get(id) ?? new Map<number, number>();
      perWave.set(w.waveNumber, (perWave.get(w.waveNumber) ?? 0) + (Number(s.hours) || 0));
      hoursByPackageWave.set(id, perWave);
    }
  }
  const doneByPackage = new Map<string, number>();
  for (const t of tasks) {
    if (!t.isConcluded || !t.parentWbsNodeId) continue;
    const id = String(t.parentWbsNodeId);
    doneByPackage.set(id, (doneByPackage.get(id) ?? 0) + t.hours);
  }
  for (const s of input.sessions ?? []) {
    doneByPackage.set(s.packageId, (doneByPackage.get(s.packageId) ?? 0) + s.hours);
  }

  const balances: JourneyItemBalance[] = items.map((item) => {
    const pkgs = item.packageIds.filter((id) => packageById.has(id));
    const perWave = new Map<number, number>();
    for (const id of pkgs) {
      for (const [n, h] of hoursByPackageWave.get(id) ?? []) perWave.set(n, (perWave.get(n) ?? 0) + h);
    }
    const timeline = [...perWave.entries()]
      .filter(([, h]) => h > 0)
      .sort((a, b) => a[0] - b[0])
      .map(([waveNumber, hours]) => ({ waveNumber, hours: round1(hours) }));
    const firstWave = timeline[0]?.waveNumber ?? null;
    const lastWave = timeline[timeline.length - 1]?.waveNumber ?? null;

    const gaps: Array<{ from: number; to: number }> = [];
    if (firstWave !== null && lastWave !== null) {
      const withWork = new Set(timeline.map((t) => t.waveNumber));
      let runStart: number | null = null;
      for (const n of waveNumbers.filter((x) => x >= firstWave && x <= lastWave)) {
        if (!withWork.has(n)) runStart ??= n;
        else if (runStart !== null) {
          gaps.push({ from: runStart, to: n - 1 });
          runStart = null;
        }
      }
    }

    const plannedHours = pkgs.reduce((s, id) => s + (packageById.get(id)?.estimatedHours ?? 0), 0);
    const doneHours = pkgs.reduce(
      (s, id) =>
        s + Math.min(packageById.get(id)?.estimatedHours ?? Infinity, doneByPackage.get(id) ?? 0),
      0,
    );
    return {
      id: item.id,
      timeline,
      firstWave,
      lastWave,
      plannedHours: round1(plannedHours),
      doneHours: round1(doneHours),
      gaps,
    };
  });

  const alerts: BalanceAlert[] = [];
  const itemById = new Map(items.map((i) => [i.id, i]));

  // (a) hábito que começa tarde
  if (currentWave !== null) {
    for (const b of balances) {
      const item = itemById.get(b.id)!;
      if (item.kind !== 'habit' || b.firstWave === null) continue;
      if (b.firstWave > currentWave + LATE_HABIT_WAVES) {
        alerts.push({
          kind: 'late_habit',
          itemId: b.id,
          packageIds: item.packageIds,
          waveNumber: b.firstWave,
          message: `"${short(item.description)}" só começa na Onda ${b.firstWave} (a atual é a ${currentWave}). Hábitos devem estar presentes desde já.`,
        });
      }
    }
  }

  // (b) buraco longo num item já iniciado
  for (const b of balances) {
    if (b.firstWave === null || currentWave === null || b.firstWave > currentWave) continue;
    const item = itemById.get(b.id)!;
    if (item.kind === 'objective') continue; // o objetivo soma tudo: buracos aparecem nos filhos
    const longest = b.gaps
      .map((g) => ({ ...g, size: waveNumbers.filter((n) => n >= g.from && n <= g.to).length }))
      .filter((g) => g.size > LONG_GAP_WAVES)
      .sort((x, y) => y.size - x.size)[0];
    if (longest) {
      alerts.push({
        kind: 'long_gap',
        itemId: b.id,
        packageIds: item.packageIds,
        waveNumber: longest.from,
        message: `"${short(item.description)}" fica ${longest.size} ondas sem trabalho (Ondas ${longest.from}–${longest.to}). Espalhe um pouco dele nesse intervalo para não perder o ritmo.`,
      });
    }
  }

  // (c) pacotes que não servem a nenhum item da jornada
  const served = new Set(items.flatMap((i) => i.packageIds));
  const orphanPackages = items.length
    ? packages
        .filter((p) => !served.has(p.id))
        .map((p) => ({ id: p.id, name: p.name, hours: round1(p.estimatedHours) }))
    : [];
  if (orphanPackages.length > 0) {
    const names = orphanPackages.slice(0, ORPHAN_NAMES_SHOWN).map((p) => p.name);
    const more = orphanPackages.length - names.length;
    alerts.push({
      kind: 'orphan_packages',
      packageIds: orphanPackages.map((p) => p.id),
      message: `${orphanPackages.length} ${
        orphanPackages.length === 1 ? 'pacote da WBS não serve' : 'pacotes da WBS não servem'
      } a nenhum item da jornada: ${names.join(', ')}${more > 0 ? ` e mais ${more}` : ''}. Vincule a um item ou avalie cortar.`,
    });
  }

  // (d) itens fora do escopo da WBS
  const unscoped = items.filter((i) => i.packageIds.length === 0);
  if (unscoped.length > 0) {
    alerts.push({
      kind: 'unscoped',
      message:
        unscoped.length === 1
          ? `"${short(unscoped[0].description)}" não tem nenhum pacote da WBS: ninguém executa esse item.`
          : `${unscoped.length} itens da jornada não têm nenhum pacote da WBS: ninguém executa esses itens.`,
    });
  }

  return { currentWave, waveNumbers, items: balances, alerts, orphanPackages };
}
