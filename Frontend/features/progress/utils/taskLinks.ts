// Vínculos de uma tarefa com os lugares onde o trabalho dela acontece (Fase 15A, item 1). Espelha
// `Backend/src/progress/rules/link.util.ts`.
export type LinkKind = 'repo' | 'folder' | 'document' | 'event' | 'site' | 'app';

export interface LinkTarget {
  kind: LinkKind;
  value: string;
  branch: string;
  label: string | null;
}
export interface LinkView extends LinkTarget {
  id: string;
}
export interface LinkSuggestion extends LinkTarget {
  reason: string;
}
export interface TaskLinksView {
  links: LinkView[];
  suggestions: LinkSuggestion[];
}

export const LINK_KIND_OPTIONS: ReadonlyArray<{
  id: LinkKind;
  icon: string;
  label: string;
  placeholder: string;
}> = [
  { id: 'folder', icon: '📁', label: 'Pasta', placeholder: 'C:\\Projetos\\MeuApp' },
  { id: 'repo', icon: '🐙', label: 'Repositório', placeholder: 'dono/repositorio' },
  { id: 'site', icon: '🌐', label: 'Site', placeholder: 'exemplo.com' },
  { id: 'app', icon: '🖥️', label: 'Programa', placeholder: 'blender.exe' },
  { id: 'document', icon: '📄', label: 'Documento', placeholder: 'Caminho ou endereço do documento' },
  { id: 'event', icon: '🕰️', label: 'Bloco da rotina', placeholder: '' },
];

export const linkOption = (kind: LinkKind) => LINK_KIND_OPTIONS.find((option) => option.id === kind)!;

export const linkKey = (link: LinkTarget): string => `${link.kind}:${link.value}:${link.branch}`;

export const linkText = (link: LinkTarget): string => {
  const name = link.label ?? link.value;
  return link.branch ? `${name} (${link.branch})` : name;
};

export const SUGGEST_PROBLEM: Record<string, string> = {
  'daily-limit': 'O limite de sugestões de hoje acabou.',
  credits: 'A IA está sem créditos agora.',
  'rate-limit': 'A IA está ocupada. Tente de novo em instantes.',
  'ai-error': 'A IA não conseguiu sugerir agora.',
  'no-candidates':
    'Ainda não há de onde escolher: a IA só sugere lugares que o app já conhece. Adicione o primeiro à mão.',
};
