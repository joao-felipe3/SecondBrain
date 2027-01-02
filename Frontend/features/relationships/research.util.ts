import type { ResearchOptionItem } from './relationships.types';

const noteOf = (option: ResearchOptionItem) =>
  `${option.summary} (${option.linkedNoteReason})`.slice(0, 480);

/** O achado da pesquisa como ideia de presente. */
export const giftFromResearch = (option: ResearchOptionItem, personId: string) => ({
  personId,
  title: option.title,
  origin: 'ai_suggestion',
  kind: 'item',
  url: option.url ?? '',
  notes: noteOf(option),
});

/** O achado da pesquisa como ideia de encontro. */
export const dateFromResearch = (option: ResearchOptionItem, personId: string) => ({
  personId,
  title: option.title,
  notes: noteOf(option),
});
