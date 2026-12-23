import { plannedMinutesOf, rankedAnswers, totalsOf } from '@src/evolution/rules/tasks.util';

describe('regras da aba Tarefas', () => {
  it('soma o previsto e o real, e conta as que ficaram perto', () => {
    const totals = totalsOf([
      { planned: 60, actual: 75 }, // no limite
      { planned: 60, actual: 45 }, // no limite, para menos
      { planned: 30, actual: 60 },
    ]);
    expect(totals).toEqual({ tasks: 3, close: 2, planned: 150, actual: 180 });
  });

  it('usa o tempo do PERT, depois os pomodoros, e não inventa previsão', () => {
    expect(plannedMinutesOf({ pertExpectedMinutes: 40, pomodorosPlanned: 3 }, 25)).toBe(40);
    expect(plannedMinutesOf({ pomodorosPlanned: 3 }, 25)).toBe(75);
    expect(plannedMinutesOf({ pomodorosPlanned: 0 }, 25)).toBeNull();
  });

  it('põe a resposta mais comum na frente e ignora as em branco', () => {
    expect(rankedAnswers(['fatigue', null, 'unclear', undefined, 'unclear'])).toEqual([
      { id: 'unclear', count: 2 },
      { id: 'fatigue', count: 1 },
    ]);
  });
});
