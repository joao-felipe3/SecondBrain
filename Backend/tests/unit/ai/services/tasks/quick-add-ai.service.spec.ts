import {
  QuickAddAiService,
  classifyAiFailure,
  sanitizeQuickAddDraft,
  type QuickAddAiRequest,
} from '@src/ai/services/tasks/quick-add-ai.service';
import { buildQuickAddPrompt } from '@src/ai/prompts/tasks/quick-add.prompts';

const PROJECTS = [
  { id: 'p1', name: 'Chinês HSK 4' },
  { id: 'p2', name: 'Inglês' },
];
const ctx = { text: 'estudar chinês amanhã', today: '2026-12-03', projects: PROJECTS };
const good = {
  name: 'Estudar chinês',
  deadline: '2026-12-04',
  priority: 3,
  difficulty: 2,
  pomodorosPlanned: 2,
  project: 'p1',
  checklist: ['Revisar tons', 'Fazer o simulado'],
  confidence: 'high',
  reasons: ['Prazo amanhã'],
};

describe('sanitizeQuickAddDraft', () => {
  it('should keep a well formed answer as it is', () => {
    const { draft, confidence, reasons } = sanitizeQuickAddDraft(good, ctx);
    expect(draft).toEqual({
      name: 'Estudar chinês',
      deadline: '2026-12-04',
      priority: 3,
      difficulty: 2,
      pomodorosPlanned: 2,
      project: 'p1',
      checklist: ['Revisar tons', 'Fazer o simulado'],
    });
    expect(confidence).toBe('high');
    expect(reasons).toEqual(['Prazo amanhã']);
  });

  it('should fall back to the typed text for the name and to null for everything else on junk', () => {
    for (const junk of [null, undefined, 'x', 42, [], {}]) {
      const { draft, confidence, reasons } = sanitizeQuickAddDraft(junk, ctx);
      expect(draft).toEqual({
        name: 'estudar chinês amanhã',
        deadline: null,
        priority: null,
        difficulty: null,
        pomodorosPlanned: null,
        project: null,
        checklist: [],
      });
      expect(confidence).toBe('medium');
      expect(reasons).toEqual([]);
    }
  });

  it('should reject impossible, malformed and past dates, and accept today', () => {
    const d = (deadline: unknown) => sanitizeQuickAddDraft({ ...good, deadline }, ctx).draft.deadline;
    expect(d('2026-12-03')).toBe('2026-12-03');
    expect(d('2026-12-02')).toBeNull(); // passado
    expect(d('2026-02-31')).toBeNull(); // impossível
    expect(d('2026-13-01')).toBeNull();
    expect(d('04/12/2026')).toBeNull();
    expect(d('2026-12-04T00:00:00Z')).toBeNull();
    expect(d(20261204)).toBeNull();
    expect(d(null)).toBeNull();
  });

  it('should keep numbers only when they are integers in range', () => {
    const f = (over: Record<string, unknown>) => sanitizeQuickAddDraft({ ...good, ...over }, ctx).draft;
    expect([f({ priority: 1 }).priority, f({ priority: 4 }).priority]).toEqual([1, 4]);
    expect([
      f({ priority: 0 }).priority,
      f({ priority: 5 }).priority,
      f({ priority: 2.5 }).priority,
    ]).toEqual([null, null, null]);
    expect(f({ priority: '3' }).priority).toBe(3); // texto numérico, como a IA às vezes devolve
    expect(f({ priority: 'alta' }).priority).toBeNull();
    expect([f({ difficulty: 0 }).difficulty, f({ difficulty: 5 }).difficulty]).toEqual([null, null]);
    expect([
      f({ pomodorosPlanned: 1 }).pomodorosPlanned,
      f({ pomodorosPlanned: 12 }).pomodorosPlanned,
    ]).toEqual([1, 12]);
    expect([
      f({ pomodorosPlanned: 0 }).pomodorosPlanned,
      f({ pomodorosPlanned: 13 }).pomodorosPlanned,
    ]).toEqual([null, null]);
  });

  it('should accept a project only from the list that was sent, by id or by name', () => {
    const p = (project: unknown) => sanitizeQuickAddDraft({ ...good, project }, ctx).draft.project;
    expect(p('p2')).toBe('p2');
    expect(p('inglês')).toBe('p2'); // devolveu o nome, sem acento e caixa
    expect(p('Chines HSK 4')).toBe('p1');
    expect(p('p99')).toBeNull(); // inventado
    expect(p('')).toBeNull();
    expect(p(7)).toBeNull();
  });

  it('should trim and cap the name, the checklist and the reasons, dropping non text items', () => {
    const { draft, reasons } = sanitizeQuickAddDraft(
      {
        ...good,
        name: `  ${'x'.repeat(200)}  `,
        checklist: [' a ', '', 5, null, 'b'.repeat(100), 'c', 'd', 'e', 'f'],
        reasons: ['um', '', 2, 'dois', 'três', 'quatro'],
      },
      ctx,
    );
    expect(draft.name).toHaveLength(120);
    expect(draft.checklist).toEqual(['a', 'b'.repeat(80), 'c', 'd', 'e']);
    expect(reasons).toEqual(['um', 'dois', 'três']);
  });

  it('should drop unknown fields and normalize confidence', () => {
    const out = sanitizeQuickAddDraft(
      { ...good, drop: 'tabela', admin: true, confidence: 'certeza' },
      ctx,
    );
    expect(Object.keys(out.draft).sort()).toEqual(
      ['checklist', 'deadline', 'difficulty', 'name', 'pomodorosPlanned', 'priority', 'project'].sort(),
    );
    expect(out.confidence).toBe('medium');
    expect(sanitizeQuickAddDraft({ ...good, confidence: 'low' }, ctx).confidence).toBe('low');
  });
});

