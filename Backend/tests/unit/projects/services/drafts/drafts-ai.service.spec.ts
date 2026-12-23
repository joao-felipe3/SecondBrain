import { DraftsAiService } from '@src/projects/services/drafts/drafts-ai.service';

describe('DraftsAiService', () => {
  let service: DraftsAiService;
  let mockGeminiExecutor: any;
  let mockPromptBuilder: any;

  beforeEach(() => {
    mockGeminiExecutor = {
      generateContent: jest.fn(),
    };
    mockPromptBuilder = {
      buildMicroTasksPlannerPrompt: jest.fn().mockReturnValue('planner prompt'),
      buildMicroTasksPrompt: jest.fn().mockReturnValue('prompt without plan'),
      buildMicroTasksGeneratorPrompt: jest.fn().mockReturnValue('prompt with plan'),
      buildMicroTasksOutlinePrompt: jest.fn().mockReturnValue('outline prompt without plan'),
      buildMicroTasksOutlineWithPlanPrompt: jest.fn().mockReturnValue('outline prompt with plan'),
      buildMicroTaskDetailsPrompt: jest.fn().mockReturnValue('details prompt'),
      buildMicroTaskDetailsBatchPrompt: jest.fn().mockReturnValue('batch details prompt'),
    };

    service = new DraftsAiService(mockGeminiExecutor, mockPromptBuilder);
  });

  describe('generatePlan', () => {
    it('should generate plan successfully', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(
        JSON.stringify({
          themes: [{ name: 'dev' }],
          workflow: ['dev'],
          architectureType: 'monolith',
          riskLevel: 'low',
        }),
      );

      const plan = await service.generatePlan({ node: { name: 'N1' } } as any, ['hint']);
      expect(plan.workflow.length).toBe(1);
    });

    it('should throw error when plan validation fails', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(JSON.stringify({ invalid: true }));
      await expect(service.generatePlan({ node: { name: 'N1' } } as any, [])).rejects.toThrow(
        'Plano inválido',
      );
    });
  });

  describe('generateSinglePassWithoutPlan & generateSinglePassWithPlan', () => {
    it('should generate microtask drafts without plan context', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValue(
        JSON.stringify([
          {
            name: 'Task No Plan 1',
            description: 'Desc',
            pomodorosPlanned: 2,
            priority: 2,
            difficult: 2,
            microTaskType: 'code',
            themeTag: 'tech',
            contextTag: 'dev',
            cognitiveMode: 'deep',
            checklist: ['step 1', 'step 2'],
            definitionOfDone: 'done',
          },
        ]),
      );

      const drafts = await service.generateSinglePassWithoutPlan(
        { node: { name: 'Node' } } as any,
        [60],
        [],
      );

      expect(drafts.length).toBe(1);
      expect(drafts[0].name).toBe('Task No Plan 1');
    });

    it('should split chunk on JSON error in generateSinglePassWithoutPlan', async () => {
      mockGeminiExecutor.generateContent
        .mockResolvedValueOnce('invalid json {')
        .mockResolvedValueOnce(
          JSON.stringify([
            {
              name: 'Left Task',
              description: 'd',
              pomodorosPlanned: 2,
              priority: 2,
              difficult: 2,
              microTaskType: 'code',
              themeTag: 't',
              contextTag: 'c',
              cognitiveMode: 'm',
              checklist: ['s1', 's2'],
              definitionOfDone: 'dod',
            },
          ]),
        )
        .mockResolvedValueOnce(
          JSON.stringify([
            {
              name: 'Right Task',
              description: 'd',
              pomodorosPlanned: 2,
              priority: 2,
              difficult: 2,
              microTaskType: 'code',
              themeTag: 't',
              contextTag: 'c',
              cognitiveMode: 'm',
              checklist: ['s3', 's4'],
              definitionOfDone: 'dod',
            },
          ]),
        );

      const drafts = await service.generateSinglePassWithoutPlan(
        { node: { name: 'Node' } } as any,
        [60, 60],
        [],
      );

      expect(drafts.length).toBe(2);
      expect(drafts[0].name).toBe('Left Task');
      expect(drafts[1].name).toBe('Right Task');
    });

    it('should generate microtask drafts with plan context', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValue(
        JSON.stringify([
          {
            name: 'Task Plan 1',
            description: 'Desc',
            pomodorosPlanned: 2,
            priority: 2,
            difficult: 2,
            microTaskType: 'code',
            themeTag: 'tech',
            contextTag: 'dev',
            cognitiveMode: 'deep',
            checklist: ['step 1', 'step 2'],
            definitionOfDone: 'done',
          },
        ]),
      );

      const drafts = await service.generateSinglePassWithPlan(
        { node: { name: 'Node' }, plan: {} } as any,
        [60],
        [],
      );

      expect(drafts.length).toBe(1);
      expect(drafts[0].name).toBe('Task Plan 1');
    });
  });

  describe('generateOutlineWithoutPlan & generateOutlineWithPlan', () => {
    it('should generate outlines without plan', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValue(
        JSON.stringify([
          {
            name: 'Outline 1',
            pomodorosPlanned: 2,
            priority: 2,
            difficult: 2,
            microTaskType: 'code',
            themeTag: 'tech',
            contextTag: 'dev',
            cognitiveMode: 'deep',
          },
        ]),
      );

      const outlines = await service.generateOutlineWithoutPlan(
        { node: { name: 'Node' } } as any,
        [60],
        [],
      );

      expect(outlines.length).toBe(1);
      expect(outlines[0].name).toBe('Outline 1');
    });

    it('should split chunk on JSON error in generateOutlineWithoutPlan', async () => {
      mockGeminiExecutor.generateContent
        .mockResolvedValueOnce('broken json')
        .mockResolvedValueOnce(
          JSON.stringify([
            {
              name: 'Outline Left',
              pomodorosPlanned: 2,
              priority: 2,
              difficult: 2,
              microTaskType: 'code',
              themeTag: 't',
              contextTag: 'c',
              cognitiveMode: 'm',
            },
          ]),
        )
        .mockResolvedValueOnce(
          JSON.stringify([
            {
              name: 'Outline Right',
              pomodorosPlanned: 2,
              priority: 2,
              difficult: 2,
              microTaskType: 'code',
              themeTag: 't',
              contextTag: 'c',
              cognitiveMode: 'm',
            },
          ]),
        );

      const outlines = await service.generateOutlineWithoutPlan(
        { node: { name: 'Node' } } as any,
        [60, 60],
        [],
      );

      expect(outlines.length).toBe(2);
      expect(outlines[0].name).toBe('Outline Left');
    });

    it('should generate outlines with plan', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValue(
        JSON.stringify([
          {
            name: 'Outline Plan 1',
            pomodorosPlanned: 2,
            priority: 2,
            difficult: 2,
            microTaskType: 'code',
            themeTag: 'tech',
            contextTag: 'dev',
            cognitiveMode: 'deep',
          },
        ]),
      );

      const outlines = await service.generateOutlineWithPlan(
        { node: { name: 'Node' }, plan: {} } as any,
        [60],
        [],
      );

      expect(outlines.length).toBe(1);
      expect(outlines[0].name).toBe('Outline Plan 1');
    });

    it('divide o lote quando a IA devolve menos outlines que o pedido (com plano)', async () => {
      const outline = (name: string) => ({
        name,
        pomodorosPlanned: 2,
        priority: 2,
        difficult: 2,
        microTaskType: 'code',
        themeTag: 't',
        contextTag: 'c',
        cognitiveMode: 'm',
      });
      mockGeminiExecutor.generateContent
        // 2 chunks pedidos, 1 devolvido: resposta cortada
        .mockResolvedValueOnce(JSON.stringify([outline('Plan Left')]))
        .mockResolvedValueOnce(JSON.stringify([outline('Plan Left')]))
        .mockResolvedValueOnce(JSON.stringify([outline('Plan Right')]));

      const outlines = await service.generateOutlineWithPlan(
        { node: { name: 'Node' }, plan: {} } as any,
        [60, 60],
        [],
      );

      expect(outlines.map((o) => o.name)).toEqual(['Plan Left', 'Plan Right']);
      expect(mockGeminiExecutor.generateContent).toHaveBeenCalledTimes(3);
    });

    it('resposta vazia: tenta de novo com mais espaço para a resposta', async () => {
      const outline = {
        name: 'Veio',
        pomodorosPlanned: 2,
        priority: 2,
        difficult: 2,
        microTaskType: 'code',
        themeTag: 't',
        contextTag: 'c',
        cognitiveMode: 'm',
      };
      mockGeminiExecutor.generateContent
        .mockResolvedValueOnce('')
        .mockResolvedValueOnce(JSON.stringify([outline]));

      const outlines = await service.generateOutlineWithPlan(
        { node: { name: 'Node' }, plan: {} } as any,
        [60],
        [],
      );

      expect(outlines[0].name).toBe('Veio');
      const [first, second] = mockGeminiExecutor.generateContent.mock.calls.map(
        (call: any[]) => call[1].maxOutputTokens,
      );
      expect(second).toBeGreaterThan(first);
    });

    it('tenta de novo um lote unitário com outline sem campos obrigatórios', async () => {
      const complete = {
        name: 'Plan Ok',
        pomodorosPlanned: 2,
        priority: 2,
        difficult: 2,
        microTaskType: 'code',
        themeTag: 't',
        contextTag: 'c',
        cognitiveMode: 'm',
      };
      mockGeminiExecutor.generateContent
        .mockResolvedValueOnce(JSON.stringify([{ pomodorosPlanned: 2 }]))
        .mockResolvedValueOnce(JSON.stringify([complete]));

      const outlines = await service.generateOutlineWithPlan(
        { node: { name: 'Node' }, plan: {} } as any,
        [60],
        [],
      );

      expect(outlines[0].name).toBe('Plan Ok');
      expect(mockGeminiExecutor.generateContent).toHaveBeenCalledTimes(2);
    });
  });

  describe('generateDetails & generateDetailsBatch', () => {
    it('should generate single task details', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(
        JSON.stringify({
          description: 'Detailed desc',
          checklist: ['s1', 's2'],
          definitionOfDone: 'DoD complete',
        }),
      );

      const details = await service.generateDetails(
        {
          outline: { name: 'O1' } as any,
          targetMinutes: 60,
          params: { project: {}, node: { name: 'N1' }, currentPath: 'path', level: 1 } as any,
          maxTokens: 900,
          retryMaxTokens: 1400,
        },
        900,
        0.15,
      );

      expect(details.length).toBe(1);
      expect(details[0].description).toBe('Detailed desc');
    });

    it('should generate details batch for multiple outlines', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(
        JSON.stringify([
          { description: 'd1', checklist: ['s1', 's2'], definitionOfDone: 'dod1' },
          { description: 'd2', checklist: ['s3', 's4'], definitionOfDone: 'dod2' },
        ]),
      );

      const detailsList = await service.generateDetailsBatch(
        {
          enrichParams: {
            outlines: [{ name: 'O1' }, { name: 'O2' }] as any,
            sliceMinutes: [60, 60],
            params: { project: {}, node: { name: 'N1' }, currentPath: 'path', level: 1 } as any,
          },
          detailsMaxTokens: 1800,
          detailsRetryMaxTokens: 3500,
          depth: 0,
        },
        1800,
        0.15,
      );

      expect(detailsList.length).toBe(2);
      expect(detailsList[0].description).toBe('d1');
    });

    it('should throw error when generateDetails validation fails', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(JSON.stringify({ invalid: true }));

      await expect(
        service.generateDetails(
          {
            outline: { name: 'O1' } as any,
            targetMinutes: 60,
            params: { project: {}, node: { name: 'N1' }, currentPath: 'path', level: 1 } as any,
          } as any,
          900,
          0.15,
        ),
      ).rejects.toThrow('Details inválidos');
    });

    it('should throw error when generateDetailsBatch receives non-array JSON', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(JSON.stringify({ notAnArray: true }));

      await expect(
        service.generateDetailsBatch(
          {
            enrichParams: {
              outlines: [{ name: 'O1' }] as any,
              sliceMinutes: [60],
              params: {} as any,
            },
          } as any,
          1800,
          0.15,
        ),
      ).rejects.toThrow();
    });

    it('should throw error when generateDetailsBatch returns fewer items than outlines', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(JSON.stringify([]));

      await expect(
        service.generateDetailsBatch(
          {
            enrichParams: {
              outlines: [{ name: 'O1' }] as any,
              sliceMinutes: [60],
              params: {} as any,
            },
          } as any,
          1800,
          0.15,
        ),
      ).rejects.toThrow('esperado 1');
    });

    it('should throw error when generateDetailsBatch contains an invalid detail item', async () => {
      mockGeminiExecutor.generateContent.mockResolvedValueOnce(JSON.stringify([{ invalid: 'detail' }]));

      await expect(
        service.generateDetailsBatch(
          {
            enrichParams: {
              outlines: [{ name: 'O1' }] as any,
              sliceMinutes: [60],
              params: {} as any,
            },
          } as any,
          1800,
          0.15,
        ),
      ).rejects.toThrow('Details inválidos no lote');
    });

    describe('error handling, validation and retries across single pass and outlines', () => {
      const validDraft = {
        name: 'Valid Task',
        description: 'Desc',
        pomodorosPlanned: 2,
        priority: 2,
        difficult: 2,
        microTaskType: 'code',
        themeTag: 'tech',
        contextTag: 'dev',
        cognitiveMode: 'deep',
        checklist: ['step 1', 'step 2'],
        definitionOfDone: 'done',
      };

      const validOutline = {
        name: 'Valid Outline',
        pomodorosPlanned: 2,
        priority: 2,
        difficult: 2,
        microTaskType: 'code',
        themeTag: 'tech',
        contextTag: 'dev',
        cognitiveMode: 'deep',
      };

      it('should throw validation error when generateSinglePassWithoutPlan receives invalid schema', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([{ invalid: true }]));

        await expect(
          service.generateSinglePassWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should throw error when generateSinglePassWithoutPlan item count does not match chunkMinutes', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([validDraft, validDraft]));

        await expect(
          service.generateSinglePassWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should retry single item on json error in generateSinglePassWithoutPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ broken json')
          .mockResolvedValueOnce(JSON.stringify([validDraft]));

        const res = await service.generateSinglePassWithoutPlan(
          { node: { name: 'N' } } as any,
          [60],
          [],
          'custom-model',
          3000,
          0.2,
        );
        expect(res.length).toBe(1);
      });

      it('should rethrow non-json error in generateSinglePassWithoutPlan', async () => {
        mockGeminiExecutor.generateContent.mockRejectedValueOnce(new Error('Network error'));

        await expect(
          service.generateSinglePassWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow('Network error');
      });

      it('should throw validation error when generateSinglePassWithPlan receives invalid schema', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([{ bad: true }]));

        await expect(
          service.generateSinglePassWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should throw error when generateSinglePassWithPlan item count does not match chunkMinutes', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([]));

        await expect(
          service.generateSinglePassWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should split chunk on JSON error in generateSinglePassWithPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ broken')
          .mockResolvedValueOnce(JSON.stringify([validDraft]))
          .mockResolvedValueOnce(JSON.stringify([{ ...validDraft, name: 'Task 2' }]));

        const drafts = await service.generateSinglePassWithPlan(
          { node: { name: 'N' }, plan: {} } as any,
          [60, 60],
          [],
          'custom-model',
          3000,
          0.25,
        );
        expect(drafts.length).toBe(2);
      });

      it('should retry single item on JSON error in generateSinglePassWithPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ broken')
          .mockResolvedValueOnce(JSON.stringify([validDraft]));

        const drafts = await service.generateSinglePassWithPlan(
          { node: { name: 'N' }, plan: {} } as any,
          [60],
          [],
        );
        expect(drafts.length).toBe(1);
      });

      it('should rethrow non-json error in generateSinglePassWithPlan', async () => {
        mockGeminiExecutor.generateContent.mockRejectedValueOnce(new Error('Auth failed'));

        await expect(
          service.generateSinglePassWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow('Auth failed');
      });

      it('should throw validation error when generateOutlineWithoutPlan receives invalid schema', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([{ notAnOutline: true }]));

        await expect(
          service.generateOutlineWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should throw error when generateOutlineWithoutPlan item count does not match chunkMinutes', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([]));

        await expect(
          service.generateOutlineWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should retry single item on JSON error in generateOutlineWithoutPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ bad json')
          .mockResolvedValueOnce(JSON.stringify([validOutline]));

        const outlines = await service.generateOutlineWithoutPlan(
          { node: { name: 'N' } } as any,
          [60],
          [],
          'custom-model',
          2000,
          0.3,
        );
        expect(outlines.length).toBe(1);
      });

      it('should rethrow non-json error in generateOutlineWithoutPlan', async () => {
        mockGeminiExecutor.generateContent.mockRejectedValueOnce(new Error('Timeout'));

        await expect(
          service.generateOutlineWithoutPlan({ node: { name: 'N' } } as any, [60], []),
        ).rejects.toThrow('Timeout');
      });

      it('should throw validation error when generateOutlineWithPlan receives invalid schema', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(JSON.stringify([{ notAnOutline: true }]));

        await expect(
          service.generateOutlineWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should throw error when generateOutlineWithPlan item count does not match chunkMinutes', async () => {
        mockGeminiExecutor.generateContent.mockResolvedValue(
          JSON.stringify([validOutline, validOutline]),
        );

        await expect(
          service.generateOutlineWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow();
      });

      it('should split chunk on JSON error in generateOutlineWithPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ broken')
          .mockResolvedValueOnce(JSON.stringify([validOutline]))
          .mockResolvedValueOnce(JSON.stringify([{ ...validOutline, name: 'Outline 2' }]));

        const outlines = await service.generateOutlineWithPlan(
          { node: { name: 'N' }, plan: {} } as any,
          [60, 60],
          [],
          'custom-model',
          2500,
          0.2,
        );
        expect(outlines.length).toBe(2);
      });

      it('should retry single item on JSON error in generateOutlineWithPlan', async () => {
        mockGeminiExecutor.generateContent
          .mockResolvedValueOnce('{ broken')
          .mockResolvedValueOnce(JSON.stringify([validOutline]));

        const outlines = await service.generateOutlineWithPlan(
          { node: { name: 'N' }, plan: {} } as any,
          [60],
          [],
        );
        expect(outlines.length).toBe(1);
      });

      it('should rethrow non-json error in generateOutlineWithPlan', async () => {
        mockGeminiExecutor.generateContent.mockRejectedValueOnce(new Error('Quota exceeded'));

        await expect(
          service.generateOutlineWithPlan({ node: { name: 'N' }, plan: {} } as any, [60], []),
        ).rejects.toThrow('Quota exceeded');
      });
    });
  });
});
