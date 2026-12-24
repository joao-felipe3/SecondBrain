import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';
import { PROMPT_CATALOG } from '@src/ai/registry/prompt-catalog';
import {
  buildPrompt,
  getPrompt,
  isPromptId,
  listPrompts,
  promptTag,
} from '@src/ai/registry/prompt-registry';

const SRC = path.resolve(__dirname, '../../../../src');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });
}

describe('registro de prompts (Fase 7, Onda D, item 9)', () => {
  const prompts = listPrompts();

  it('todo prompt tem esquema de saída, formato, versão e orçamento', () => {
    expect(prompts.length).toBeGreaterThanOrEqual(30);
    for (const p of prompts) {
      expect(p.output).toBeInstanceOf(z.ZodType);
      expect(['object', 'array', 'text']).toContain(p.format);
      expect(Number.isInteger(p.version) && p.version >= 1).toBe(true);
      expect(p.budget.maxPromptTokens).toBeGreaterThan(0);
      expect(typeof p.build).toBe('function');
      expect(p.description.trim()).not.toBe('');
      expect(['default', 'strong']).toContain(p.model);
    }
  });

  it('os ids são únicos e cada chave do catálogo é o id da entrada', () => {
    const ids = prompts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [key, definition] of Object.entries(PROMPT_CATALOG)) {
      expect(definition.id).toBe(key);
      expect(key).toMatch(/^[a-z]+\.[a-z0-9-]+$/);
    }
  });

  it('o formato JSON bate com o esquema (array ↔ lista, objeto ↔ objeto)', () => {
    for (const p of prompts) {
      if (p.format === 'array') expect(p.output.safeParse({}).success).toBe(false);
      if (p.format === 'object') expect(p.output.safeParse([]).success).toBe(false);
    }
  });

  it('toda função de montagem de `ai/prompts/` está no registro (menos os pedaços somados a outro prompt)', () => {
    const fragments = new Set(['buildRetryPrompt', 'buildAntiRepetitionBlock']);
    const builders = walk(path.join(SRC, 'ai/prompts')).flatMap((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(/export function (build\w+)\(/g)].map((m) => m[1]),
    );
    const registered = new Set(prompts.map((p) => p.build.name));
    const missing = builders.filter((name) => !fragments.has(name) && !registered.has(name));
    expect(missing).toEqual([]);
  });

  it('toda chamada à IA no código leva o id do registro', () => {
    const exempt = new Set([
      path.join(SRC, 'ai/services/core/gemini-executor.service.ts'),
      path.join(SRC, 'ai/services/core/gemini.service.ts'),
      path.join(SRC, 'ai/guardrails/validated-generation.ts'),
    ]);
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (exempt.has(file)) continue;
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(/\.generateContent\(/g)) {
        // o objeto de opções da chamada fica nas linhas logo abaixo
        const call = text.slice(match.index, match.index + 600);
        const end = call.indexOf(');');
        if (!/promptId/.test(end > 0 ? call.slice(0, end) : call)) {
          offenders.push(`${path.relative(SRC, file)}:${text.slice(0, match.index).split('\n').length}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('todo arquivo que chama a IA confere a resposta antes de usar (Fase 16, item 24)', () => {
    const gates =
      /\b(generateValidated|checkAiValue|requireAiValue|keepValidItems|parseAiOutput|sanitizeAi(?:Value|Text))\(/;
    const exempt = new Set([
      path.join(SRC, 'ai/services/core/gemini-executor.service.ts'),
      path.join(SRC, 'ai/services/core/gemini.service.ts'),
      // consulta de quem desenvolve: devolve o texto como veio, e nenhuma tela usa
      path.join(SRC, 'ai/services/wiki/ai-wiki.service.ts'),
    ]);
    const offenders = walk(SRC)
      .filter((file) => !exempt.has(file))
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf8');
        return /\.(generateContent|searchGrounded|searchDeepResearch)\(/.test(text) && !gates.test(text);
      })
      .map((file) => path.relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it('a etiqueta é id@versão e o id desconhecido é recusado', () => {
    expect(promptTag('tasks.split-steps')).toBe('tasks.split-steps@v1');
    expect(isPromptId('tasks.split-steps')).toBe(true);
    expect(isPromptId('nao.existe')).toBe(false);
    expect(isPromptId('toString')).toBe(false);
    expect(() => getPrompt('nao.existe' as never)).toThrow('Prompt desconhecido');
  });

  it('monta o texto com a função do registro, sem mudar o texto', () => {
    const text = buildPrompt('wiki.answer', { contextSnippet: 'trecho', query: 'pergunta' });
    expect(text).toContain('Contexto:\ntrecho');
    expect(text).toContain('Pergunta: pergunta');
  });
});
