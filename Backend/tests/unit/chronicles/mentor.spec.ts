import { Logger } from '@nestjs/common';
import {
  adjustmentOf,
  answerSuggestions,
  formatFocus,
  lighterCapacity,
  localCounsel,
  type MentorWeekStats,
  ruleSuggestion,
  suggestionPatch,
} from '../../../src/chronicles/mentor-counsel';
import { MentorService } from '../../../src/chronicles/mentor.service';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-18T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

const stats = (over: Partial<MentorWeekStats> = {}): MentorWeekStats => ({
  focusMinutes: 200,
  focusSessions: 8,
  interrupted: 1,
  tasksDone: 12,
  overdue: 0,
  streakDays: 4,
  victories: 2,
  ...over,
});

describe('Cena com o Mestre: contas e fala local', () => {
  it('sugere pelos números: prazos estourados, focos quebrados, semana parada, pouco foco', () => {
    expect(ruleSuggestion(stats({ overdue: 4 }))).toEqual({
      kind: 'deadline',
      reason: '4 tarefas passaram do prazo',
    });
    expect(ruleSuggestion(stats({ focusSessions: 6, interrupted: 3 })).kind).toBe('lighter');
    expect(
      ruleSuggestion(stats({ focusMinutes: 0, focusSessions: 0, interrupted: 0, tasksDone: 0 })),
    ).toEqual({
      kind: 'lighter',
      reason: 'a semana ficou parada',
    });
    expect(ruleSuggestion(stats({ focusMinutes: 45 }))).toEqual({
      kind: 'deep-work',
      reason: 'só 45 min de foco na semana',
    });
    expect(ruleSuggestion(stats()).kind).toBe('keep');
  });

  it('cada preset grava os três pesos (um não soma no outro) e o dia leve tira 15%', () => {
    expect(suggestionPatch('deadline', 240)).toEqual({
      planWeightDeadline: 140,
      planWeightPriority: 110,
      planWeightWave: 100,
    });
    expect(suggestionPatch('deep-work', 240)).toEqual({
      planWeightDeadline: 90,
      planWeightPriority: 100,
      planWeightWave: 140,
    });
    expect(suggestionPatch('keep', 240)).toEqual({});
    expect(lighterCapacity(240)).toBe(210);
    expect(lighterCapacity(30)).toBe(30);
    expect(suggestionPatch('lighter', 240)).toEqual({ dailyCapacityMinutes: 210 });
    expect(suggestionPatch('lighter', 30)).toEqual({});
    expect(formatFocus(200)).toBe('3h20');
    expect(formatFocus(120)).toBe('2h');
    expect(formatFocus(45)).toBe('45 min');
  });

  it('a fala local junta o ajuste anterior, os números e o conselho, sem passar da folha', () => {
    const text = localCounsel({
      stats: stats({ overdue: 3 }),
      previous: { entryId: 'm0', adjustment: 'Dormir cedo', outcome: 'partial' },
      suggestion: 'deadline',
      adjustment: 'Menos reuniões',
    });
    expect(text).toBe(
      'Você cumpriu em parte o ajuste da semana passada. Foram 3h20 de foco e 12 tarefas concluídas; ' +
        '3 tarefas passaram do prazo. Nesta semana, deixe os prazos pesarem mais.',
    );
    const keep = localCounsel({
      stats: stats(),
      previous: null,
      suggestion: 'keep',
      adjustment: 'Menos reuniões',
    });
    expect(keep).toBe(
      'Foram 3h20 de foco e 12 tarefas concluídas. Mantenha o ritmo e cumpra: "Menos reuniões".',
    );
  });

  it('oferece 3 respostas prontas por pergunta, tiradas dos números e curtas', () => {
    const late = answerSuggestions(stats({ overdue: 4, focusSessions: 6, interrupted: 4 }));
    expect(late.learned).toEqual([
      'Avisos quebram meu foco',
      'Prometi mais do que cabia',
      'Tarefas curtas fluem',
    ]);
    expect(late.adjustment).toEqual([
      'Fechar prazos atrasados',
      'Silenciar avisos no foco',
      'Planejar no domingo',
    ]);
    const idle = answerSuggestions(
      stats({
        focusMinutes: 0,
        focusSessions: 0,
        interrupted: 0,
        tasksDone: 0,
        streakDays: 0,
        victories: 0,
      }),
    );
    expect(idle.learned[0]).toBe('Sem foco, o dia escapa');
    expect(idle.adjustment[0]).toBe('Uma tarefa curta por dia');
    for (const text of [...late.learned, ...late.adjustment, ...idle.learned, ...idle.adjustment]) {
      expect(text.length).toBeLessThanOrEqual(26);
    }
  });

  it('acha o ajuste prometido nas conversas novas e nas antigas (só texto)', () => {
    expect(adjustmentOf({ metadata: { adjustment: ' Dormir cedo ' } })).toBe('Dormir cedo');
    expect(adjustmentOf({ body: 'Aprendizado: foco curto\nAjuste: Menos reuniões' })).toBe(
      'Menos reuniões',
    );
    expect(adjustmentOf({ body: 'sem ajuste' })).toBeNull();
  });
});

