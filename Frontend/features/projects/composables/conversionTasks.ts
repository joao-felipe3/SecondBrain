// Contas do detalhamento de uma onda (sem tela): somar e podar as missões geradas, juntar as repetidas, medir o
// desvio contra as horas previstas e montar o texto de confirmação do salvamento. Usado por
// `InteractiveConversionDialog.vue`.
import type { TaskLike } from '~/models/Task';

/** Cada pomodoro vale meia hora. */
export function summarizeTasks(tasks: TaskLike[]) {
  const pomodoros = tasks.reduce((sum, t) => sum + (t.pomodorosPlanned || 1), 0);
  return { pomodoros, hours: pomodoros * 0.5 };
}

export function roundToHalfHour(hours: number) {
  return Math.max(0, Math.round(hours * 2) / 2);
}

/** Tira pomodoros (e, por fim, tarefas inteiras) dos itens de menor prioridade até caber no alvo. */
export function pruneByPriority<T extends TaskLike>(tasks: T[], targetPomodoros: number) {
  const working = [...tasks].map((t) => ({ ...t }));
  working.sort((a, b) => {
    const pa = Number(a.priority) || 4;
    const pb = Number(b.priority) || 4;
    if (pa !== pb) return pb - pa;
    return (Number(b.pomodorosPlanned) || 1) - (Number(a.pomodorosPlanned) || 1);
  });
  let total = summarizeTasks(working).pomodoros;
  if (total <= targetPomodoros) return { tasks: working, changed: false, reason: 'Dentro do orcamento' };
  let idx = 0;
  while (total > targetPomodoros && working.length > 0) {
    const task = working[idx % working.length]!;
    const pomodoros = task.pomodorosPlanned || 1;
    if (pomodoros > 1) {
      task.pomodorosPlanned = pomodoros - 1;
      total -= 1;
      idx++;
      continue;
    }
    if (working.length > 1) {
      total -= pomodoros;
      working.splice(idx % working.length, 1);
    } else break;
  }
  return { tasks: working, changed: true, reason: 'Podado pelas menores prioridades' };
}

/** Chave para reconhecer a mesma missão escrita de jeitos diferentes (acento, caixa, "(1/3)", lições do Duolingo). */
export function normalizeTaskKey(name: string): string {
  const raw = String(name || '')
    .trim()
    .toLowerCase();
  const hasDuolingo = /\bduolingo\b/.test(raw);
  if (hasDuolingo) {
    const r = raw.match(/li[c][o]es\s*(\d+)\s*[-]\s*(\d+)/i);
    if (r) return `duolingo:lessons:${r[1]}-${r[2]}`;
    const u = raw.match(/unidade\s*(\d+)/i);
    if (u) return `duolingo:unit:${u[1]}`;
    const g = raw.match(/\b(\d+)\s*li[c][o]es\b/i);
    if (g) return `duolingo:lessons:count:${g[1]}`;
  }
  return raw
    .replace(/\(\s*\d+\s*\/\s*\d+\s*\)\s*$/g, '')
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Junta as repetidas numa só, ficando com a maior prioridade, os maiores pomodoros (até 6) e o tipo mais forte. */
export function dedupeRepeatedTasks<T extends TaskLike>(tasks: T[]) {
  const kept: T[] = [];
  const byKey = new Map<string, T>();
  let removed = 0;
  const rankType = (type: unknown) =>
    (({ practice: 5, produce: 4, test: 3, consolidate: 2, prepare: 1 }) as Record<string, number>)[
      String(type || '')
        .trim()
        .toLowerCase()
    ] ?? 0;
  for (const t of tasks || []) {
    const key = normalizeTaskKey(String(t?.name || ''));
    if (!key) {
      kept.push(t);
      continue;
    }
    const existing = byKey.get(key);
    if (!existing) {
      const clone = { ...t };
      byKey.set(key, clone);
      kept.push(clone);
      continue;
    }
    removed += 1;
    if (Number(t?.priority ?? 4) < Number(existing?.priority ?? 4)) existing.priority = t.priority;
    existing.pomodorosPlanned = Math.max(
      1,
      Math.min(6, Math.max(Number(existing?.pomodorosPlanned ?? 1), Number(t?.pomodorosPlanned ?? 1))),
    );
    if (rankType(t?.microTaskType) > rankType(existing?.microTaskType))
      existing.microTaskType = t?.microTaskType;
  }
  return { tasks: kept, removed };
}

/**
 * Resultado de geração com a lista de missões trocada: refaz horas e pomodoros. `dedupeRemoved` só entra no
 * resultado quando informado.
 */
export function withTasks<R extends object, T extends TaskLike>(
  result: R,
  tasks: T[],
  dedupeRemoved?: number,
) {
  const summary = summarizeTasks(tasks);
  return {
    ...result,
    tasks,
    generatedHours: summary.hours,
    pomodorosGenerated: summary.pomodoros,
    ...(dedupeRemoved === undefined ? {} : { dedupeRemoved }),
  };
}

/** Quanto as horas geradas passam (ou ficam abaixo) das previstas, em %. */
export function differencePct(budgetHours: number, generatedHours: number): number {
  return budgetHours > 0 ? ((generatedHours - budgetHours) / budgetHours) * 100 : 0;
}

export function differenceClassFor(pct: number): string {
  if (pct > 50) return 'text-error font-weight-bold text-h6';
  if (pct > 20) return 'text-error font-weight-bold';
  if (pct > 10) return 'text-warning';
  if (pct < -10) return 'text-info';
  return 'text-success';
}

export function budgetAlertTypeFor(pct: number): 'error' | 'warning' | 'info' {
  if (pct > 50) return 'error';
  if (pct > 20) return 'warning';
  return 'info';
}

/** Texto da pergunta "Salvar N missões?": orçamento, horas aprovadas e diferença, com aviso acima de 20%. */
export function buildSaveConfirmation(budgetHours: number, approvedHours: number): string {
  const exceeded = approvedHours - budgetHours;
  const pct = budgetHours > 0 ? (exceeded / budgetHours) * 100 : 0;
  return [
    `Orçamento da WBS: ${budgetHours.toFixed(1)}h`,
    `Horas aprovadas: ${approvedHours.toFixed(1)}h`,
    `Diferença: ${exceeded >= 0 ? '+' : ''}${exceeded.toFixed(1)}h (${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%)`,
    pct > 20 ? '\nAtenção: o orçamento foi bastante ultrapassado.' : '',
  ]
    .join('\n')
    .trim();
}
