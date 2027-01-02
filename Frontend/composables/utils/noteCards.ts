// Da nota para os cartões de revisão (Fase 18, item 17), sem IA: o que já está escrito como pergunta e resposta, ou como
// "termo: definição", vira um rascunho de cartão. A pessoa confere todos antes de guardar.
import { noteLineText, readNote } from './notes';

export interface NoteCard {
  front: string;
  back: string;
  source: 'ai' | 'manual';
}

export const CARD_LIMITS = { front: 300, back: 800, batch: 30 } as const;

const QUESTION = /^(.{3,300}?\?)(?:\s+(.+))?$/;
// o espaço depois dos dois-pontos deixa de fora horas e endereços
const TERM = /^(.{2,120}?)(?::\s+|\s+[–—-]\s+)(.+)$/;

export const isFullCard = ({ front, back }: NoteCard) => Boolean(front.trim() && back.trim());
export const isEmptyCard = ({ front, back }: NoteCard) => !front.trim() && !back.trim();
export const blankCard = (back = ''): NoteCard => ({ front: '', back, source: 'manual' });

/** Sem nenhum par no texto, sai um cartão só, com o trecho na resposta e a pergunta por escrever. */
export function cardsFromText(text: string): NoteCard[] {
  const cards: NoteCard[] = [];
  /** A pergunta que ainda espera a resposta, nas linhas de baixo. */
  let asked: NoteCard | null = null;
  for (const line of readNote(text)) {
    const written = noteLineText(line).trim();
    if (!written || line.kind === 'heading') {
      if (asked?.back || line.kind === 'heading') asked = null;
      continue;
    }
    const [, question, answer = ''] = QUESTION.exec(written) ?? [];
    const [, term, meaning = ''] = (!question && !asked && TERM.exec(written)) || [];
    if (question ?? term) {
      const card: NoteCard = { front: (question ?? term)!, back: answer || meaning, source: 'manual' };
      cards.push(card);
      asked = question && !answer ? card : null;
    } else if (asked) asked.back = [asked.back, written].filter(Boolean).join('\n');
  }
  const found = cards
    .slice(0, CARD_LIMITS.batch)
    .map((card) => ({ ...card, back: card.back.slice(0, CARD_LIMITS.back) }));
  if (found.length) return found;
  const whole = readNote(text).map(noteLineText).join('\n').trim();
  return [blankCard(whole.length <= CARD_LIMITS.back ? whole : '')];
}