function buildMentor(
  opts: { notes?: Array<Record<string, unknown>>; gemini?: string | Error | Array<string | Error> } = {},
) {
  const notes = [...(opts.notes ?? [])];
  const fromMentor = (note: Record<string, unknown>) =>
    !(note.metadata as { brainDumpId?: string } | undefined)?.brainDumpId;
  const created: Array<Record<string, unknown>> = [];
  const chain = <T>(value: () => T) => ({ exec: async () => value() });
  const entryModel = {
    find: jest.fn((q: Record<string, unknown>) => ({
      sort: () => ({
        limit: () => ({
          lean: () => chain(() => (q['metadata.brainDumpId'] ? notes.filter(fromMentor) : notes)),
        }),
      }),
    })),
    findOne: jest.fn((q: { _id: string }) => ({
      lean: () => chain(() => [...created, ...notes].find((n) => n._id === q._id) ?? null),
    })),
    findOneAndUpdate: jest.fn((q: { _id: string }) => ({
      lean: () =>
        chain(() => {
          const doc = [...created, ...notes].find((n) => n._id === q._id) as
            { metadata: { counsel: { accepted: boolean } } } | undefined;
          if (!doc || doc.metadata.counsel.accepted) return null;
          doc.metadata.counsel.accepted = true;
          return doc;
        }),
    })),
    create: jest.fn(async (doc: Record<string, unknown>) => {
      const saved = { _id: `m${created.length + 1}`, createdAt: NOW, ...doc };
      created.push(saved);
      return saved;
    }),
  };
  const entityModel = { countDocuments: jest.fn(() => chain(() => 2)) };
  const consistency = { settleStreak: jest.fn(async () => ({ current: 4, best: 9 })) };
  const settingsService = {
    getSettings: jest.fn(async () => ({ dailyCapacityMinutes: 240 })),
    updateSettings: jest.fn(async () => ({})),
  };
  const tasks = {
    count: jest.fn(async (c: Record<string, unknown>) => (c.finishedBetween ? 12 : 4)),
  };
  const sessionModel = {
    find: jest.fn(() => ({
      select: () => ({
        lean: () =>
          chain(() => [
            { actualSeconds: 6000, completed: true },
            { actualSeconds: 6000, completed: false },
          ]),
      }),
    })),
  };
  const responses =
    opts.gemini === undefined ? [] : Array.isArray(opts.gemini) ? [...opts.gemini] : [opts.gemini];
  const gemini =
    opts.gemini === undefined
      ? undefined
      : {
          generateContent: jest.fn(async () => {
            const next = responses.length > 1 ? responses.shift()! : responses[0];
            if (next instanceof Error) throw next;
            return next;
          }),
        };
  const service = new MentorService(
    entryModel as never,
    entityModel as never,
    consistency as never,
    settingsService as never,
    tasks as never,
    sessionModel as never,
    gemini as never,
  );
  return { service, created, settingsService, gemini, notes };
}

