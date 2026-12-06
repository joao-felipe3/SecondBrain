import {
  DayPlanExplainAiService,
  EXPLAIN_MAX_PER_DAY,
  sanitizeExplanation,
  type ExplainRequest,
} from '@src/ai/services/tasks/day-plan-explain-ai.service';
import { buildDayPlanExplainPrompt } from '@src/ai/prompts/tasks/day-plan-explain.prompts';

const TASKS = [
  { id: 'a', name: 'Ler cap. 1', reasons: ['Vence hoje', 'Prioridade alta'] },
  { id: 'b', name: 'Fazer ditado', reasons: ['Vence amanhã'] },
];
const REQ: ExplainRequest = { userId: 'u', today: '2026-12-03', capacityPomodoros: 8, tasks: TASKS };
const answer = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    summary: 'Comece pelo que vence hoje.',
    items: [
      { id: 'a', why: 'Vence hoje e é prioridade alta.' },
      { id: 'b', why: 'Vence amanhã.' },
    ],
    ...over,
  });

class TestService extends DayPlanExplainAiService {
  clock = 1_000;
  protected now() {
    return this.clock;
  }
}

describe('sanitizeExplanation', () => {
  it('mantém só ids do plano, na ordem do plano, com textos cortados', () => {
    const out = sanitizeExplanation(
      {
        summary: `  ${'x'.repeat(400)} `,
        items: [
          { id: 'b', why: 'Vem depois.' },
          { id: 'inventada', why: 'Não existe.' },
          { id: 'a', why: 'y'.repeat(300) },
          { id: 'a', why: 'repetida' },
          { id: 'b', why: '' },
          { why: 'sem id' },
        ],
      },
      TASKS,
    );
    expect(out.summary).toHaveLength(300);
    expect(out.items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(out.items[0].why).toHaveLength(160);
    expect(out.items[1].why).toBe('Vem depois.');
  });

  it('lixo vira vazio', () => {
    for (const junk of [null, undefined, 'x', 42, [], {}]) {
      expect(sanitizeExplanation(junk, TASKS)).toEqual({ summary: '', items: [] });
    }
  });
});

describe('buildDayPlanExplainPrompt', () => {
  it('leva o dia, a capacidade, as tarefas com id e razões, e manda não reordenar', () => {
    const prompt = buildDayPlanExplainPrompt({
      today: '2026-12-03',
      weekday: 'quinta-feira',
      capacityPomodoros: 8,
      tasks: TASKS,
    });
    expect(prompt).toContain('quinta-feira, 2026-12-03');
    expect(prompt).toContain('8 pomodoros');
    expect(prompt).toContain('1. [a] Ler cap. 1 — razões: Vence hoje; Prioridade alta');
    expect(prompt).toContain('NÃO reordene');
  });
});

describe('DayPlanExplainAiService', () => {
  let generate: jest.Mock;
  let service: TestService;

  beforeEach(() => {
    generate = jest.fn().mockResolvedValue(answer());
    service = new TestService({ generateContent: generate } as any);
  });

  it('explica o plano: resumo e uma frase por tarefa; chama a IA em modo JSON, com pouca saída', async () => {
    const result = await service.explain(REQ, true);
    expect(result).toMatchObject({
      available: true,
      cached: false,
      summary: 'Comece pelo que vence hoje.',
      items: [
        { id: 'a', why: 'Vence hoje e é prioridade alta.' },
        { id: 'b', why: 'Vence amanhã.' },
      ],
    });
    const [, options] = generate.mock.calls[0]!;
    expect(options).toMatchObject({ responseMimeType: 'application/json', temperature: 0.2 });
    expect(options.maxOutputTokens).toBeLessThanOrEqual(600);
  });

  it('sem tarefas não chama a IA', async () => {
    expect(await service.explain({ ...REQ, tasks: [] }, true)).toEqual({
      available: false,
      reason: 'no-tasks',
    });
    expect(generate).not.toHaveBeenCalled();
  });

  it('só as 5 primeiras tarefas vão para a IA', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, name: `T${i}`, reasons: [] }));
    await service.explain({ ...REQ, tasks: many }, true);
    const prompt = generate.mock.calls[0]![0] as string;
    expect(prompt).toContain('[t4]');
    expect(prompt).not.toContain('[t5]');
  });

  it('o mesmo plano no mesmo dia vem do cache, sem gastar chamada; depois do prazo do cache, chama de novo', async () => {
    await service.explain(REQ, true);
    const again = await service.explain(REQ, true);
    expect(again).toMatchObject({ available: true, cached: true });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(service.usedToday('u', REQ.today)).toBe(1);

    service.clock += 7 * 60 * 60 * 1000;
    await service.explain(REQ, true);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('plano diferente (outra razão) não usa o cache', async () => {
    await service.explain(REQ, true);
    await service.explain({ ...REQ, tasks: [{ ...TASKS[0], reasons: ['Atrasada'] }] }, true);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('IA desligada nas configurações, ou limite do dia atingido: indisponível, sem chamar', async () => {
    expect(await service.explain(REQ, false)).toEqual({ available: false, reason: 'daily-limit' });
    expect(generate).not.toHaveBeenCalled();

    for (let i = 0; i < EXPLAIN_MAX_PER_DAY; i++) {
      await service.explain({ ...REQ, tasks: [{ id: `x${i}`, name: 'N', reasons: [] }] }, true);
    }
    expect(generate).toHaveBeenCalledTimes(EXPLAIN_MAX_PER_DAY);
    expect(
      await service.explain({ ...REQ, tasks: [{ id: 'novo', name: 'N', reasons: [] }] }, true),
    ).toEqual({
      available: false,
      reason: 'daily-limit',
    });
    // outro dia, a contagem zera
    expect(
      await service.explain(
        { ...REQ, today: '2026-12-04', tasks: [{ id: 'novo', name: 'N', reasons: [] }] },
        true,
      ),
    ).toMatchObject({ available: true });
  });

  it('erro de crédito (402) não é repetido nem contornado; limite de uso e erro comum têm o seu motivo', async () => {
    generate.mockRejectedValueOnce({ status: 402, message: 'Payment Required' });
    expect(await service.explain(REQ, true)).toEqual({ available: false, reason: 'credits' });
    generate.mockRejectedValueOnce({ code: 'RATE_LIMIT' });
    expect(await service.explain({ ...REQ, today: '2026-12-05' }, true)).toEqual({
      available: false,
      reason: 'rate-limit',
    });
    generate.mockRejectedValueOnce(new Error('boom'));
    expect(await service.explain({ ...REQ, today: '2026-12-06' }, true)).toEqual({
      available: false,
      reason: 'ai-error',
    });
    expect(generate).toHaveBeenCalledTimes(3); // uma chamada por falha, nenhuma repetição
  });

  it('Resposta sem JSON na primeira vez ganha uma nova tentativa com o problema anexado, e a segunda resposta vale', async () => {
    generate.mockResolvedValueOnce('isto não é json');
    const result = await service.explain(REQ, true);
    expect(result).toMatchObject({ available: true, cached: false });
    expect(generate).toHaveBeenCalledTimes(2);
    const retryPrompt = generate.mock.calls[1]![0] as string;
    expect(retryPrompt.startsWith(generate.mock.calls[0]![0] as string)).toBe(true);
    expect(retryPrompt.length).toBeGreaterThan((generate.mock.calls[0]![0] as string).length);
  });

  it('resposta sem nada aproveitável (JSON quebrado ou vazio) vira erro da IA e não entra no cache', async () => {
    // formato errado ganha uma nova tentativa: duas respostas ruins seguidas é que viram erro
    generate.mockResolvedValueOnce('isto não é json').mockResolvedValueOnce('continua sem ser json');
    expect(await service.explain(REQ, true)).toEqual({ available: false, reason: 'ai-error' });
    expect(generate).toHaveBeenCalledTimes(2);
    generate.mockResolvedValueOnce(JSON.stringify({ summary: '', items: [{ id: 'zzz', why: 'x' }] }));
    expect(await service.explain({ ...REQ, today: '2026-12-07' }, true)).toEqual({
      available: false,
      reason: 'ai-error',
    });
    generate.mockResolvedValueOnce(answer());
    expect(await service.explain(REQ, true)).toMatchObject({ available: true, cached: false });
  });
});