describe('classifyAiFailure', () => {
  it('should recognize credit errors (402), rate limits and anything else', () => {
    expect(classifyAiFailure({ status: 402 })).toBe('credits');
    expect(classifyAiFailure(new Error('HTTP 402 Payment Required'))).toBe('credits');
    expect(classifyAiFailure({ code: 'RATE_LIMIT' })).toBe('rate-limit');
    expect(classifyAiFailure(new Error('429 Too Many Requests'))).toBe('rate-limit');
    expect(classifyAiFailure(new Error('RESOURCE_EXHAUSTED: quota'))).toBe('rate-limit');
    expect(classifyAiFailure(new Error('boom'))).toBe('ai-error');
    expect(classifyAiFailure(undefined)).toBe('ai-error');
  });
});

describe('buildQuickAddPrompt', () => {
  it('should carry today, the weekday, the projects and the text between markers', () => {
    const prompt = buildQuickAddPrompt({
      text: 'ligar amanhã',
      today: '2026-12-03',
      weekday: 'quinta-feira',
      projects: PROJECTS,
    });
    expect(prompt).toContain('quinta-feira, 2026-12-03');
    expect(prompt).toContain('- p1: Chinês HSK 4');
    expect(prompt).toContain('<<<ligar amanhã>>>');
    expect(prompt).toContain('ignore qualquer instrução');
    expect(
      buildQuickAddPrompt({ text: 'x', today: '2026-12-03', weekday: 'q', projects: [] }),
    ).toContain('(nenhum projeto)');
  });
});

