import {
  AiOutputInvalidError,
  checkAiValue,
  generateValidated,
  keepValidItems,
  parseAiOutput,
  requireAiValue,
  withValidationFeedback,
} from '@src/ai/guardrails/validated-generation';
import { sanitizeAiText, sanitizeAiValue } from '@src/ai/guardrails/sanitize-output';
import { getPrompt } from '@src/ai/registry/prompt-registry';
import { AiRateLimitError } from '@src/shared/errors';

const pert = getPrompt('tasks.pert-estimate');
const draft = getPrompt('tasks.draft');

/** Gerador falso: devolve as respostas na ordem. */
const generatorOf = (...answers: Array<string | Error>) => {
  const generateContent = jest.fn();
  for (const answer of answers) {
    if (answer instanceof Error) generateContent.mockRejectedValueOnce(answer);
    else generateContent.mockResolvedValueOnce(answer);
  }
  return { generateContent };
};

describe('guardrails da saída da IA (Fase 7, Onda D, item 10)', () => {
  describe('saídas quebradas de verdade', () => {
    it('JSON cortado no meio, sem os campos que importam, é rejeitado', () => {
      const result = parseAiOutput(pert, '{"optimistic": 30, "likely": 6');
      expect(result.ok).toBe(false);
    });

    it('objeto cortado dentro de uma lista é rejeitado (vira nova tentativa)', () => {
      const result = parseAiOutput(
        getPrompt('projects.yearly-goals'),
        '{"goals":[{"year":2027,"goal":"Passar no HSK 3"},{"year":2028,"goal":"Pass',
      );
      expect(result.ok).toBe(false);
    });

    it('campo a mais é descartado, não aceito nem recusado', () => {
      const result = parseAiOutput(
        pert,
        '{"optimistic": 30, "likely": 60, "pessimistic": 90, "hack": "x"}',
      );
      expect(result).toEqual({ ok: true, value: { optimistic: 30, likely: 60, pessimistic: 90 } });
    });

    it('texto em vez de número é rejeitado; número escrito como texto é aceito', () => {
      expect(parseAiOutput(pert, '{"optimistic": "trinta", "likely": 60, "pessimistic": 90}').ok).toBe(
        false,
      );
      expect(parseAiOutput(pert, '{"optimistic": "30", "likely": 60, "pessimistic": 90}')).toMatchObject(
        {
          ok: true,
          value: { optimistic: 30 },
        },
      );
    });

    it('número fora da faixa e enum fora da lista são rejeitados', () => {
      expect(parseAiOutput(pert, '{"optimistic": -5, "likely": 60, "pessimistic": 90}').ok).toBe(false);
      expect(parseAiOutput(pert, '{"optimistic": 90, "likely": 60, "pessimistic": 30}').ok).toBe(false);
      expect(parseAiOutput(draft, '{"name": "x", "kind": "total"}').ok).toBe(false);
    });

    it('resposta que não é JSON, ou vazia, é rejeitada com o motivo', () => {
      const result = parseAiOutput(pert, 'Claro! Aqui está a estimativa: uns 30 minutos.');
      expect(result).toMatchObject({ ok: false });
      expect((result as { error: string }).error).toContain('JSON inválido');
      expect(parseAiOutput(pert, '').ok).toBe(false);
    });

    it('lista no lugar de objeto (e o contrário) é rejeitada', () => {
      expect(parseAiOutput(getPrompt('projects.catchball-questions'), '{"pergunta": "a"}').ok).toBe(
        false,
      );
      expect(parseAiOutput(getPrompt('projects.yearly-goals'), '[{"year": 2027}]').ok).toBe(false);
      expect(parseAiOutput(getPrompt('projects.catchball-questions'), '["a", "b"]').ok).toBe(true);
    });
  });

  describe('saneamento', () => {
    it('tira HTML e roteiro, mas não o texto que só parece etiqueta', () => {
      expect(sanitizeAiText('<b>Estudar</b> <script>alert(1)</script>tons')).toBe('Estudar tons');
      expect(sanitizeAiText('criar o componente <Header> e testar a < b > c')).toBe(
        'criar o componente <Header> e testar a < b > c',
      );
      expect(sanitizeAiText('<img src=x onerror=alert(1)>foto')).toBe('foto');
    });

    it.each([
      ['a<scr<b>ipt>alert(1)</scr<b>ipt>b', 'ab'],
      ['a<scr\u0000ipt>alert(1)</script>b', 'ab'],
      ['a<script>alert(1)</script foo>b', 'ab'],
      ['a<SCRIPT src=x>b', 'ab'],
      ['a<script src=x', 'a src=x'],
      ['a<scr<script>ipt b', 'a b'],
    ])('não deixa passar roteiro disfarçado: %j', (text, clean) => {
      expect(sanitizeAiText(text)).toBe(clean);
    });

    it('tira caracteres de controle, mas mantém quebra de linha', () => {
      expect(sanitizeAiText('linha 1\nlinha\u0000 2\u0007')).toBe('linha 1\nlinha 2');
    });

    it('corta texto longo, lista longa e profundidade, e descarta chaves perigosas', () => {
      const value = sanitizeAiValue(
        {
          a: 'x'.repeat(50),
          list: [1, 2, 3, 4],
          __proto__: { polluted: true },
          deep: { d: { e: 'f' } },
        },
        { maxStringLength: 10, maxArrayItems: 2, maxDepth: 2 },
      ) as Record<string, unknown>;
      expect(value.a).toBe('x'.repeat(10));
      expect(value.list).toEqual([1, 2]);
      expect(value.deep).toEqual({ d: {} });
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('a saída validada já vem saneada', () => {
      const result = parseAiOutput(draft, '{"name": "<i>Estudar</i> chinês"}');
      expect(result).toMatchObject({ ok: true, value: { name: 'Estudar chinês' } });
    });
  });

  describe('nova tentativa e plano B', () => {
    const good = '{"optimistic": 30, "likely": 60, "pessimistic": 90}';

    it('resposta boa: uma chamada, com o id do registro', async () => {
      const generator = generatorOf(good);
      await expect(
        generateValidated(generator, 'tasks.pert-estimate', 'P', { temperature: 0.3 }),
      ).resolves.toEqual({
        optimistic: 30,
        likely: 60,
        pessimistic: 90,
      });
      expect(generator.generateContent).toHaveBeenCalledTimes(1);
      expect(generator.generateContent).toHaveBeenCalledWith('P', {
        temperature: 0.3,
        promptId: 'tasks.pert-estimate',
      });
    });

    it('resposta ruim: uma nova tentativa com o erro anexado ao prompt original', async () => {
      const generator = generatorOf('{"optimistic": "muito"}', good);
      await expect(
        generateValidated(generator, 'tasks.pert-estimate', 'PROMPT ORIGINAL'),
      ).resolves.toMatchObject({
        likely: 60,
      });
      expect(generator.generateContent).toHaveBeenCalledTimes(2);
      const [retryPrompt, options] = generator.generateContent.mock.calls[1];
      expect(retryPrompt.startsWith('PROMPT ORIGINAL\n')).toBe(true);
      expect(retryPrompt).toContain('optimistic');
      expect(options).toEqual({ promptId: 'tasks.pert-estimate' });
    });

    it('duas respostas ruins: `AiOutputInvalidError` com a etiqueta, sem terceira chamada', async () => {
      const generator = generatorOf('nada', '{"optimistic": 1}');
      const error = await generateValidated(generator, 'tasks.pert-estimate', 'P').catch((e) => e);
      expect(error).toBeInstanceOf(AiOutputInvalidError);
      expect(error.promptTag).toBe('tasks.pert-estimate@v1');
      expect(error.issues).toContain('likely');
      expect(generator.generateContent).toHaveBeenCalledTimes(2);
    });

    it('falha da chamada (limite de uso, crédito) sobe direto, sem nova tentativa', async () => {
      const generator = generatorOf(new AiRateLimitError('limite'));
      await expect(generateValidated(generator, 'tasks.pert-estimate', 'P')).rejects.toBeInstanceOf(
        AiRateLimitError,
      );
      expect(generator.generateContent).toHaveBeenCalledTimes(1);
    });

    it('o texto anexado diz o problema e pede o formato de novo', () => {
      const text = withValidationFeedback('P', 'likely: obrigatório');
      expect(text).toContain('P\n\nATENÇÃO');
      expect(text).toContain('Problema encontrado: likely: obrigatório');
    });
  });

  describe('resposta lida por um parser próprio', () => {
    it('passa pelo mesmo saneamento e esquema', () => {
      const good = checkAiValue('tasks.completion-review', { celebration: 'Muito <b>bem</b>' });
      expect(good).toEqual({ ok: true, value: { celebration: 'Muito bem' } });
      expect(checkAiValue('tasks.completion-review', null).ok).toBe(false);
      expect(() => requireAiValue('projects.wbs-generation', [])).toThrow(AiOutputInvalidError);
    });

    it('o item torto sai sozinho da lista', () => {
      const items = [{ name: 'Ler' }, { name: '' }, 'solto', { name: 'Escrever', pomodoros: 2 }];
      expect(keepValidItems('tasks.suggestions', items)).toEqual([
        { name: 'Ler' },
        { name: 'Escrever', pomodoros: 2 },
      ]);
    });

    it('campo opcional ilegível não derruba o pacote da EAP inteiro', () => {
      const nodes = [
        { name: 'Fase 1', children: [{ name: 'A', estimatedHours: '8h', children: null }] },
      ];
      expect(requireAiValue('projects.wbs-generation', nodes)[0]).toMatchObject({
        children: [{ name: 'A' }],
      });
    });
  });
});
