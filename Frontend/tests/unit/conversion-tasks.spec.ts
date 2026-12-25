import { describe, expect, it } from 'vitest';
import {
  budgetAlertTypeFor,
  buildSaveConfirmation,
  dedupeRepeatedTasks,
  differenceClassFor,
  differencePct,
  normalizeTaskKey,
  pruneByPriority,
  roundToHalfHour,
  summarizeTasks,
  withTasks,
} from '~/features/projects/composables/conversionTasks';
import type { TaskLike } from '~/models/Task';

const t = (name: string, pomodoros: number, priority = 2) => ({
  name,
  pomodorosPlanned: pomodoros,
  priority,
});

describe('conversionTasks', () => {
  it('cada pomodoro vale meia hora, e tarefa sem pomodoros conta como um', () => {
    expect(summarizeTasks([t('a', 2), { name: 'b' }])).toEqual({ pomodoros: 3, hours: 1.5 });
    expect(summarizeTasks([])).toEqual({ pomodoros: 0, hours: 0 });
  });

  it('arredonda para meia hora e nunca fica negativo', () => {
    expect(roundToHalfHour(7.3)).toBe(7.5);
    expect(roundToHalfHour(7.2)).toBe(7);
    expect(roundToHalfHour(-4)).toBe(0);
  });

  it('chave de comparação ignora acento, caixa, pontuação e o sufixo (1/3)', () => {
    expect(normalizeTaskKey('  Revisão: Capítulo (1/3) ')).toBe('revisao capitulo');
    // chaves especiais do Duolingo só valem sem acento; com "lições" cai na chave genérica
    expect(normalizeTaskKey('Duolingo - licoes 3-5')).toBe('duolingo:lessons:3-5');
    expect(normalizeTaskKey('Duolingo unidade 7')).toBe('duolingo:unit:7');
    expect(normalizeTaskKey('Duolingo 12 licoes')).toBe('duolingo:lessons:count:12');
    expect(normalizeTaskKey('Duolingo lições 3-5')).toBe('duolingo licoes 3 5');
    expect(normalizeTaskKey('')).toBe('');
  });

  it('juntar repetidas limita os pomodoros a 6 e guarda tarefas sem nome', () => {
    const { tasks, removed } = dedupeRepeatedTasks<TaskLike>([
      t('Igual', 5),
      t('igual', 8),
      { name: '' },
    ]);
    expect(removed).toBe(1);
    expect(tasks).toHaveLength(2);
    expect(tasks[0]!.pomodorosPlanned).toBe(6);
  });

  it('não mexe nas tarefas originais ao juntar', () => {
    const original = [t('Igual', 1, 3), t('igual', 2, 1)];
    dedupeRepeatedTasks(original);
    expect(original[0]).toEqual(t('Igual', 1, 3));
  });

  it('a poda começa pelas tarefas de maior número de prioridade e, empatando, pelas maiores', () => {
    const { tasks, changed } = pruneByPriority(
      [t('p1', 2, 1), t('p4 curta', 1, 4), t('p4 longa', 3, 4)],
      99,
    );
    expect(changed).toBe(false);
    expect(tasks.map((x) => x.name)).toEqual(['p4 longa', 'p4 curta', 'p1']);
  });

  it('podar tira pomodoros até caber no alvo, sem alterar a lista recebida', () => {
    const input = [t('a', 3, 4), t('b', 3, 1)];
    const { tasks, changed } = pruneByPriority(input, 4);
    expect(changed).toBe(true);
    expect(summarizeTasks(tasks).pomodoros).toBeLessThanOrEqual(4);
    expect(input.map((x) => x.pomodorosPlanned)).toEqual([3, 3]);
  });

  it('withTasks refaz horas e pomodoros; dedupeRemoved só entra quando informado', () => {
    const base = { generatedHours: 9, dedupeRemoved: 2, other: 'x' };
    const kept = withTasks(base, [t('a', 2)]);
    expect(kept).toMatchObject({
      generatedHours: 1,
      pomodorosGenerated: 2,
      dedupeRemoved: 2,
      other: 'x',
    });
    expect(withTasks(base, [t('a', 2)], 5).dedupeRemoved).toBe(5);
  });

  it('desvio, cor e tipo de alerta mudam nos limites 10, 20 e 50', () => {
    expect(differencePct(10, 15)).toBe(50);
    expect(differencePct(0, 15)).toBe(0);
    expect([-11, -10, 10, 11, 20, 21, 50, 51].map(differenceClassFor)).toEqual([
      'text-info',
      'text-success',
      'text-success',
      'text-warning',
      'text-warning',
      'text-error font-weight-bold',
      'text-error font-weight-bold',
      'text-error font-weight-bold text-h6',
    ]);
    expect([20, 21, 50, 51].map(budgetAlertTypeFor)).toEqual(['info', 'warning', 'warning', 'error']);
  });

  it('a confirmação mostra o sinal da diferença e só avisa acima de 20%', () => {
    expect(buildSaveConfirmation(10, 12)).toBe(
      'Orçamento da WBS: 10.0h\nHoras aprovadas: 12.0h\nDiferença: +2.0h (+20%)',
    );
    expect(buildSaveConfirmation(10, 12.5)).toContain('Atenção');
    expect(buildSaveConfirmation(10, 5)).toContain('Diferença: -5.0h (-50%)');
    expect(buildSaveConfirmation(0, 3)).toContain('(+0%)');
  });
});
