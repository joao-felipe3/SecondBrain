import type { StudySummaryDepth } from '../academy.types';

export type WorkspaceTab =
  'roadmap' | 'research' | 'summary' | 'chat' | 'flashcards' | 'quiz' | 'progress';

/** As fitas penduradas sob o velino. `path` é o desenho de linha do ícone (grade de 24). */
export const ACADEMY_TABS: ReadonlyArray<{
  id: WorkspaceTab;
  label: string;
  title: string;
  path: string;
}> = [
  {
    id: 'roadmap',
    label: 'Roteiro',
    title: 'Roteiro de estudo',
    path: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14',
  },
  {
    id: 'research',
    label: 'Pesquisa',
    title: 'Curadoria e Pesquisa',
    path: 'M4 5h4v14H4zM10 5h4v14h-4zM16 6l4-1 2 14-4 1z',
  },
  {
    id: 'summary',
    label: 'Resumos',
    title: 'Resumos e Analogias',
    path: 'M9 18h6M10 21h4M12 3a6 6 0 00-3 11c1 1 1 2 1 2h4s0-1 1-2a6 6 0 00-3-11z',
  },
  {
    id: 'chat',
    label: 'Tutor',
    title: 'Chat com o Tutor',
    path: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  },
  { id: 'flashcards', label: 'Cartões', title: 'Flashcards e Revisão', path: 'M7 4h12v14H7zM4 7v14h11' },
  {
    id: 'quiz',
    label: 'Quizzes',
    title: 'Quizzes e Drills',
    path: 'M12 3a9 9 0 109 9M12 7a5 5 0 105 5M12 12l8-8M20 4h-4M20 4v4',
  },
  {
    id: 'progress',
    label: 'Progresso',
    title: 'Progresso e Exportação',
    path: 'M12 21v-6M12 15l-4-4M12 13l4-4M6 11a4 4 0 012-7 4 4 0 018 0 4 4 0 012 7z',
  },
];

export const SUMMARY_DEPTHS: ReadonlyArray<{ id: StudySummaryDepth; label: string }> = [
  { id: 'eli10', label: 'Para 10 anos' },
  { id: 'practical', label: 'Prático' },
  { id: 'deep', label: 'Aprofundado' },
];
