import { z } from 'zod';

/**
 * Peças dos esquemas de saída da IA (Fase 7, Onda D, item 10). A resposta do modelo é dado não confiável: um número
 * pode vir como texto ("3"), mas texto que não é número ("três") é rejeitado; campo a mais é descartado.
 */

/** Número que aceita a forma de texto ("3", " 2.5 "); qualquer outra coisa falha. */
export const aiNumber = z.preprocess((value) => {
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.trim());
    return Number.isFinite(n) ? n : value;
  }
  return value;
}, z.number().finite());

/** Inteiro numa faixa fechada. */
export const aiInt = (min: number, max: number) =>
  z.preprocess((value) => {
    if (typeof value === 'string' && value.trim() !== '') {
      const n = Number(value.trim());
      return Number.isFinite(n) ? n : value;
    }
    return value;
  }, z.number().int().min(min).max(max));

/** Número que a funcionalidade sabe viver sem: o que não dá para ler ("8h", nulo) vira ausente, e não derruba o resto. */
export const aiOptionalNumber = aiNumber.optional().catch(undefined);

/** Texto com teto de tamanho. */
export const aiText = (max: number) => z.string().max(max);

/** Texto não vazio com teto de tamanho. */
export const aiRequiredText = (max: number) => z.string().trim().min(1).max(max);

/** Um enum fechado. */
export const aiEnum = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values);

/** Lista de textos não vazios (checklists, perguntas). */
export const aiTextList = (maxItemLength: number, min = 1, max = 50) =>
  z.array(aiRequiredText(maxItemLength)).min(min).max(max);

/**
 * Objeto com campos livres além dos declarados. Usado nas saídas grandes (WBS, micro-tarefas, RTM), em que o serviço
 * da funcionalidade lê campos opcionais e já tem a própria validação de regra.
 */
export const aiLooseObject = <T extends z.ZodRawShape>(shape: T) => z.looseObject(shape);
