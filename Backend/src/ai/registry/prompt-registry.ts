import type { z } from 'zod';
import { PROMPT_CATALOG, type PromptCatalog, type PromptId } from './prompt-catalog';
import type { PromptDefinition } from './prompt-definition';

export type { PromptId } from './prompt-catalog';

const PROMPT_IDS = new Set<string>(Object.keys(PROMPT_CATALOG));

/** O tipo da saída validada de um prompt. */
export type PromptOutput<Id extends PromptId> = z.output<PromptCatalog[Id]['output']>;

/** Os argumentos da montagem do texto de um prompt. */
export type PromptArgs<Id extends PromptId> = Parameters<PromptCatalog[Id]['build']>;

export function isPromptId(value: unknown): value is PromptId {
  return typeof value === 'string' && PROMPT_IDS.has(value);
}

export function getPrompt<Id extends PromptId>(id: Id): PromptCatalog[Id] {
  if (!isPromptId(id)) throw new Error(`Prompt desconhecido no registro: ${String(id)}`);
  return PROMPT_CATALOG[id];
}

/** `id@vN`: o que o executor grava no log de cada chamada. */
export function promptTag(id: PromptId): string {
  return `${id}@v${getPrompt(id).version}`;
}

/** Monta o texto do prompt com a função do registro. */
export function buildPrompt<Id extends PromptId>(id: Id, ...args: PromptArgs<Id>): string {
  const build = getPrompt(id).build as (...a: PromptArgs<Id>) => string;
  return build(...args);
}

export function listPrompts(): PromptDefinition[] {
  return Object.values(PROMPT_CATALOG) as PromptDefinition[];
}