describe('Cena com o Mestre: serviço', () => {
  const oldNote = {
    _id: 'old',
    kind: 'mentor-note',
    body: 'Aprendizado: foco curto\nAjuste: Menos reuniões',
    createdAt: daysAgo(8),
    metadata: {},
  };

  afterEach(() => {
    delete process.env.MENTOR_AI_ENABLED;
  });

  it('uma nota da Caixa de Descarga não conta como a conversa da semana', async () => {
    const dump = { ...oldNote, _id: 'dump', createdAt: daysAgo(1), metadata: { brainDumpId: 'b1' } };
    const week = await buildMentor({ notes: [dump, oldNote] }).service.getWeek('u1', NOW);
    expect(week.current).toBeNull();
    expect(week.previous?.adjustment).toBe('Menos reuniões');
  });

  it('a folha mostra a semana e pergunta pelo ajuste da conversa anterior', async () => {
    const { service } = buildMentor({ notes: [oldNote] });
    const week = await service.getWeek('u1', NOW);
    expect(week.stats).toEqual({
      focusMinutes: 200,
      focusSessions: 2,
      interrupted: 1,
      tasksDone: 12,
      overdue: 4,
      streakDays: 4,
      victories: 2,
    });
    expect(week.previous).toEqual({
      entryId: 'old',
      adjustment: 'Menos reuniões',
      createdAt: daysAgo(8).toISOString(),
    });
    expect(week.current).toBeNull();
  });

  it('sem IA, o Mestre fala com a frase local e as Configurações não mudam até aceitar', async () => {
    const { service, settingsService, created } = buildMentor({ notes: [oldNote] });
    const { entry, updatedSettings } = await service.recordScene(
      'u1',
      { learned: 'Foco de manhã rende', adjustment: 'Blocos de 90 min', previousOutcome: 'done' },
      NOW,
    );
    expect(updatedSettings).toEqual({});
    expect(settingsService.updateSettings).not.toHaveBeenCalled();
    const counsel = entry.metadata.counsel as Record<string, unknown>;
    expect(counsel).toMatchObject({ suggestion: 'deadline', source: 'local', accepted: false });
    expect(counsel.text).toMatch(/^Você cumpriu o ajuste que prometeu/);
    expect(entry.body).toContain('Ajuste anterior: cumprido');
    expect(entry.body).toContain('O Mestre: Você cumpriu');
    expect(entry.metadata.previous).toEqual({
      entryId: 'old',
      adjustment: 'Menos reuniões',
      outcome: 'done',
    });

    // na mesma semana: a folha mostra o conselho e recusa outra conversa
    const { service: again } = buildMentor({ notes: [created[0], oldNote] });
    const week = await again.getWeek('u1', NOW);
    expect(week.current?.suggestion).toMatchObject({ kind: 'deadline', label: 'Priorizar prazos' });
    expect(week.previous).toBeNull();
    expect(week.nextInDays).toBe(7);
    await expect(again.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW)).rejects.toThrow(
      /semana/,
    );
  });

  it('seguir o conselho aplica a sugestão uma vez só', async () => {
    const { service, settingsService, created } = buildMentor({ notes: [oldNote] });
    await service.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW);
    const id = created[0]._id as string;
    const first = await service.acceptCounsel('u1', id);
    expect(first.updatedSettings).toEqual({
      planWeightDeadline: 140,
      planWeightPriority: 110,
      planWeightWave: 100,
    });
    const second = await service.acceptCounsel('u1', id);
    expect(second.updatedSettings).toEqual({});
    expect(settingsService.updateSettings).toHaveBeenCalledTimes(1);
    await expect(service.acceptCounsel('u1', 'nada')).rejects.toThrow(/conselho/);
  });

  it('a IA escreve a fala com os números prontos; resposta torta ou desligada vira a frase local', async () => {
    const ai = buildMentor({
      gemini: JSON.stringify({
        counsel: 'Você falou em reuniões e 4 tarefas venceram: corte uma reunião e feche os prazos.',
        suggestion: 'deadline',
        reason: '4 tarefas com prazo vencido',
      }),
    });
    const { entry } = await ai.service.recordScene(
      'u1',
      { learned: 'Reuniões cansam', adjustment: 'Cortar uma' },
      NOW,
    );
    expect(entry.generationSource).toBe('ai');
    expect((entry.metadata.counsel as { text: string }).text).toMatch(/^Você falou em reuniões/);
    const prompt = ai.gemini!.generateContent.mock.calls[0] as unknown as [string];
    expect(prompt[0]).toContain('200 min de foco');
    expect(prompt[0]).toContain('"Reuniões cansam"');

    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const fenced = buildMentor({
        gemini: `\`\`\`json\n${JSON.stringify({
          counsel: 'Os prazos acumularam; limpe o que venceu antes de abrir novas frentes.',
          suggestion: 'deadline',
          reason: '4 tarefas vencidas',
        })}\n\`\`\``,
      });
      const fencedRes = await fenced.service.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW);
      expect(fencedRes.entry.generationSource).toBe('ai');
      expect(fenced.gemini!.generateContent).toHaveBeenCalledTimes(1);

      const retried = buildMentor({
        gemini: [
          JSON.stringify({ counsel: 'x', suggestion: 'tudo' }),
          JSON.stringify({
            counsel: 'Diminua o peso do dia para fechar o que já está aberto.',
            suggestion: 'lighter',
            reason: 'foco quebrado',
          }),
        ],
      });
      const retriedRes = await retried.service.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW);
      expect(retriedRes.entry.generationSource).toBe('ai');
      expect(retried.gemini!.generateContent).toHaveBeenCalledTimes(2);

      const torta = buildMentor({ gemini: JSON.stringify({ counsel: 'x', suggestion: 'tudo' }) });
      const fallback = await torta.service.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW);
      expect(fallback.entry.generationSource).toBe('local');
      expect(torta.gemini!.generateContent).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('reserva local'));
    } finally {
      warnSpy.mockRestore();
    }

    process.env.MENTOR_AI_ENABLED = 'false';
    const off = buildMentor({ gemini: new Error('não devia chamar') });
    await off.service.recordScene('u1', { learned: 'a', adjustment: 'b' }, NOW);
    expect(off.gemini!.generateContent).not.toHaveBeenCalled();
  });

  it('recusa resposta vazia e mantém o preset antigo (aplica na hora, com os três pesos)', async () => {
    const { service, settingsService } = buildMentor();
    await expect(service.recordScene('u1', { learned: ' ', adjustment: 'b' }, NOW)).rejects.toThrow(
      /aprendeu/,
    );
    const { entry, updatedSettings } = await service.recordScene(
      'u1',
      { learned: 'a', adjustment: 'b', weightPreset: 'deep-work', targetCapacityMinutes: 180 },
      NOW,
    );
    expect(updatedSettings).toEqual({
      planWeightDeadline: 90,
      planWeightPriority: 100,
      planWeightWave: 140,
      dailyCapacityMinutes: 180,
    });
    expect(settingsService.updateSettings).toHaveBeenCalledWith('u1', updatedSettings);
    expect((entry.metadata.counsel as { accepted: boolean }).accepted).toBe(true);
  });
});
