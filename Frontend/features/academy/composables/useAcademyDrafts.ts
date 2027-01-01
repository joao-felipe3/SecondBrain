// O que ainda está sendo escrito nas ferramentas da trilha. O computador e o celular têm telas próprias para as mesmas
// ações; as regras de cada formulário ficam aqui.
import { computed, reactive, ref, watch } from 'vue';
import type {
  AddStudyModulePayload,
  AddStudyResourcePayload,
  StudyModule,
  StudyModuleKind,
  StudyResourceKind,
  StudyTrack,
} from '../academy.types';

export const MODULE_MINUTES = { min: 15, max: 360, usual: 45 } as const;

/** Um módulo novo. `take` devolve o que salvar e limpa o formulário; `null` se falta o título. */
export function useModuleDraft() {
  const blank = () => ({
    title: '',
    summary: '',
    kind: 'core' as StudyModuleKind,
    estimatedMinutes: MODULE_MINUTES.usual as number,
  });
  const draft = reactive(blank());

  function take(): AddStudyModulePayload | null {
    const title = draft.title.trim();
    if (!title) return null;
    const minutes = Number(draft.estimatedMinutes) || MODULE_MINUTES.usual;
    const payload = {
      title,
      summary: draft.summary.trim() || undefined,
      kind: draft.kind,
      estimatedMinutes: Math.max(MODULE_MINUTES.min, Math.min(MODULE_MINUTES.max, minutes)),
    };
    Object.assign(draft, blank());
    return payload;
  }

  return { draft, take };
}

/** A ordem dos módulos com um deles uma casa acima ou abaixo; `null` na ponta da lista. */
export function movedModuleIds(modules: StudyModule[], index: number, delta: -1 | 1): string[] | null {
  const ids = modules.map((mod) => mod.id);
  const target = index + delta;
  const moved = ids[index];
  if (!moved || target < 0 || target >= ids.length) return null;
  ids.splice(index, 1);
  ids.splice(target, 0, moved);
  return ids;
}

/** Um link guardado à mão. `take` devolve o que salvar e limpa o formulário; `null` se falta título ou endereço. */
export function useLinkDraft() {
  const blank = () => ({ title: '', url: '', kind: 'article' as StudyResourceKind, note: '' });
  const draft = reactive(blank());

  function take(): AddStudyResourcePayload | null {
    const title = draft.title.trim();
    const url = draft.url.trim();
    if (!title || !url) return null;
    const payload = { title, url, kind: draft.kind, note: draft.note.trim() || undefined };
    Object.assign(draft, blank());
    return payload;
  }

  return { draft, take };
}

export const webAllowedIn = (track: StudyTrack) =>
  track.privacy.allowAi && track.privacy.allowWebResearch;

export interface TutorQuestion {
  question: string;
  moduleId: string | null;
  useWeb: boolean;
}

/** A pergunta ao tutor: o módulo de que ela trata, a busca na web e as perguntas para começar. */
export function useTutorQuestion(
  track: () => StudyTrack,
  selectedModule: () => StudyModule | null,
  ask: (payload: TutorQuestion) => void,
) {
  const moduleId = ref(selectedModule()?.id ?? '');
  const draft = ref('');
  const useWeb = ref(false);
  const webAllowed = computed(() => webAllowedIn(track()));

  watch(
    () => selectedModule()?.id,
    (nextId) => {
      if (nextId && !moduleId.value) moduleId.value = nextId;
    },
  );
  watch(webAllowed, (allowed) => {
    if (!allowed) useWeb.value = false;
  });

  const starters = computed(() => [
    `Por onde devo começar em ${track().topic}?`,
    'Qual erro mais comum trava quem estuda este tema?',
    'Pode me propor um exemplo prático bem curto?',
  ]);

  function send(text: string) {
    const question = text.trim();
    if (!question) return;
    ask({
      question,
      moduleId: moduleId.value || null,
      useWeb: webAllowed.value && useWeb.value,
    });
  }

  function submit() {
    const text = draft.value;
    if (!text.trim()) return;
    draft.value = '';
    send(text);
  }

  return { moduleId, draft, useWeb, webAllowed, starters, send, submit };
}
