// Ritual "Encerrar o dia" (Fase 9, Fatia 6): regras sem tela. O servidor decide o que é pendência e prende o preparo à
// âncora de amanhã; aqui ficam os textos, o gatilho por horário e a leitura dos micro-passos.

export const CLOSING_PROMPT =
  'O dia lá fora foi duro. Guarde suas armas. O que você quer deixar preparado para o seu “Eu” de amanhã?';

export const CLOSING_PREPARE_MAX = 3;
export const CLOSING_STEPS_MAX = 8;

export type ClosingDestination = 'anchor' | 'park' | 'archive' | 'split';

/** Sem escolha, a pendência é guardada: fechar o dia nunca pune nem apaga. */
export const DEFAULT_DESTINATION: ClosingDestination = 'park';

export const DESTINATIONS: ReadonlyArray<{ id: ClosingDestination; label: string; hint: string }> = [
  { id: 'anchor', label: 'Amanhã', hint: 'Prende à primeira âncora de amanhã' },
  { id: 'park', label: 'Guardar', hint: 'Vai para a estante, sem aviso, e volta na revisão semanal' },
  { id: 'archive', label: 'Arquivar', hint: 'Sai do jogo (dá para trazer de volta)' },
  { id: 'split', label: 'Quebrar', hint: 'Vira micro-passos no checklist e fica guardada' },
];

/** Passa da hora do aviso? O aviso vale do horário até o fim do dia. */
export const shutdownDue = (now: Date, hour: number): boolean => now.getHours() >= hour;

/** A versão rápida ("ontem ficou aberto") só é oferecida de manhã. */
export const MORNING_UNTIL_HOUR = 12;
export const isMorning = (now: Date): boolean => now.getHours() < MORNING_UNTIL_HOUR;

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A âncora "Chegar em casa" também dispara o ritual (o toque nela abre o painel). */
export const isHomeAnchor = (anchor: { name?: string } | null | undefined): boolean =>
  fold(anchor?.name ?? '').includes('chegar em casa');

/** Um passo por linha (ou separado por `;`), sem vazios nem repetidos, no máximo 8. */
export function stepsFromText(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of String(text ?? '').split(/[\n;]/)) {
    const step = raw.trim().slice(0, 120);
    if (!step || seen.has(step.toLowerCase())) continue;
    seen.add(step.toLowerCase());
    out.push(step);
    if (out.length >= CLOSING_STEPS_MAX) break;
  }
  return out;
}

export const closedFlagKey = (day: string) => `secondbrain:day-closed:${day}`;
export const CLOSING_NOTICE_LOG_KEY = 'secondbrain:day-closing-reminder';
export const LATE_DISMISSED_KEY = 'secondbrain:day-closing-late-dismissed';

/** Fechou o dia neste aparelho? (o aviso de horário não insiste depois de fechar) */
export function wasClosedHere(day: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(closedFlagKey(day)) === '1';
  } catch {
    return false;
  }
}

export function markClosedHere(day: string) {
  try {
    window.localStorage.setItem(closedFlagKey(day), '1');
  } catch {
    // armazenamento bloqueado: o aviso de horário pode repetir, sem prejuízo
  }
}