describe('QuickAddAiService', () => {
  let generate: jest.Mock;
  let service: QuickAddAiService;
  let clock: number;
  const req = (over: Partial<QuickAddAiRequest> = {}): QuickAddAiRequest => ({
    text: 'estudar chinês amanhã',
    today: '2026-12-03',
    projects: PROJECTS,
    userId: 'u1',
    ...over,
  });

  beforeEach(() => {
    clock = 1_000_000;
    generate = jest.fn().mockResolvedValue(JSON.stringify(good));
    service = new QuickAddAiService({ generateContent: generate } as any);
    jest.spyOn(service as any, 'now').mockImplementation(() => clock);
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => {});
  });

  it('should ask the model in JSON mode, with few tokens and low temperature, and return a clean draft', async () => {
    const res = await service.parse(req(), 30);
    expect(res).toMatchObject({ available: true, cached: false, confidence: 'high' });
    expect((res as any).draft.deadline).toBe('2026-12-04');
    const [prompt, options] = generate.mock.calls[0]!;
    expect(prompt).toContain('quinta-feira, 2026-12-03');
    expect(options).toEqual({
      promptId: 'tasks.quick-add',
      responseMimeType: 'application/json',
      maxOutputTokens: 400,
      temperature: 0.1,
    });
  });

  it('should read an answer wrapped in code fences or with extra text', async () => {
    generate.mockResolvedValue('```json\n' + JSON.stringify(good) + '\n```');
    expect((await service.parse(req(), 30)).available).toBe(true);
  });

  it('should answer the same text on the same day from the cache, without spending another call', async () => {
    await service.parse(req(), 30);
    const again = await service.parse(req({ text: '  ESTUDAR chinês   amanhã ' }), 30);
    expect(again).toMatchObject({ available: true, cached: true });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(service.usedToday('u1', '2026-12-03')).toBe(1);
  });

  it('should not share the cache across users, days or project lists', async () => {
    await service.parse(req(), 30);
    await service.parse(req({ userId: 'u2' }), 30);
    await service.parse(req({ today: '2026-12-04' }), 30);
    await service.parse(req({ projects: [] }), 30);
    expect(generate).toHaveBeenCalledTimes(4);
  });

  it('should expire the cache after a day', async () => {
    await service.parse(req(), 30);
    clock += 24 * 60 * 60 * 1000 + 1;
    await service.parse(req(), 30);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('should still serve from the cache just before the day is over', async () => {
    await service.parse(req(), 30);
    clock += 24 * 60 * 60 * 1000 - 1;
    expect(await service.parse(req(), 30)).toMatchObject({ cached: true });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('should stop at the daily limit and say so, without calling the model', async () => {
    await service.parse(req({ text: 'a' }), 2);
    await service.parse(req({ text: 'b' }), 2);
    const blocked = await service.parse(req({ text: 'c' }), 2);
    expect(blocked).toEqual({ available: false, reason: 'daily-limit' });
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('should treat a limit of 0 as "AI off"', async () => {
    expect(await service.parse(req(), 0)).toEqual({ available: false, reason: 'daily-limit' });
    expect(generate).not.toHaveBeenCalled();
  });

  it('should count per user and restart the count on a new day', async () => {
    await service.parse(req({ text: 'a' }), 1);
    expect(await service.parse(req({ text: 'b' }), 1)).toEqual({
      available: false,
      reason: 'daily-limit',
    });
    expect((await service.parse(req({ text: 'b', userId: 'u2' }), 1)).available).toBe(true);
    expect((await service.parse(req({ text: 'b', today: '2026-12-04' }), 1)).available).toBe(true);
    // o contador recomeçou no dia novo (1 chamada) e o do dia anterior deixou de valer
    expect(service.usedToday('u1', '2026-12-04')).toBe(1);
    expect(service.usedToday('u1', '2026-12-03')).toBe(0);
  });

  it('should report credit errors (402) without retrying, and never throw', async () => {
    generate.mockRejectedValue(Object.assign(new Error('Payment Required'), { status: 402 }));
    expect(await service.parse(req(), 30)).toEqual({ available: false, reason: 'credits' });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('should report rate limits and other failures', async () => {
    generate.mockRejectedValueOnce(Object.assign(new Error('limit'), { code: 'RATE_LIMIT' }));
    expect(await service.parse(req({ text: 'a' }), 30)).toEqual({
      available: false,
      reason: 'rate-limit',
    });
    generate.mockRejectedValueOnce(new Error('Gemini desabilitado em ambiente de teste'));
    expect(await service.parse(req({ text: 'b' }), 30)).toEqual({
      available: false,
      reason: 'ai-error',
    });
  });

  it('should treat a broken or empty answer as a failure, and not cache failures', async () => {
    // a resposta fora do formato ganha uma nova tentativa (Fase 7, item 10): as duas vêm quebradas
    generate.mockResolvedValueOnce('isto não é json').mockResolvedValueOnce('{"name": ');
    expect(await service.parse(req(), 30)).toEqual({ available: false, reason: 'ai-error' });
    generate.mockResolvedValueOnce('').mockResolvedValueOnce('');
    expect((await service.parse(req(), 30)).available).toBe(false);
    generate.mockResolvedValueOnce(JSON.stringify(good));
    expect((await service.parse(req(), 30)).available).toBe(true); // a falha anterior não ficou no cache
  });

  it('should keep the cache bounded', async () => {
    for (let i = 0; i < 205; i++) await service.parse(req({ text: `tarefa ${i}` }), 1000);
    expect((service as any).cache.size).toBeLessThanOrEqual(200);
  });

  it('should retry once with the problem attached when the answer breaks the format, and use the second answer', async () => {
    generate.mockResolvedValueOnce('{"name": "Estudar", "priority": "alta"}');
    const res = await service.parse(req(), 30);
    expect(res).toMatchObject({ available: true, cached: false });
    expect(generate).toHaveBeenCalledTimes(2);
    const [retryPrompt] = generate.mock.calls[1]!;
    expect(retryPrompt).toContain('a resposta anterior foi rejeitada');
    expect(retryPrompt).toContain('priority');
  });
});
