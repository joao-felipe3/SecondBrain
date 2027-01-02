// O formulário da trilha: o que se edita, o que vai para o servidor e o que a IA passa a receber. A janela do
// computador e a página do celular têm telas próprias para os mesmos campos.
import { computed, reactive } from 'vue';
import type { StudyTrack, StudyTrackPayload } from '../academy.types';

export const WEEKLY_HOURS = { min: 1, max: 60, usual: 4 } as const;
const USUAL_TUTOR = 'Mentor da Academia';

export function useTrackForm(track?: StudyTrack | null) {
  const form = reactive({
    title: track?.title ?? '',
    topic: track?.topic ?? '',
    goal: track?.goal ?? '',
    currentBackground: track?.currentBackground ?? '',
    weeklyHours: track?.weeklyHours ?? (WEEKLY_HOURS.usual as number),
    projectId: track?.projectId ?? '',
    tutorName: track?.tutor.name ?? USUAL_TUTOR,
    tone: track?.tutor.tone ?? 'practical',
    complexity: track?.tutor.complexity ?? 'intermediate',
    allowAi: track?.privacy.allowAi ?? true,
    shareBackground: track?.privacy.shareBackground ?? true,
    shareStudyHistory: track?.privacy.shareStudyHistory ?? false,
    allowWebResearch: track?.privacy.allowWebResearch ?? false,
    useMyNotes: track?.privacy.useMyNotes ?? false,
  });

  function payload(): StudyTrackPayload {
    const hours = Number(form.weeklyHours) || WEEKLY_HOURS.usual;
    return {
      title: form.title.trim(),
      topic: form.topic.trim(),
      goal: form.goal.trim(),
      currentBackground: form.currentBackground.trim(),
      weeklyHours: Math.max(WEEKLY_HOURS.min, Math.min(WEEKLY_HOURS.max, hours)),
      projectId: form.projectId || null,
      tutor: {
        name: form.tutorName.trim() || USUAL_TUTOR,
        tone: form.tone,
        complexity: form.complexity,
      },
      privacy: {
        allowAi: form.allowAi,
        shareBackground: form.shareBackground,
        shareStudyHistory: form.shareStudyHistory,
        allowWebResearch: form.allowWebResearch,
        useMyNotes: form.useMyNotes,
      },
    };
  }

  const start = JSON.stringify(payload());
  const changed = computed(() => JSON.stringify(payload()) !== start);
  /** trocar o projeto solta os módulos das tarefas dele */
  const unlinks = computed(
    () =>
      (form.projectId || null) !== (track?.projectId ?? null) &&
      Boolean(track?.modules?.some((mod) => mod.link)),
  );
  const canSubmit = computed(() => Boolean(form.title.trim() && form.topic.trim()));

  return { form, payload, changed, canSubmit, unlinks };
}
