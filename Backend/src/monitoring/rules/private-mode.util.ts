import type { IfThenAction } from '../schemas/if-then-rule.schema';

/** A pergunta que o app já usa na regra sugerida: serve de lembrete sem contar nada da pessoa. */
export const PRIVATE_REMINDER = 'O que eu vim fazer aqui?';

interface GuardianTexts {
  focus: { taskName: string | null } | null;
  lock: { task: string | null } | null;
  rules: Array<{ name: string; action: IfThenAction }>;
}

/**
 * Modo privado (Fase 17, item 10): tira da sincronização o nome da missão e as frases das regras. O Guardião e a
 * extensão mostram essas telas por cima de qualquer programa, e sem os textos usam as frases prontas deles.
 */
export function hideGuardianTexts<T extends GuardianTexts>(sync: T): T {
  return {
    ...sync,
    focus: sync.focus && { ...sync.focus, taskName: null },
    lock: sync.lock && { ...sync.lock, task: null },
    rules: sync.rules.map((rule) => ({
      ...rule,
      name: 'Regra',
      action: { ...rule.action, message: PRIVATE_REMINDER },
    })),
  };
}
